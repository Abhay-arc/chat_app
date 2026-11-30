import React, { createContext, useContext, useReducer, useState, useEffect, useCallback, useMemo } from 'react';
import { apiClient } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { useSocket } from './SocketContext.jsx';
import { playMessageSound } from '../utils/audio.js';

const ChatContext = createContext(null);

// Message state reducer showcasing React useReducer
const messagesReducer = (state, action) => {
  switch (action.type) {
    case 'SET_MESSAGES':
      return action.payload;

    case 'PREPEND_MESSAGES': {
      // Avoid duplicate messages
      const existingIds = new Set(state.map((m) => m._id));
      const filtered = action.payload.filter((m) => !existingIds.has(m._id));
      return [...filtered, ...state];
    }

    case 'ADD_MESSAGE': {
      // Check if already in state
      if (state.some((m) => m._id === action.payload._id)) {
        return state;
      }
      return [...state, action.payload];
    }

    case 'CONFIRM_OPTIMISTIC': {
      const { tempId, confirmedMessage } = action.payload;
      return state.map((m) => (m._id === tempId || m.tempId === tempId ? confirmedMessage : m));
    }

    case 'FAIL_OPTIMISTIC': {
      const { tempId } = action.payload;
      return state.map((m) => (m._id === tempId ? { ...m, status: 'failed' } : m));
    }

    case 'UPDATE_MESSAGE': {
      const updated = action.payload;
      return state.map((m) => (m._id === updated._id ? { ...m, ...updated } : m));
    }

    case 'MARK_READ_RECEIPT': {
      const { userId, messageIds, readAt } = action.payload;
      return state.map((m) => {
        if (messageIds.includes(m._id)) {
          const readBy = m.readBy || [];
          if (!readBy.some((r) => r.userId === userId)) {
            return {
              ...m,
              readBy: [...readBy, { userId, readAt: readAt || new Date() }],
            };
          }
        }
        return m;
      });
    }

    default:
      return state;
  }
};

export const ChatProvider = ({ children }) => {
  const { user } = useAuth();
  const { socket, connected } = useSocket();

  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [loadingConversations, setLoadingConversations] = useState(true);

  const [messages, dispatch] = useReducer(messagesReducer, []);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [oldestCursor, setOldestCursor] = useState(null);

  const [replyingTo, setReplyingTo] = useState(null);
  const [pinnedMessages, setPinnedMessages] = useState([]);

  // Fetch all conversations for user
  const fetchConversations = useCallback(async () => {
    try {
      setLoadingConversations(true);
      const res = await apiClient.get('/conversations');
      if (res.success) {
        setConversations(res.conversations);
        // Default select first channel if none selected
        if (!activeConversationId && res.conversations.length > 0) {
          setActiveConversationId(res.conversations[0]._id);
        }
      }
    } catch (err) {
      console.error('Failed to load conversations:', err);
    } finally {
      setLoadingConversations(false);
    }
  }, [activeConversationId]);

  useEffect(() => {
    if (user) {
      fetchConversations();
    }
  }, [user, fetchConversations]);

  // Current active conversation object
  const activeConversation = useMemo(() => {
    return conversations.find((c) => c._id === activeConversationId) || null;
  }, [conversations, activeConversationId]);

  // Fetch message history for active conversation (Initial load)
  useEffect(() => {
    if (!activeConversationId) return;

    let isMounted = true;
    const fetchHistory = async () => {
      try {
        setLoadingMessages(true);
        // Join conversation room in socket
        if (socket && connected) {
          socket.emit('conversation:join', activeConversationId);
        }

        const res = await apiClient.get(`/conversations/${activeConversationId}/messages?limit=30`);
        if (isMounted && res.success) {
          dispatch({ type: 'SET_MESSAGES', payload: res.messages });
          setHasMoreMessages(res.hasMore);
          setOldestCursor(res.nextCursor);

          // Mark active conversation read
          markConversationRead(activeConversationId);
        }
      } catch (err) {
        console.error('Failed to load messages:', err);
      } finally {
        if (isMounted) setLoadingMessages(false);
      }
    };

    fetchHistory();

    // Fetch pinned messages for this conversation
    apiClient
      .get(`/conversations/${activeConversationId}/pinned`)
      .then((res) => {
        if (res.success) setPinnedMessages(res.pinnedMessages);
      })
      .catch(() => {});

    return () => {
      isMounted = false;
      setReplyingTo(null);
    };
  }, [activeConversationId, socket, connected]);

  // Load older messages (Reverse-chronological cursor pagination)
  const loadOlderMessages = useCallback(async () => {
    if (!activeConversationId || !hasMoreMessages || loadingOlder || !oldestCursor) return;

    try {
      setLoadingOlder(true);
      const res = await apiClient.get(
        `/conversations/${activeConversationId}/messages?limit=30&before=${encodeURIComponent(
          oldestCursor
        )}`
      );
      if (res.success) {
        dispatch({ type: 'PREPEND_MESSAGES', payload: res.messages });
        setHasMoreMessages(res.hasMore);
        setOldestCursor(res.nextCursor);
      }
    } catch (err) {
      console.error('Failed to load older messages:', err);
    } finally {
      setLoadingOlder(false);
    }
  }, [activeConversationId, hasMoreMessages, loadingOlder, oldestCursor]);

  // Mark conversation read
  const markConversationRead = useCallback(
    async (convId) => {
      if (!convId) return;
      try {
        await apiClient.post(`/conversations/${convId}/read`);
        if (socket && connected) {
          socket.emit('message:read', { conversationId: convId });
        }
        // Reset unread count locally
        setConversations((prev) =>
          prev.map((c) => (c._id === convId ? { ...c, unreadCount: 0 } : c))
        );
      } catch (err) {
        console.warn('Failed to mark read:', err);
      }
    },
    [socket, connected]
  );

  // Send Message with Optimistic UI
  const sendMessage = useCallback(
    async (body, attachments = [], replyToMessage = null) => {
      if (!activeConversationId || (!body.trim() && attachments.length === 0)) return;

      const tempId = 'temp_' + Date.now();
      const optimisticMessage = {
        _id: tempId,
        tempId,
        conversationId: activeConversationId,
        senderId: user._id,
        sender: {
          _id: user._id,
          name: user.name,
          avatarUrl: user.avatarUrl,
        },
        body: body.trim(),
        attachments,
        replyTo: replyToMessage
          ? {
              _id: replyToMessage._id,
              body: replyToMessage.body,
              senderName: replyToMessage.sender?.name || 'User',
            }
          : null,
        reactions: [],
        readBy: [{ userId: user._id, readAt: new Date() }],
        status: 'sending', // Optimistic pending state
        createdAt: new Date(),
      };

      // 1. Immediately append to UI optimistically
      dispatch({ type: 'ADD_MESSAGE', payload: optimisticMessage });
      setReplyingTo(null);

      const persistViaRest = async () => {
        try {
          const res = await apiClient.post(`/conversations/${activeConversationId}/messages`, {
            body: body.trim(),
            attachments,
            replyToId: replyToMessage?._id || null,
          });
          if (res.success && res.message) {
            dispatch({
              type: 'CONFIRM_OPTIMISTIC',
              payload: { tempId, confirmedMessage: { ...res.message, status: 'sent' } },
            });
            return;
          }
          dispatch({ type: 'FAIL_OPTIMISTIC', payload: { tempId } });
        } catch (err) {
          dispatch({ type: 'FAIL_OPTIMISTIC', payload: { tempId } });
        }
      };

      // 2. Deliver via WebSocket with ack callback and automatic REST persistence fallback
      if (socket && connected) {
        let acked = false;
        const fallbackTimer = setTimeout(() => {
          if (!acked) {
            acked = true;
            persistViaRest();
          }
        }, 5000);

        socket.emit(
          'message:send',
          {
            conversationId: activeConversationId,
            body: body.trim(),
            attachments,
            replyToId: replyToMessage?._id || null,
            tempId,
          },
          (ack) => {
            if (acked) return;
            acked = true;
            clearTimeout(fallbackTimer);
            if (ack && ack.success && ack.message) {
              dispatch({
                type: 'CONFIRM_OPTIMISTIC',
                payload: { tempId, confirmedMessage: { ...ack.message, status: 'sent' } },
              });
            } else {
              persistViaRest();
            }
          }
        );
      } else {
        // Fallback to REST API if socket temporarily disconnected
        await persistViaRest();
      }
    },
    [activeConversationId, user, socket, connected]
  );

  // Edit Message
  const editMessage = useCallback(async (messageId, newBody) => {
    try {
      const res = await apiClient.put(`/messages/${messageId}`, { body: newBody });
      if (res.success) {
        dispatch({ type: 'UPDATE_MESSAGE', payload: res.message });
      }
    } catch (err) {
      console.error('Failed to edit message:', err);
    }
  }, []);

  // Delete Message (Soft delete)
  const deleteMessage = useCallback(async (messageId) => {
    try {
      const res = await apiClient.delete(`/messages/${messageId}`);
      if (res.success) {
        dispatch({ type: 'UPDATE_MESSAGE', payload: res.message });
      }
    } catch (err) {
      console.error('Failed to delete message:', err);
    }
  }, []);

  // Toggle Reaction
  const toggleReaction = useCallback(
    async (messageId, emoji) => {
      if (socket && connected) {
        socket.emit('message:react', { messageId, emoji }, (ack) => {
          if (ack && ack.success) {
            dispatch({ type: 'UPDATE_MESSAGE', payload: ack.message });
          }
        });
      } else {
        try {
          const res = await apiClient.post(`/messages/${messageId}/reactions`, { emoji });
          if (res.success) {
            dispatch({ type: 'UPDATE_MESSAGE', payload: res.message });
          }
        } catch (err) {
          console.error('Failed to toggle reaction:', err);
        }
      }
    },
    [socket, connected]
  );

  // Toggle Pin
  const togglePin = useCallback(
    async (messageId) => {
      if (socket && connected) {
        socket.emit('message:pin', { messageId }, (ack) => {
          if (ack && ack.success) {
            dispatch({ type: 'UPDATE_MESSAGE', payload: ack.message });
            setPinnedMessages((prev) => {
              if (ack.message.isPinned) {
                return [ack.message, ...prev];
              }
              return prev.filter((p) => p._id !== messageId);
            });
          }
        });
      } else {
        try {
          const res = await apiClient.post(`/messages/${messageId}/pin`);
          if (res.success) {
            dispatch({ type: 'UPDATE_MESSAGE', payload: res.message });
          }
        } catch (err) {
          console.error('Failed to toggle pin:', err);
        }
      }
    },
    [socket, connected]
  );

  // Listen to Socket.io incoming live events
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (newMsg) => {
      // If message is for currently open conversation
      if (newMsg.conversationId === activeConversationId) {
        dispatch({ type: 'ADD_MESSAGE', payload: { ...newMsg, status: 'delivered' } });
        // Mark as read immediately since user is actively in this room
        if (newMsg.senderId !== user?._id) {
          playMessageSound();
          markConversationRead(activeConversationId);
        }
      } else {
        // Message is for another conversation - increment its unread count & play chime
        playMessageSound();
        setConversations((prev) =>
          prev.map((c) =>
            c._id === newMsg.conversationId
              ? {
                  ...c,
                  unreadCount: (c.unreadCount || 0) + 1,
                  lastMessage: {
                    body: newMsg.body,
                    senderName: newMsg.sender?.name,
                    createdAt: newMsg.createdAt,
                  },
                  lastMessageAt: newMsg.createdAt,
                }
              : c
          )
        );
      }
    };

    const handleMessageUpdated = (updatedMsg) => {
      if (updatedMsg.conversationId === activeConversationId) {
        dispatch({ type: 'UPDATE_MESSAGE', payload: updatedMsg });
      }
    };

    const handleReceiptRead = (data) => {
      if (data.conversationId === activeConversationId) {
        dispatch({ type: 'MARK_READ_RECEIPT', payload: data });
      }
    };

    socket.on('message:new', handleNewMessage);
    socket.on('message:updated', handleMessageUpdated);
    socket.on('receipt:read', handleReceiptRead);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('message:updated', handleMessageUpdated);
      socket.off('receipt:read', handleReceiptRead);
    };
  }, [socket, activeConversationId, user, markConversationRead]);

  // Create new conversation (channel or DM)
  const createNewConversation = useCallback(async (data) => {
    const res = await apiClient.post('/conversations', data);
    if (res.success && res.conversation) {
      setConversations((prev) => {
        const exists = prev.some((c) => c._id === res.conversation._id);
        if (exists) return prev;
        return [res.conversation, ...prev];
      });
      setActiveConversationId(res.conversation._id);
      return res.conversation;
    }
    throw new Error(res.message || 'Failed to create conversation');
  }, []);

  return (
    <ChatContext.Provider
      value={{
        conversations,
        setConversations,
        activeConversationId,
        setActiveConversationId,
        activeConversation,
        loadingConversations,
        fetchConversations,
        messages,
        loadingMessages,
        loadingOlder,
        hasMoreMessages,
        loadOlderMessages,
        sendMessage,
        editMessage,
        deleteMessage,
        toggleReaction,
        togglePin,
        replyingTo,
        setReplyingTo,
        pinnedMessages,
        createNewConversation,
        markConversationRead,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = () => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};
