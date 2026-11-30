import { store } from '../data/store.js';

export const getMessages = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { before, limit } = req.query;

    const conv = await store.getConversationById(id);
    if (!conv) {
      return res.status(404).json({ success: false, message: 'Conversation not found' });
    }

    if (!conv.memberIds.includes(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    const parsedLimit = Math.min(Math.max(parseInt(limit, 10) || 30, 1), 100);
    const result = await store.getMessages(id, {
      before: before ? new Date(before) : null,
      limit: parsedLimit,
    });

    res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const createMessage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { body, attachments, replyToId } = req.body;

    const conv = await store.getConversationById(id);
    if (!conv) {
      return res.status(404).json({ success: false, message: 'Conversation not found' });
    }

    if (!conv.memberIds.includes(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }

    if ((!body || !body.trim()) && (!attachments || attachments.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Message must have text or attachment',
      });
    }

    const message = await store.createMessage({
      conversationId: id,
      senderId: req.user._id,
      body: body ? body.trim() : '',
      attachments: attachments || [],
      replyToId: replyToId || null,
    });

    res.status(201).json({
      success: true,
      message,
    });
  } catch (error) {
    next(error);
  }
};

export const editMessage = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { body } = req.body;

    const msg = await store.getMessageById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    if (msg.senderId !== req.user._id) {
      return res.status(403).json({
        success: false,
        message: 'Only the sender can edit this message',
      });
    }

    if (msg.deletedAt) {
      return res.status(400).json({
        success: false,
        message: 'Cannot edit a deleted message',
      });
    }

    const updated = await store.updateMessage(id, { body });

    res.json({
      success: true,
      message: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteMessage = async (req, res, next) => {
  try {
    const { id } = req.params;

    const msg = await store.getMessageById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    if (msg.senderId !== req.user._id) {
      return res.status(403).json({
        success: false,
        message: 'Only the sender can delete this message',
      });
    }

    const deleted = await store.deleteMessage(id);

    res.json({
      success: true,
      message: deleted,
    });
  } catch (error) {
    next(error);
  }
};

export const togglePin = async (req, res, next) => {
  try {
    const { id } = req.params;

    const msg = await store.getMessageById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    const updated = await store.togglePin(id);

    res.json({
      success: true,
      message: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const toggleReaction = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { emoji } = req.body;

    if (!emoji) {
      return res.status(400).json({ success: false, message: 'Emoji is required' });
    }

    const msg = await store.getMessageById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found' });
    }

    const updated = await store.toggleReaction(id, req.user._id, emoji);

    res.json({
      success: true,
      message: updated,
    });
  } catch (error) {
    next(error);
  }
};

export const markRead = async (req, res, next) => {
  try {
    const { id } = req.params;
    const updatedIds = await store.markMessagesAsRead(id, req.user._id);

    res.json({
      success: true,
      updatedIds,
    });
  } catch (error) {
    next(error);
  }
};
