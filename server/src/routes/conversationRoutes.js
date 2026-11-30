import express from 'express';
import {
  getConversations,
  createConversation,
  getConversationById,
  updateConversation,
  getPinnedMessages,
} from '../controllers/conversationController.js';
import {
  getMessages,
  createMessage,
  markRead,
} from '../controllers/messageController.js';
import { authenticate } from '../middlewares/auth.js';
import { validateConversation } from '../middlewares/validate.js';

const router = express.Router();

router.use(authenticate);

router.get('/', getConversations);
router.post('/', validateConversation, createConversation);
router.get('/:id', getConversationById);
router.put('/:id', updateConversation);
router.get('/:id/pinned', getPinnedMessages);

// Nested message history & creation under conversation
router.get('/:id/messages', getMessages);
router.post('/:id/messages', createMessage);
router.post('/:id/read', markRead);

export default router;
