import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import { connectDB, getMongoDetails } from './config/db.js';
import { setupRedisAdapter } from './config/redis.js';
import { initializeSocketIO } from './sockets/socketManager.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { store } from './data/store.js';

import authRoutes from './routes/authRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import searchRoutes from './routes/searchRoutes.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// 1. CORS & JSON parsing
app.use(
  cors({
    origin: [CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 2. Static uploads directory
const uploadsPath = path.resolve(__dirname, '../uploads');
app.use('/uploads', express.static(uploadsPath));

// 3. Health & diagnostics
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'Real-Time Chat & Team Collaboration API',
    version: '1.0.0',
  });
});

app.get('/api/database/stats', async (req, res, next) => {
  try {
    const stats = await store.getDatabaseStats();
    const mongoDetails = getMongoDetails();
    res.json({
      success: true,
      database: {
        ...stats,
        mongoAtlas: mongoDetails,
      },
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/database/connect', async (req, res) => {
  const { uri } = req.body;
  if (!uri || !uri.trim()) {
    return res.status(400).json({
      success: false,
      message: 'MongoDB Atlas connection string is required',
    });
  }

  const connected = await connectDB(uri.trim());
  if (connected) {
    const details = getMongoDetails();
    res.json({
      success: true,
      message: 'Connected to MongoDB Atlas Cloud successfully! 🚀',
      details,
    });
  } else {
    res.status(400).json({
      success: false,
      message: 'Failed to connect to MongoDB Atlas. Ensure credentials are correct and IP 0.0.0.0/0 is whitelisted in Atlas Network Access.',
    });
  }
});

// 4. REST API Endpoints
app.use('/api/auth', authRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/search', searchRoutes);

// 5. Error Handler
app.use(errorHandler);

// 6. Socket.io Mount & CORS
const io = new Server(server, {
  cors: {
    origin: [CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 10000,
  pingTimeout: 5000,
});

// 7. Initialize Database, Redis Adapter, and Socket Manager
const startServer = async () => {
  try {
    await connectDB();
    await setupRedisAdapter(io);
    initializeSocketIO(io);

    server.listen(PORT, () => {
      console.log(`=======================================================`);
      console.log(`🚀 Real-Time Chat Server running on http://localhost:${PORT}`);
      console.log(`⚡ WebSocket persistent gateway ready for connections`);
      console.log(`📁 Static files served at http://localhost:${PORT}/uploads`);
      console.log(`=======================================================`);
    });
  } catch (err) {
    console.error('Fatal Server Startup Error:', err);
    process.exit(1);
  }
};

startServer();

export { app, server, io };
