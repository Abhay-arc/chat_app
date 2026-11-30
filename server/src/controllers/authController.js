import bcrypt from 'bcryptjs';
import { store } from '../data/store.js';
import { signToken } from '../utils/jwt.js';

export const register = async (req, res, next) => {
  try {
    const { name, email, password, avatarUrl, statusMessage } = req.body;

    const existingUser = await store.getUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await store.createUser({
      name,
      email,
      passwordHash,
      avatarUrl: avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`,
      statusMessage: statusMessage || 'Exploring the workspace 🚀',
    });

    const token = signToken({ id: user._id, email: user.email });

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const userWithPassword = await store.getUserByEmail(email, true);
    if (!userWithPassword) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const isMatch = await bcrypt.compare(password, userWithPassword.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const user = await store.getUserById(userWithPassword._id);
    const token = signToken({ id: user._id, email: user.email });

    res.json({
      success: true,
      message: 'Logged in successfully',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
};

export const getMe = async (req, res, next) => {
  try {
    res.json({
      success: true,
      user: req.user,
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const { name, avatarUrl, status, statusMessage } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (avatarUrl !== undefined) updates.avatarUrl = avatarUrl;
    if (status !== undefined) updates.status = status;
    if (statusMessage !== undefined) updates.statusMessage = statusMessage;

    const updatedUser = await store.updateUser(req.user._id, updates);

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllUsers = async (req, res, next) => {
  try {
    const users = await store.getAllUsers();
    // Exclude current user from the listing
    const otherUsers = users.filter((u) => u._id !== req.user._id);
    res.json({
      success: true,
      users: otherUsers,
    });
  } catch (error) {
    next(error);
  }
};

export const getDemoAccounts = async (req, res, next) => {
  try {
    const users = await store.getAllUsers();
    const demoList = users.map((u) => ({
      _id: u._id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      status: u.status,
      statusMessage: u.statusMessage,
      password: 'password123',
    }));
    res.json({
      success: true,
      demoAccounts: demoList,
    });
  } catch (error) {
    next(error);
  }
};
