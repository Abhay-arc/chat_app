import express from 'express';
import {
  register,
  login,
  getMe,
  updateProfile,
  getAllUsers,
  getDemoAccounts,
  getGoogleAuthStatus,
  googleAuthStart,
  googleAuthCallback,
} from '../controllers/authController.js';
import { authenticate } from '../middlewares/auth.js';
import { validateRegister, validateLogin } from '../middlewares/validate.js';

const router = express.Router();

router.post('/register', validateRegister, register);
router.post('/login', validateLogin, login);
router.get('/google/status', getGoogleAuthStatus);
router.get('/google', googleAuthStart);
router.get('/google/callback', googleAuthCallback);
router.get('/demo-accounts', getDemoAccounts);
router.get('/me', authenticate, getMe);
router.put('/profile', authenticate, updateProfile);
router.get('/users', authenticate, getAllUsers);

export default router;
