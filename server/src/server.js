import express from 'express';
import http from 'http';
import { Readable } from 'stream';
import { Server } from 'socket.io';
import cors from 'cors';
import dotenv from 'dotenv';
import { get as getBlob } from '@vercel/blob';

import { connectDB, getMongoDetails } from './config/db.js';
import { setupRedisAdapter } from './config/redis.js';
import { initializeSocketIO } from './sockets/socketManager.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { uploadDir } from './middlewares/upload.js';
import { store } from './data/store.js';

import authRoutes from './routes/authRoutes.js';
import conversationRoutes from './routes/conversationRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import uploadRoutes from './routes/uploadRoutes.js';
import searchRoutes from './routes/searchRoutes.js';
import callRoutes from './routes/callRoutes.js';

dotenv.config();

const app = express();
const server = http.createServer(app);
app.set('trust proxy', 1);

const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';
const configuredOrigins = CLIENT_URL.split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const allowedOrigins = new Set([
  ...configuredOrigins,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
]);

const corsOrigin = (origin, callback) => {
  if (!origin) return callback(null, true);
  const normalized = origin.replace(/\/+$/, '');
  if (
    allowedOrigins.has(normalized) ||
    (process.env.VERCEL && normalized.endsWith('.vercel.app'))
  ) {
    return callback(null, true);
  }
  return callback(null, false);
};

// 1. CORS & JSON parsing
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Ensure database/seed initialization completes before handling requests on serverless cold starts
let initPromise = null;
const ensureInitialized = () => {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDB();
      await setupRedisAdapter(io);
    })();
  }
  return initPromise;
};

app.use(async (req, res, next) => {
  try {
    await ensureInitialized();
    next();
  } catch (err) {
    next(err);
  }
});

// 2. Static uploads directory & private Vercel Blob attachment stream
app.get('/uploads/blob', async (req, res, next) => {
  try {
    const pathname = String(req.query.pathname || '');
    if (!pathname.startsWith('teamspace/uploads/')) {
      return res.status(403).json({ success: false, message: 'Invalid attachment path' });
    }
    const result = await getBlob(pathname, { access: 'private' });
    if (!result || result.statusCode !== 200) {
      return res.status(404).json({ success: false, message: 'Attachment not found' });
    }
    res.setHeader('Content-Type', result.blob.contentType || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    Readable.fromWeb(result.stream).pipe(res);
  } catch (err) {
    next(err);
  }
});
app.use('/uploads', express.static(uploadDir));

// 3. Health & diagnostics
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    service: 'Real-Time Chat & Team Collaboration API',
    version: '1.0.0',
  });
});

app.get('/api/webrtc/ice-servers', (req, res) => {
  const defaultServers = [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:openrelay.metered.ca:80' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turns:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ];

  let iceServers = defaultServers;

  if (process.env.ICE_SERVERS_JSON?.trim()) {
    try {
      const parsed = JSON.parse(process.env.ICE_SERVERS_JSON);
      if (Array.isArray(parsed) && parsed.length > 0) {
        iceServers = parsed;
      }
    } catch {
      // Keep default STUN/TURN list when ICE_SERVERS_JSON is invalid
    }
  } else if (process.env.TURN_URL?.trim()) {
    iceServers = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      {
        urls: process.env.TURN_URL.trim(),
        ...(process.env.TURN_USERNAME ? { username: process.env.TURN_USERNAME.trim() } : {}),
        ...(process.env.TURN_CREDENTIAL ? { credential: process.env.TURN_CREDENTIAL.trim() } : {}),
      },
    ];
  }

  res.json({ success: true, iceServers });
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
app.use('/api/calls', callRoutes);

// 5. Error Handler
app.use(errorHandler);

// 6. Socket.io Mount & CORS
const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 25000,
  pingTimeout: 20000,
});

initializeSocketIO(io);

// 7. Initialize Database & Redis Adapter; listen when running as standalone Node server
const startServer = async () => {
  try {
    await ensureInitialized();

    if (!process.env.VERCEL) {
      server.listen(PORT, () => {
        console.log(`=======================================================`);
        console.log(`🚀 Real-Time Chat Server running on http://localhost:${PORT}`);
        console.log(`⚡ WebSocket persistent gateway ready for connections`);
        console.log(`📁 Static files served at http://localhost:${PORT}/uploads`);
        console.log(`=======================================================`);
      });
    }
  } catch (err) {
    console.error('Fatal Server Startup Error:', err);
    if (!process.env.VERCEL) {
      process.exit(1);
    }
  }
};

startServer();

export default server;
export { app, server, io };
