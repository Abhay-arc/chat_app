import express from 'express';
import {
  editMessage,
  deleteMessage,
  togglePin,
  toggleReaction,
} from '../controllers/messageController.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

router.use(authenticate);

router.put('/:id', editMessage);
router.delete('/:id', deleteMessage);
router.post('/:id/pin', togglePin);
router.post('/:id/reactions', toggleReaction);

export default router;
