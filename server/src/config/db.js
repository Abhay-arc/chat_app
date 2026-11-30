import mongoose from 'mongoose';
import User from '../models/User.js';
import Conversation from '../models/Conversation.js';
import Message from '../models/Message.js';
import { getInitialData } from '../data/seed.js';
import { store } from '../data/store.js';

export const connectDB = async (customUri = null) => {
  const uri = customUri || process.env.MONGODB_URI;

  if (!uri || !uri.trim()) {
    console.log('[Database] MONGODB_URI not set. Using Local Persistent Database (data/*.db).');
    await store.init();
    return false;
  }

  const cleanUri = uri.trim();

  try {
    const maskedUri = cleanUri.replace(/\/\/([^:]+):([^@]+)@/, '//$1:****@');
    console.log(`[Database] Connecting to MongoDB at: ${maskedUri}...`);

    // Allow switching URIs cleanly at runtime via /api/database/connect
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }

    await mongoose.connect(cleanUri, {
      serverSelectionTimeoutMS: 5000,
    });

    console.log('[Database] MongoDB Connected Successfully via Mongoose! 🚀');

    // Auto-seed MongoDB if collections are empty
    await seedMongoIfEmpty();

    return true;
  } catch (err) {
    console.warn(`[Database] MongoDB connection error (${err.message}).`);
    console.warn('[Database] Falling back to Local Persistent Database (data/*.db).');
    await store.init();
    return false;
  }
};

const seedMongoIfEmpty = async () => {
  try {
    const userCount = await User.countDocuments({});
    if (userCount === 0) {
      console.log('[Database] MongoDB is empty. Seeding initial team, channels, and messages...');
      const { users, conversations, messages } = await getInitialData();
      await User.insertMany(users);
      await Conversation.insertMany(conversations);
      await Message.insertMany(messages);
      console.log('[Database] MongoDB seeded with initial team, channels, and messages.');
    } else {
      console.log(`[Database] MongoDB active (${userCount} users present).`);
    }
  } catch (err) {
    console.warn('[Database] MongoDB seeding check warning:', err.message);
  }
};

export const isMongoConnected = () => {
  return mongoose.connection.readyState === 1;
};

export const getMongoDetails = () => {
  if (mongoose.connection.readyState !== 1) {
    return {
      connected: false,
      readyState: mongoose.connection.readyState,
      status: 'Disconnected / Using Local NeDB Fallback',
    };
  }

  return {
    connected: true,
    readyState: 1,
    status: 'Connected to MongoDB (Mongoose ODM)',
    host: mongoose.connection.host,
    name: mongoose.connection.name,
    port: mongoose.connection.port,
  };
};
