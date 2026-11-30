import { verifyToken } from '../utils/jwt.js';
import { store } from '../data/store.js';

export const initializeSocketIO = (io) => {
  // 1. Handshake Authentication Middleware
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers?.authorization &&
          socket.handshake.headers.authorization.split(' ')[1]);

      if (!token) {
        return next(new Error('Authentication error: Missing JWT token'));
      }

      let decoded;
      try {
        decoded = verifyToken(token);
      } catch (err) {
        return next(new Error('Authentication error: Invalid or expired token'));
      }

      const user = await store.getUserById(decoded.id);
      if (!user) {
        return next(new Error('Authentication error: User not found'));
      }

      socket.user = user;
      next();
    } catch (err) {
      console.error('[Socket Handshake Error]', err);
      next(new Error('Authentication failed'));
    }
  });

  // Active typing debounce map: key = `${conversationId}_${userId}`
  const typingTimeouts = new Map();

  io.on('connection', async (socket) => {
    const user = socket.user;
    console.log(`[Socket Connected] User ${user.name} (${user._id}) - Socket ID: ${socket.id}`);

    // Track socket ID and mark online
    await store.addSocketId(user._id, socket.id);

    // Join personal user room for direct signaling and notifications
    socket.join(`user_${user._id}`);

    // Join all user's existing conversation rooms
    const userConversations = await store.getConversationsForUser(user._id);
    userConversations.forEach((conv) => {
      socket.join(conv._id);
    });

    // Broadcast presence to all other connected clients
    socket.broadcast.emit('user:online', {
      userId: user._id,
      name: user.name,
      status: 'online',
      lastSeenAt: new Date(),
    });

    // 2. Room Join / Leave
    socket.on('conversation:join', (conversationId) => {
      if (conversationId) {
        socket.join(conversationId);
      }
    });

    socket.on('conversation:leave', (conversationId) => {
      if (conversationId) {
        socket.leave(conversationId);
      }
    });

    // 3. Message Send with Acknowledgement callback (for Optimistic UI)
    socket.on('message:send', async (data, ack) => {
      try {
        const { conversationId, body, attachments, replyToId, tempId } = data;

        if (!conversationId) {
          if (typeof ack === 'function') ack({ success: false, error: 'Conversation ID required' });
          return;
        }

        const message = await store.createMessage({
          conversationId,
          senderId: user._id,
          body: body ? body.trim() : '',
          attachments: attachments || [],
          replyToId: replyToId || null,
        });

        // Broadcast to everyone in the conversation room (including sender with tempId for deduplication)
        io.to(conversationId).emit('message:new', {
          ...message,
          tempId: tempId || null,
        });

        // Clear any typing state for this user in this conversation
        const typingKey = `${conversationId}_${user._id}`;
        if (typingTimeouts.has(typingKey)) {
          clearTimeout(typingTimeouts.get(typingKey));
          typingTimeouts.delete(typingKey);
        }
        socket.to(conversationId).emit('user:typing', {
          conversationId,
          userId: user._id,
          userName: user.name,
          isTyping: false,
        });

        // Acknowledge back to sender with confirmed message and matching tempId
        if (typeof ack === 'function') {
          ack({ success: true, message, tempId });
        }
      } catch (err) {
        console.error('[Socket message:send Error]', err);
        if (typeof ack === 'function') {
          ack({ success: false, error: err.message });
        }
      }
    });

    // 4. Typing Indicator with auto-clear debounce
    socket.on('message:typing', ({ conversationId, isTyping }) => {
      if (!conversationId) return;

      const typingKey = `${conversationId}_${user._id}`;

      // Notify others in the room
      socket.to(conversationId).emit('user:typing', {
        conversationId,
        userId: user._id,
        userName: user.name,
        isTyping: !!isTyping,
      });

      if (isTyping) {
        // Auto clear after 4 seconds of inactivity
        if (typingTimeouts.has(typingKey)) {
          clearTimeout(typingTimeouts.get(typingKey));
        }
        const timeout = setTimeout(() => {
          socket.to(conversationId).emit('user:typing', {
            conversationId,
            userId: user._id,
            userName: user.name,
            isTyping: false,
          });
          typingTimeouts.delete(typingKey);
        }, 4000);
        typingTimeouts.set(typingKey, timeout);
      } else {
        if (typingTimeouts.has(typingKey)) {
          clearTimeout(typingTimeouts.get(typingKey));
          typingTimeouts.delete(typingKey);
        }
      }
    });

    // 5. Read Receipts
    socket.on('message:read', async ({ conversationId, messageId }) => {
      if (!conversationId) return;

      const updatedIds = await store.markMessagesAsRead(conversationId, user._id, messageId);
      if (updatedIds.length > 0) {
        io.to(conversationId).emit('receipt:read', {
          conversationId,
          userId: user._id,
          messageIds: updatedIds,
          readAt: new Date(),
        });
      }
    });

    // 6. Real-time Emoji Reactions
    socket.on('message:react', async ({ messageId, emoji }, ack) => {
      try {
        const updated = await store.toggleReaction(messageId, user._id, emoji);
        if (updated) {
          io.to(updated.conversationId).emit('message:updated', updated);
        }
        if (typeof ack === 'function') ack({ success: true, message: updated });
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    // 7. Real-time Pin/Unpin
    socket.on('message:pin', async ({ messageId }, ack) => {
      try {
        const updated = await store.togglePin(messageId);
        if (updated) {
          io.to(updated.conversationId).emit('message:updated', updated);
        }
        if (typeof ack === 'function') ack({ success: true, message: updated });
      } catch (err) {
        if (typeof ack === 'function') ack({ success: false, error: err.message });
      }
    });

    // 8. User Status Message / Mood Change
    socket.on('user:status_update', async ({ status, statusMessage }) => {
      const updated = await store.updateUser(user._id, { status, statusMessage });
      io.emit('user:status_change', {
        userId: user._id,
        status: updated.status,
        statusMessage: updated.statusMessage,
      });
    });

    // 9. WebRTC 1-on-1 Audio/Video Calling Signaling
    const emitToPeer = (targetSocketId, targetUserId, event, payload) => {
      if (targetSocketId) {
        io.to(targetSocketId).emit(event, payload);
      } else if (targetUserId) {
        io.to(`user_${targetUserId}`).emit(event, payload);
      }
    };

    socket.on('call:initiate', (payload) => {
      const { targetUserId, conversationId, callType, callId, signalId } = payload;
      console.log(`[Call] Initiate from ${user.name} to target user ${targetUserId}`);
      io.to(`user_${targetUserId}`).emit('call:incoming', {
        callerId: user._id,
        callerName: user.name,
        callerAvatar: user.avatarUrl,
        callerSocketId: socket.id,
        conversationId,
        callType: callType || 'video',
        callId: callId || null,
        signalId: signalId || null,
      });
    });

    socket.on('call:accept', (payload) => {
      const { callerSocketId, callerId, callId, signalId } = payload;
      console.log(`[Call] Accepted by ${user.name}`);
      emitToPeer(callerSocketId, callerId, 'call:accepted', {
        responderId: user._id,
        responderName: user.name,
        responderSocketId: socket.id,
        callId: callId || null,
        signalId: signalId || null,
      });
    });

    socket.on('call:reject', (payload) => {
      const { callerSocketId, callerId, callId, signalId } = payload;
      console.log(`[Call] Rejected by ${user.name}`);
      emitToPeer(callerSocketId, callerId, 'call:rejected', {
        responderName: user.name,
        callId: callId || null,
        signalId: signalId || null,
      });
    });

    socket.on('webrtc:offer', ({ targetSocketId, targetUserId, offer, callId, signalId }) => {
      if (offer) {
        emitToPeer(targetSocketId, targetUserId, 'webrtc:offer', {
          offer,
          fromSocketId: socket.id,
          fromUserId: user._id,
          callId: callId || null,
          signalId: signalId || null,
        });
      }
    });

    socket.on('webrtc:answer', ({ targetSocketId, targetUserId, answer, callId, signalId }) => {
      if (answer) {
        emitToPeer(targetSocketId, targetUserId, 'webrtc:answer', {
          answer,
          fromSocketId: socket.id,
          fromUserId: user._id,
          callId: callId || null,
          signalId: signalId || null,
        });
      }
    });

    socket.on('webrtc:ice-candidate', ({ targetSocketId, targetUserId, candidate, callId, signalId }) => {
      if (candidate) {
        emitToPeer(targetSocketId, targetUserId, 'webrtc:ice-candidate', {
          candidate,
          fromSocketId: socket.id,
          fromUserId: user._id,
          callId: callId || null,
          signalId: signalId || null,
        });
      }
    });

    socket.on('call:media-state', ({ targetSocketId, targetUserId, micMuted, videoOff, screenSharing, callId, signalId }) => {
      emitToPeer(targetSocketId, targetUserId, 'call:media-state', {
        fromSocketId: socket.id,
        fromUserId: user._id,
        micMuted: !!micMuted,
        videoOff: !!videoOff,
        screenSharing: !!screenSharing,
        callId: callId || null,
        signalId: signalId || null,
      });
    });

    socket.on('call:end', (payload) => {
      const { targetSocketId, targetUserId, conversationId, callId, signalId } = payload;
      console.log(`[Call] Ended by ${user.name}`);
      const endPayload = { by: user.name, callId: callId || null, signalId: signalId || null };
      if (targetSocketId) {
        io.to(targetSocketId).emit('call:ended', endPayload);
      }
      if (targetUserId) {
        io.to(`user_${targetUserId}`).emit('call:ended', endPayload);
      }
      if (conversationId) {
        socket.to(conversationId).emit('call:ended', endPayload);
      }
    });

    // 10. Disconnect & Cleanup
    socket.on('disconnect', async (reason) => {
      console.log(`[Socket Disconnected] User ${user.name} (${user._id}) - Reason: ${reason}`);

      // Clear any pending typing timeouts
      for (const [key, timeout] of typingTimeouts.entries()) {
        if (key.endsWith(`_${user._id}`)) {
          clearTimeout(timeout);
          typingTimeouts.delete(key);
        }
      }

      // Remove socket ID from presence tracking
      const updatedUser = await store.removeSocketId(socket.id);
      if (updatedUser && updatedUser.status === 'offline') {
        socket.broadcast.emit('user:offline', {
          userId: user._id,
          lastSeenAt: updatedUser.lastSeenAt,
          status: 'offline',
        });
      }
    });
  });
};
