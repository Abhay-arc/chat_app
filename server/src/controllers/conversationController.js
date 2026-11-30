import { store } from '../data/store.js';

export const getConversations = async (req, res, next) => {
  try {
    const conversations = await store.getConversationsForUser(req.user._id);
    res.json({
      success: true,
      conversations,
    });
  } catch (error) {
    next(error);
  }
};

export const createConversation = async (req, res, next) => {
  try {
    const { type, name, description, memberIds } = req.body;
    const currentUserId = req.user._id;

    // Ensure current user is included in members
    const allMemberIds = Array.from(new Set([currentUserId, ...(memberIds || [])]));

    // If DM, check if conversation already exists between these 2 users
    if (type === 'dm' && allMemberIds.length === 2) {
      const userConvs = await store.getConversationsForUser(currentUserId);
      const existing = userConvs.find(
        (c) =>
          c.type === 'dm' &&
          c.memberIds.length === 2 &&
          allMemberIds.every((id) => c.memberIds.includes(id))
      );
      if (existing) {
        return res.json({
          success: true,
          conversation: existing,
          alreadyExisted: true,
        });
      }
    }

    const conversation = await store.createConversation({
      type: type || 'dm',
      name: type === 'group' ? name : '',
      description: description || '',
      memberIds: allMemberIds,
      adminIds: [currentUserId],
    });

    res.status(201).json({
      success: true,
      conversation,
    });
  } catch (error) {
    next(error);
  }
};

export const getConversationById = async (req, res, next) => {
  try {
    const { id } = req.params;
    const conversation = await store.getConversationById(id);
    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found',
      });
    }

    // Ensure user is member
    if (!conversation.memberIds.includes(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You are not a member of this conversation',
      });
    }

    res.json({
      success: true,
      conversation,
    });
  } catch (error) {
    next(error);
  }
};

export const updateConversation = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, description, addMemberIds, removeMemberIds } = req.body;

    const conversation = await store.getConversationById(id);
    if (!conversation) {
      return res.status(404).json({
        success: false,
        message: 'Conversation not found',
      });
    }

    // Check if user is member
    if (!conversation.memberIds.includes(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Permission denied',
      });
    }

    let updatedMemberIds = [...conversation.memberIds];
    if (Array.isArray(addMemberIds)) {
      addMemberIds.forEach((mId) => {
        if (!updatedMemberIds.includes(mId)) updatedMemberIds.push(mId);
      });
    }
    if (Array.isArray(removeMemberIds)) {
      updatedMemberIds = updatedMemberIds.filter((mId) => !removeMemberIds.includes(mId));
    }

    const updates = {
      memberIds: updatedMemberIds,
    };
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;

    const updated = await store.updateConversation(id, updates);

    res.json({
      success: true,
      conversation: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const getPinnedMessages = async (req, res, next) => {
  try {
    const { id } = req.params;
    const pinnedMessages = await store.getPinnedMessages(id);
    res.json({
      success: true,
      pinnedMessages,
    });
  } catch (error) {
    next(error);
  }
};
