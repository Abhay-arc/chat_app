import React, { createContext, useContext, useReducer, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { apiClient } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { useSocket } from './SocketContext.jsx';
import { playMessageSound } from '../utils/audio.js';

const ChatContext = createContext(null);

const deduplicateMessages = (list) => {
  const seen = new Set();
  const out = [];
  for (const m of list) {
    if (!m?._id || seen.has(m._id)) continue;
    seen.add(m._id);
    out.push(m);
  }
  return out;
};

// Message state reducer showcasing React useReducer
const messagesReducer = (state, action) => {
  switch (action.type) {
    case 'SET_MESSAGES':
      return deduplicateMessages(action.payload);

    case 'PREPEND_MESSAGES': {
      const existingIds = new Set(state.map((m) => m._id));
      const filtered = action.payload.filter((m) => !existingIds.has(m._id));
      return deduplicateMessages([...filtered, ...state]);
    }

    case 'ADD_MESSAGE': {
      const incoming = action.payload;
      const matchIndex = state.findIndex(
        (m) =>
          m._id === incoming._id ||
          (incoming.tempId && (m._id === incoming.tempId || m.tempId === incoming.tempId))
      );

      if (matchIndex !== -1) {
        const next = state.map((m, idx) =>
          idx === matchIndex ? { ...m, ...incoming, status: incoming.status || m.status || 'sent' } : m
        );
        return deduplicateMessages(next);
      }

      return [...state, incoming];
    }

    case 'CONFIRM_OPTIMISTIC': {
      const { tempId, confirmedMessage } = action.payload;
      let replaced = false;
      const mapped = state.map((m) => {
        if (m._id === tempId || m.tempId === tempId) {
          replaced = true;
          return { ...confirmedMessage, status: 'sent' };
        }
        return m;
      });
      if (!replaced && !mapped.some((m) => m._id === confirmedMessage._id)) {
        mapped.push({ ...confirmedMessage, status: 'sent' });
      }
      return deduplicateMessages(mapped);
    }

    case 'FAIL_OPTIMISTIC': {
      const { tempId } = action.payload;
      return state.map((m) => (m._id === tempId ? { ...m, status: 'failed' } : m));
    }

    case 'MERGE_MESSAGES': {
      const serverMessages = action.payload || [];
      if (serverMessages.length === 0) return state;

      const serverById = new Map(serverMessages.map((m) => [m._id, m]));
      const existingIds = new Set(state.map((m) => m._id));
      let changed = false;

      const updatedExisting = state.map((m) => {
        const fresh = serverById.get(m._id);
        if (!fresh) return m;
        const same =
          m.body === fresh.body &&
          m.editedAt === fresh.editedAt &&
          m.deletedAt === fresh.deletedAt &&
          m.isPinned === fresh.isPinned &&
          (m.reactions?.length || 0) === (fresh.reactions?.length || 0) &&
          (m.readBy?.length || 0) === (fresh.readBy?.length || 0);
        if (same) return m;
        changed = true;
        return fresh;
      });

      const brandNew = serverMessages.filter((m) => !existingIds.has(m._id));
      if (!changed && brandNew.length === 0) return state;

      const merged = deduplicateMessages([...updatedExisting, ...brandNew]);
      merged.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      return merged;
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
  const pendingFallbackTimersRef = useRef(new Map());
  const settledTempIdsRef = useRef(new Set());
  const messagesRef = useRef(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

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

  // Mark conversation read (single transport avoids concurrent read-receipt races)
  const markConversationRead = useCallback(
    async (convId) => {
      if (!convId) return;
      try {
        if (socket && connected) {
          socket.emit('message:read', { conversationId: convId });
        } else {
          await apiClient.post(`/conversations/${convId}/read`);
        }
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

      const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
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

      const clearPendingTimer = () => {
        const timer = pendingFallbackTimersRef.current.get(tempId);
        if (timer) {
          clearTimeout(timer);
          pendingFallbackTimersRef.current.delete(tempId);
        }
      };

      const persistViaRest = async () => {
        if (settledTempIdsRef.current.has(tempId)) return;
        settledTempIdsRef.current.add(tempId);
        clearPendingTimer();
        try {
          const res = await apiClient.post(`/conversations/${activeConversationId}/messages`, {
            body: body.trim(),
            attachments,
            replyToId: replyToMessage?._id || null,
          });
          if (res.success && res.message) {
            dispatch({
              type: 'CONFIRM_OPTIMISTIC',
              payload: { tempId, confirmedMessage: res.message },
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
        const fallbackTimer = setTimeout(() => {
          persistViaRest();
        }, 10000);
        pendingFallbackTimersRef.current.set(tempId, fallbackTimer);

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
            if (settledTempIdsRef.current.has(tempId)) return;
            if (ack && ack.success && ack.message) {
              settledTempIdsRef.current.add(tempId);
              clearPendingTimer();
              dispatch({
                type: 'CONFIRM_OPTIMISTIC',
                payload: { tempId, confirmedMessage: ack.message },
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
      if (newMsg.tempId) {
        settledTempIdsRef.current.add(newMsg.tempId);
        const timer = pendingFallbackTimersRef.current.get(newMsg.tempId);
        if (timer) {
          clearTimeout(timer);
          pendingFallbackTimersRef.current.delete(newMsg.tempId);
        }
      }

      // If message is for currently open conversation
      if (newMsg.conversationId === activeConversationId) {
        const isSender = newMsg.senderId === user?._id;
        dispatch({
          type: 'ADD_MESSAGE',
          payload: { ...newMsg, status: isSender ? 'sent' : 'delivered' },
        });
        if (!isSender) {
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

  // Background cross-instance sync ensures receivers on different serverless regions get messages reliably
  useEffect(() => {
    if (!user || !activeConversationId) return undefined;

    let cancelled = false;
    const syncActiveConversation = async () => {
      if (cancelled || document.visibilityState === 'hidden') return;
      try {
        const res = await apiClient.get(`/conversations/${activeConversationId}/messages?limit=30`);
        if (cancelled || !res?.success || !Array.isArray(res.messages)) return;

        const knownIds = new Set(messagesRef.current.map((m) => m._id));
        const incomingFromOthers = res.messages.filter(
          (m) => !knownIds.has(m._id) && m.senderId !== user._id
        );

        dispatch({ type: 'MERGE_MESSAGES', payload: res.messages });

        if (incomingFromOthers.length > 0) {
          playMessageSound();
          markConversationRead(activeConversationId);
        }
      } catch {
        // Ignore transient background sync errors
      }
    };

    const msgTimer = setInterval(syncActiveConversation, 3000);
    const convTimer = setInterval(() => {
      if (!cancelled && document.visibilityState !== 'hidden') {
        apiClient
          .get('/conversations')
          .then((res) => {
            if (!cancelled && res?.success && Array.isArray(res.conversations)) {
              setConversations(res.conversations);
            }
          })
          .catch(() => {});
      }
    }, 6000);

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncActiveConversation();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      cancelled = true;
      clearInterval(msgTimer);
      clearInterval(convTimer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user, activeConversationId, markConversationRead]);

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
