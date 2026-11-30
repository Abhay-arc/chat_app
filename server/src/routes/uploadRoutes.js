import express from 'express';
import { handleFileUpload } from '../controllers/uploadController.js';
import { upload } from '../middlewares/upload.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

router.use(authenticate);

// Support both 'files' array and 'file' single field
router.post('/', upload.any(), handleFileUpload);

export default router;
