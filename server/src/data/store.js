import Datastore from 'nedb-promises';
import mongoose from 'mongoose';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { getInitialData } from './seed.js';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
const dataDir = isServerless
  ? path.join(os.tmpdir(), 'teamspace-data')
  : path.resolve(__dirname, '../../../data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sanitizeUser = (user, includePassword = false) => {
  if (!user) return null;
  const copy = typeof user.toObject === 'function' ? user.toObject() : { ...user };
  if (!includePassword) {
    delete copy.passwordHash;
  }
  return copy;
};

class PersistentDatabaseStore {
  constructor() {
    this.usersDb = Datastore.create({
      filename: path.join(dataDir, 'users.db'),
      autoload: true,
    });
    this.conversationsDb = Datastore.create({
      filename: path.join(dataDir, 'conversations.db'),
      autoload: true,
    });
    this.messagesDb = Datastore.create({
      filename: path.join(dataDir, 'messages.db'),
      autoload: true,
    });
    this.isInitialized = false;
  }

  get useMongoose() {
    return mongoose.connection.readyState === 1;
  }

  async init() {
    if (this.isInitialized) return;

    await this.usersDb.ensureIndex({ fieldName: 'email', unique: true });
    await this.messagesDb.ensureIndex({ fieldName: 'conversationId' });
    await this.messagesDb.ensureIndex({ fieldName: 'createdAt' });
    await this.conversationsDb.ensureIndex({ fieldName: 'memberIds' });

    const userCount = await this.usersDb.count({});
    if (userCount === 0) {
      console.log('[Database] Local DB files empty. Seeding initial workspace to data/*.db...');
      const { users, conversations, messages } = await getInitialData();
      await this.usersDb.insert(users);
      await this.conversationsDb.insert(conversations);
      await this.messagesDb.insert(messages);
      console.log('[Database] Workspace seed persisted to disk (data/users.db, conversations.db, messages.db).');
    } else {
      console.log(`[Database] Local NeDB loaded from disk (${userCount} users registered).`);
    }

    this.isInitialized = true;
  }

  // --- Users ---
  async getUserById(id, includePassword = false) {
    if (this.useMongoose) {
      const query = User.findById(id);
      if (includePassword) query.select('+passwordHash');
      const user = await query.lean();
      return sanitizeUser(user, includePassword);
    }

    const user = await this.usersDb.findOne({ _id: id });
    return sanitizeUser(user, includePassword);
  }

  async getUserByEmail(email, includePassword = false) {
    const pattern = new RegExp(`^${escapeRegex(email.trim())}$`, 'i');

    if (this.useMongoose) {
      const query = User.findOne({ email: { $regex: pattern } });
      if (includePassword) query.select('+passwordHash');
      const user = await query.lean();
      return sanitizeUser(user, includePassword);
    }

    const user = await this.usersDb.findOne({ email: { $regex: pattern } });
    return sanitizeUser(user, includePassword);
  }

  async createUser(data) {
    const _id = 'user_' + uuidv4().slice(0, 8);
    const newUser = {
      ...data,
      _id,
      name: data.name.trim(),
      email: data.email.toLowerCase().trim(),
      passwordHash: data.passwordHash || '',
      authProvider: data.authProvider || 'local',
      googleId: data.googleId || '',
      avatarUrl:
        data.avatarUrl ||
        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(data.name)}`,
      status: data.status || 'online',
      statusMessage: data.statusMessage || '',
      lastSeenAt: new Date(),
      socketIds: [],
      createdAt: new Date(),
    };

    if (this.useMongoose) {
      const created = await User.create(newUser);
      return sanitizeUser(created, false);
    }

    await this.usersDb.insert(newUser);
    return sanitizeUser(newUser, false);
  }

  async updateUser(id, updates) {
    if (this.useMongoose) {
      const updated = await User.findByIdAndUpdate(
        id,
        { $set: { ...updates, updatedAt: new Date() } },
        { new: true }
      ).lean();
      return sanitizeUser(updated, false);
    }

    await this.usersDb.update(
      { _id: id },
      { $set: { ...updates, updatedAt: new Date() } }
    );
    return this.getUserById(id);
  }

  async getAllUsers() {
    if (this.useMongoose) {
      const users = await User.find({}).lean();
      return users.map((u) => sanitizeUser(u, false));
    }

    const users = await this.usersDb.find({});
    return users.map((u) => sanitizeUser(u, false));
  }

  // --- Sockets & Presence ---
  async addSocketId(userId, socketId) {
    if (this.useMongoose) {
      const updated = await User.findByIdAndUpdate(
        userId,
        {
          $addToSet: { socketIds: socketId },
          $set: { status: 'online', lastSeenAt: new Date() },
        },
        { new: true }
      ).lean();
      return sanitizeUser(updated, false);
    }

    const user = await this.usersDb.findOne({ _id: userId });
    if (!user) return null;
    const socketIds = user.socketIds ? [...user.socketIds] : [];
    if (!socketIds.includes(socketId)) {
      socketIds.push(socketId);
    }
    await this.usersDb.update(
      { _id: userId },
      { $set: { socketIds, status: 'online', lastSeenAt: new Date() } }
    );
    return this.getUserById(userId);
  }

  async removeSocketId(socketId) {
    if (this.useMongoose) {
      const user = await User.findOneAndUpdate(
        { socketIds: socketId },
        { $pull: { socketIds: socketId } },
        { new: true }
      );
      if (!user) return null;
      if (!user.socketIds || user.socketIds.length === 0) {
        user.status = 'offline';
        user.lastSeenAt = new Date();
        await user.save();
      }
      return sanitizeUser(user, false);
    }

    const user = await this.usersDb.findOne({ socketIds: socketId });
    if (!user) return null;
    const socketIds = user.socketIds.filter((id) => id !== socketId);
    const updates = { socketIds };
    if (socketIds.length === 0) {
      updates.status = 'offline';
      updates.lastSeenAt = new Date();
    }
    await this.usersDb.update({ _id: user._id }, { $set: updates });
    return this.getUserById(user._id);
  }

  // --- Conversations ---
  async getConversationsForUser(userId) {
    if (this.useMongoose) {
      const convs = await Conversation.find({ memberIds: userId })
        .sort({ lastMessageAt: -1 })
        .lean();

      const allMemberIds = Array.from(
        new Set(convs.flatMap((c) => c.memberIds || []))
      );
      const users = await User.find({ _id: { $in: allMemberIds } }).lean();
      const userMap = new Map(users.map((u) => [u._id, sanitizeUser(u, false)]));

      return Promise.all(
        convs.map(async (conv) => {
          const members = (conv.memberIds || [])
            .map((mId) => userMap.get(mId))
            .filter(Boolean);

          const unreadCount = await Message.countDocuments({
            conversationId: conv._id,
            senderId: { $ne: userId },
            deletedAt: null,
            'readBy.userId': { $ne: userId },
          });

          return { ...conv, members, unreadCount };
        })
      );
    }

    const convs = await this.conversationsDb.find({ memberIds: userId });
    const allUsers = await this.usersDb.find({});
    const userMap = new Map(allUsers.map((u) => [u._id, sanitizeUser(u, false)]));

    const results = [];
    for (const conv of convs) {
      const members = (conv.memberIds || [])
        .map((mId) => userMap.get(mId))
        .filter(Boolean);

      const unreadCount = await this.messagesDb.count({
        conversationId: conv._id,
        senderId: { $ne: userId },
        deletedAt: null,
        'readBy.userId': { $ne: userId },
      });

      results.push({
        ...conv,
        members,
        unreadCount,
      });
    }

    return results.sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
  }

  async getConversationById(id) {
    if (this.useMongoose) {
      const conv = await Conversation.findById(id).lean();
      if (!conv) return null;
      const users = await User.find({ _id: { $in: conv.memberIds || [] } }).lean();
      const members = users.map((u) => sanitizeUser(u, false));
      return { ...conv, members };
    }

    const conv = await this.conversationsDb.findOne({ _id: id });
    if (!conv) return null;

    const allUsers = await this.usersDb.find({ _id: { $in: conv.memberIds || [] } });
    const members = allUsers.map((u) => sanitizeUser(u, false));

    return { ...conv, members };
  }

  async createConversation(data) {
    const _id =
      data.type === 'group'
        ? 'conv_chan_' + uuidv4().slice(0, 8)
        : 'conv_dm_' + uuidv4().slice(0, 8);

    const newConv = {
      ...data,
      _id,
      type: data.type || 'dm',
      name: data.name || '',
      description: data.description || '',
      memberIds: data.memberIds || [],
      adminIds: data.adminIds || [],
      pinnedMessageIds: [],
      lastMessage: null,
      lastMessageAt: new Date(),
      createdAt: new Date(),
    };

    if (this.useMongoose) {
      await Conversation.create(newConv);
      return this.getConversationById(_id);
    }

    await this.conversationsDb.insert(newConv);
    return this.getConversationById(_id);
  }

  async updateConversation(id, updates) {
    if (this.useMongoose) {
      await Conversation.findByIdAndUpdate(id, {
        $set: { ...updates, updatedAt: new Date() },
      });
      return this.getConversationById(id);
    }

    await this.conversationsDb.update(
      { _id: id },
      { $set: { ...updates, updatedAt: new Date() } }
    );
    return this.getConversationById(id);
  }

  // --- Messages & Cursor Pagination ---
  async getMessages(conversationId, { before = null, limit = 30 } = {}) {
    const query = { conversationId };
    if (before) {
      query.createdAt = { $lt: new Date(before) };
    }

    const rawMessages = this.useMongoose
      ? await Message.find(query)
          .sort({ createdAt: -1 })
          .limit(limit + 1)
          .lean()
      : await this.messagesDb
          .find(query)
          .sort({ createdAt: -1 })
          .limit(limit + 1);

    const hasMore = rawMessages.length > limit;
    const page = hasMore ? rawMessages.slice(0, limit) : rawMessages;
    page.reverse();

    const populated = await Promise.all(page.map((m) => this._populateMessage(m)));

    return {
      messages: populated,
      hasMore,
      nextCursor: page.length > 0 ? page[0].createdAt : null,
    };
  }

  async _populateMessage(m) {
    const plain = typeof m.toObject === 'function' ? m.toObject() : m;
    const senderObj = await this.getUserById(plain.senderId, false);

    let replyTo = null;
    if (plain.replyToId) {
      const parent = this.useMongoose
        ? await Message.findById(plain.replyToId).lean()
        : await this.messagesDb.findOne({ _id: plain.replyToId });

      if (parent) {
        const parentSender = await this.getUserById(parent.senderId, false);
        replyTo = {
          _id: parent._id,
          body: parent.body,
          senderName: parentSender ? parentSender.name : 'Unknown User',
          createdAt: parent.createdAt,
        };
      }
    }

    return {
      ...plain,
      sender: senderObj,
      replyTo,
    };
  }

  async getMessageById(id) {
    const msg = this.useMongoose
      ? await Message.findById(id).lean()
      : await this.messagesDb.findOne({ _id: id });
    if (!msg) return null;
    return this._populateMessage(msg);
  }

  async createMessage(data) {
    const _id = 'msg_' + uuidv4().slice(0, 8);
    const newMsg = {
      _id,
      conversationId: data.conversationId,
      senderId: data.senderId,
      body: data.body || '',
      attachments: data.attachments || [],
      replyToId: data.replyToId || null,
      reactions: [],
      readBy: [{ userId: data.senderId, readAt: new Date() }],
      editedAt: null,
      deletedAt: null,
      isPinned: false,
      createdAt: new Date(),
    };

    const sender = await this.getUserById(data.senderId, false);
    const lastMessagePayload = {
      lastMessage: {
        body: newMsg.body || (newMsg.attachments.length > 0 ? '📎 Attachment' : ''),
        senderId: newMsg.senderId,
        senderName: sender ? sender.name : '',
        createdAt: newMsg.createdAt,
      },
      lastMessageAt: newMsg.createdAt,
    };

    if (this.useMongoose) {
      await Message.create(newMsg);
      await Conversation.findByIdAndUpdate(data.conversationId, { $set: lastMessagePayload });
      return this.getMessageById(_id);
    }

    await this.messagesDb.insert(newMsg);
    await this.conversationsDb.update(
      { _id: data.conversationId },
      { $set: lastMessagePayload }
    );
    return this.getMessageById(_id);
  }

  async updateMessage(id, updates) {
    if (this.useMongoose) {
      await Message.findByIdAndUpdate(id, {
        $set: { ...updates, editedAt: new Date() },
      });
      return this.getMessageById(id);
    }

    await this.messagesDb.update(
      { _id: id },
      { $set: { ...updates, editedAt: new Date() } }
    );
    return this.getMessageById(id);
  }

  async deleteMessage(id) {
    const deleteFields = {
      deletedAt: new Date(),
      body: 'This message was deleted',
      attachments: [],
    };

    if (this.useMongoose) {
      await Message.findByIdAndUpdate(id, { $set: deleteFields });
      return this.getMessageById(id);
    }

    await this.messagesDb.update({ _id: id }, { $set: deleteFields });
    return this.getMessageById(id);
  }

  async togglePin(messageId) {
    const msg = this.useMongoose
      ? await Message.findById(messageId).lean()
      : await this.messagesDb.findOne({ _id: messageId });
    if (!msg) return null;

    const newPinned = !msg.isPinned;
    const convOp = newPinned
      ? { $addToSet: { pinnedMessageIds: messageId } }
      : { $pull: { pinnedMessageIds: messageId } };

    if (this.useMongoose) {
      await Message.findByIdAndUpdate(messageId, { $set: { isPinned: newPinned } });
      await Conversation.findByIdAndUpdate(msg.conversationId, convOp);
      return this.getMessageById(messageId);
    }

    await this.messagesDb.update({ _id: messageId }, { $set: { isPinned: newPinned } });
    await this.conversationsDb.update({ _id: msg.conversationId }, convOp);
    return this.getMessageById(messageId);
  }

  async toggleReaction(messageId, userId, emoji) {
    const msg = this.useMongoose
      ? await Message.findById(messageId).lean()
      : await this.messagesDb.findOne({ _id: messageId });
    if (!msg) return null;

    let reactions = (msg.reactions || []).map((r) => ({
      emoji: r.emoji,
      userIds: [...(r.userIds || [])],
    }));
    let group = reactions.find((r) => r.emoji === emoji);

    if (!group) {
      group = { emoji, userIds: [] };
      reactions.push(group);
    }

    if (group.userIds.includes(userId)) {
      group.userIds = group.userIds.filter((id) => id !== userId);
      reactions = reactions.filter((r) => r.userIds.length > 0);
    } else {
      group.userIds.push(userId);
    }

    if (this.useMongoose) {
      await Message.findByIdAndUpdate(messageId, { $set: { reactions } });
      return this.getMessageById(messageId);
    }

    await this.messagesDb.update({ _id: messageId }, { $set: { reactions } });
    return this.getMessageById(messageId);
  }

  async markMessagesAsRead(conversationId, userId) {
    const filter = {
      conversationId,
      senderId: { $ne: userId },
      'readBy.userId': { $ne: userId },
    };

    if (this.useMongoose) {
      const unreadMessages = await Message.find(filter).select('_id').lean();
      if (unreadMessages.length === 0) return [];
      const updatedIds = unreadMessages.map((m) => m._id);
      await Message.updateMany(
        { _id: { $in: updatedIds } },
        { $push: { readBy: { userId, readAt: new Date() } } }
      );
      return updatedIds;
    }

    const unreadMessages = await this.messagesDb.find(filter);
    const updatedIds = [];
    for (const msg of unreadMessages) {
      await this.messagesDb.update(
        { _id: msg._id },
        { $push: { readBy: { userId, readAt: new Date() } } }
      );
      updatedIds.push(msg._id);
    }
    return updatedIds;
  }

  async searchMessages(userId, query) {
    if (!query || !query.trim()) return [];
    const q = escapeRegex(query.trim());

    const convs = this.useMongoose
      ? await Conversation.find({ memberIds: userId }).lean()
      : await this.conversationsDb.find({ memberIds: userId });

    const convIds = convs.map((c) => c._id);
    const convMap = new Map(convs.map((c) => [c._id, c]));

    const filter = {
      conversationId: { $in: convIds },
      deletedAt: null,
      body: { $regex: new RegExp(q, 'i') },
    };

    const matches = this.useMongoose
      ? await Message.find(filter).sort({ createdAt: -1 }).lean()
      : await this.messagesDb.find(filter);

    const populated = await Promise.all(
      matches.map(async (m) => {
        const full = await this._populateMessage(m);
        const conv = convMap.get(m.conversationId);
        return {
          ...full,
          conversationName: conv
            ? conv.type === 'group'
              ? `#${conv.name}`
              : 'Direct Message'
            : '',
        };
      })
    );

    return populated.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  async getPinnedMessages(conversationId) {
    const filter = { conversationId, isPinned: true, deletedAt: null };
    const matches = this.useMongoose
      ? await Message.find(filter).sort({ createdAt: -1 }).lean()
      : await this.messagesDb.find(filter).sort({ createdAt: -1 });

    return Promise.all(matches.map((m) => this._populateMessage(m)));
  }

  // --- Database Stats Diagnostics ---
  async getDatabaseStats() {
    if (this.useMongoose) {
      const [usersCount, conversationsCount, messagesCount] = await Promise.all([
        User.countDocuments({}),
        Conversation.countDocuments({}),
        Message.countDocuments({}),
      ]);

      return {
        engine: 'MongoDB / Mongoose ODM',
        status: 'Connected & Active',
        persistence: `MongoDB (${mongoose.connection.host}/${mongoose.connection.name})`,
        collections: {
          users: usersCount,
          conversations: conversationsCount,
          messages: messagesCount,
        },
      };
    }

    const [usersCount, conversationsCount, messagesCount] = await Promise.all([
      this.usersDb.count({}),
      this.conversationsDb.count({}),
      this.messagesDb.count({}),
    ]);

    return {
      engine: 'NeDB Persistent Engine (Local Fallback)',
      status: 'Connected & Active',
      persistence: isServerless ? 'Ephemeral Temp Storage (/tmp/teamspace-data/*.db)' : 'Disk Storage (data/*.db)',
      collections: {
        users: usersCount,
        conversations: conversationsCount,
        messages: messagesCount,
      },
      files: [
        path.join(dataDir, 'users.db'),
        path.join(dataDir, 'conversations.db'),
        path.join(dataDir, 'messages.db'),
      ],
    };
  }
}

export const store = new PersistentDatabaseStore();
