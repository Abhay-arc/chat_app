import express from 'express';
import { searchMessages } from '../controllers/searchController.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

router.use(authenticate);

router.get('/messages', searchMessages);

export default router;
