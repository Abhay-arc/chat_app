import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { API_ORIGIN, apiClient } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { startCallRing, stopCallRing } from '../utils/audio.js';

const SocketContext = createContext(null);

const DEFAULT_ICE_SERVERS = [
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

export const SocketProvider = ({ children }) => {
  const { user, token } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState(new Set());
  // typingMap: { [conversationId]: { [userId]: userName } }
  const [typingMap, setTypingMap] = useState({});

  // WebRTC Call & Media States
  const [incomingCall, setIncomingCall] = useState(null);
  const [activeCall, setActiveCall] = useState(null);
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [micMuted, setMicMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [remoteMediaState, setRemoteMediaState] = useState({
    micMuted: false,
    videoOff: false,
    screenSharing: false,
  });
  const [iceState, setIceState] = useState('new');
  const [callError, setCallError] = useState('');

  // Refs to avoid stale closures in Socket & WebRTC callbacks
  const iceServersRef = useRef(DEFAULT_ICE_SERVERS);
  const socketRef = useRef(null);
  const peerConnectionRef = useRef(null);
  const localStreamRef = useRef(null);
  const screenStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const peerSocketIdRef = useRef(null);
  const peerUserIdRef = useRef(null);
  const activeCallIdRef = useRef(null);
  const pendingIceCandidatesRef = useRef([]);
  const activeCallRef = useRef(null);
  const incomingCallRef = useRef(null);
  const mediaFlagsRef = useRef({ micMuted: false, videoOff: false, screenSharing: false });
  const processedSignalIdsRef = useRef(new Set());
  const signalQueueRef = useRef(Promise.resolve());
  const signalEtagRef = useRef('');
  const sessionStartTsRef = useRef(Date.now());

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    incomingCallRef.current = incomingCall;
  }, [incomingCall]);

  const sendCallSignal = useCallback((eventType, targetUserId, targetSocketId, payload = {}) => {
    const signalId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const callId = payload.callId ?? activeCallIdRef.current ?? null;
    const socketPayload = {
      ...payload,
      callId,
      signalId,
      targetUserId: targetUserId || undefined,
      targetSocketId: targetSocketId || undefined,
    };

    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit(eventType, socketPayload);
    }

    if (targetUserId) {
      signalQueueRef.current = signalQueueRef.current
        .then(() =>
          apiClient.post('/calls/signal', {
            signalId,
            type: eventType,
            targetUserId,
            data: {
              ...payload,
              callId,
              fromSocketId: socketRef.current?.id || null,
            },
          })
        )
        .catch(() => {});
    }
  }, []);

  const emitMediaState = useCallback(
    (nextFlags) => {
      mediaFlagsRef.current = nextFlags;
      if (peerUserIdRef.current || peerSocketIdRef.current) {
        sendCallSignal('call:media-state', peerUserIdRef.current, peerSocketIdRef.current, {
          ...nextFlags,
        });
      }
    },
    [sendCallSignal]
  );

  const cleanupCall = useCallback(() => {
    stopCallRing();

    if (peerConnectionRef.current) {
      peerConnectionRef.current.onicecandidate = null;
      peerConnectionRef.current.oniceconnectionstatechange = null;
      peerConnectionRef.current.ontrack = null;
      peerConnectionRef.current.onconnectionstatechange = null;
      peerConnectionRef.current.close();
      peerConnectionRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }

    remoteStreamRef.current = null;
    peerSocketIdRef.current = null;
    peerUserIdRef.current = null;
    activeCallIdRef.current = null;
    pendingIceCandidatesRef.current = [];
    mediaFlagsRef.current = { micMuted: false, videoOff: false, screenSharing: false };

    setLocalStream(null);
    setRemoteStream(null);
    setMicMuted(false);
    setVideoOff(false);
    setScreenSharing(false);
    setRemoteMediaState({ micMuted: false, videoOff: false, screenSharing: false });
    setIceState('new');
    setCallError('');
    setActiveCall(null);
    setIncomingCall(null);
  }, []);

  const acquireLocalMedia = useCallback(async (callType = 'video') => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCallError('Camera/microphone access requires a secure browser context (localhost or HTTPS).');
      return { stream: null, hasVideo: false };
    }

    const wantVideo = callType === 'video';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: wantVideo,
      });
      localStreamRef.current = stream;
      setLocalStream(stream);
      const hasVideo = stream.getVideoTracks().length > 0;
      setVideoOff(!hasVideo);
      setMicMuted(false);
      mediaFlagsRef.current = { micMuted: false, videoOff: !hasVideo, screenSharing: false };
      return { stream, hasVideo };
    } catch (err) {
      // Fallback to audio-only when a webcam is missing or denied
      if (wantVideo) {
        try {
          const audioOnlyStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
          localStreamRef.current = audioOnlyStream;
          setLocalStream(audioOnlyStream);
          setVideoOff(true);
          setMicMuted(false);
          mediaFlagsRef.current = { micMuted: false, videoOff: true, screenSharing: false };
          setCallError('Camera unavailable; continuing with audio only.');
          return { stream: audioOnlyStream, hasVideo: false };
        } catch (audioErr) {
          setCallError(`Media permission denied or no audio device found (${audioErr.message}).`);
          return { stream: null, hasVideo: false };
        }
      }

      setCallError(`Microphone access denied or unavailable (${err.message}).`);
      return { stream: null, hasVideo: false };
    }
  }, []);

  const flushIceCandidates = useCallback(async (pc) => {
    const queue = pendingIceCandidatesRef.current;
    pendingIceCandidatesRef.current = [];
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch (err) {
        console.warn('[WebRTC] Failed adding queued ICE candidate:', err);
      }
    }
  }, []);

  const createPeerConnection = useCallback((targetSocketId, callType = 'video') => {
    if (peerConnectionRef.current) {
      return peerConnectionRef.current;
    }

    const pc = new RTCPeerConnection({
      iceServers: iceServersRef.current,
      iceCandidatePoolSize: 10,
    });
    const inboundStream = new MediaStream();
    remoteStreamRef.current = inboundStream;

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current);
      });
    }

    // Ensure SDP always includes receive-capable m-lines even if local mic/camera failed or is absent
    const transceivers = pc.getTransceivers();
    if (!transceivers.some((t) => t.sender?.track?.kind === 'audio')) {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }
    if (callType === 'video' && !transceivers.some((t) => t.sender?.track?.kind === 'video')) {
      pc.addTransceiver('video', { direction: 'recvonly' });
    }

    pc.onicecandidate = (event) => {
      const targetSocket = peerSocketIdRef.current || targetSocketId;
      const targetUser = peerUserIdRef.current;
      if (event.candidate && (targetUser || targetSocket)) {
        const candidateJson =
          typeof event.candidate.toJSON === 'function'
            ? event.candidate.toJSON()
            : event.candidate;
        sendCallSignal('webrtc:ice-candidate', targetUser, targetSocket, {
          candidate: candidateJson,
        });
      }
    };

    const publishRemoteTracks = () => {
      const stream = remoteStreamRef.current;
      if (stream) {
        setRemoteStream(new MediaStream(stream.getTracks()));
      }
    };

    pc.ontrack = (event) => {
      const stream = remoteStreamRef.current || new MediaStream();
      const incomingTracks =
        event.streams && event.streams[0] ? event.streams[0].getTracks() : [event.track];

      incomingTracks.forEach((t) => {
        if (!stream.getTracks().some((existing) => existing.id === t.id)) {
          t.enabled = true;
          t.onunmute = publishRemoteTracks;
          t.onended = publishRemoteTracks;
          stream.addTrack(t);
        }
      });

      remoteStreamRef.current = stream;
      publishRemoteTracks();
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
      setIceState(state);
      if (state === 'connected' || state === 'completed') {
        setCallError('');
        setActiveCall((prev) => (prev ? { ...prev, status: 'connected' } : null));
      } else if (state === 'failed') {
        setCallError(
          'Peer-to-peer connection failed across networks. Check firewall/TURN relay or reconnect.'
        );
      } else if (state === 'disconnected') {
        setActiveCall((prev) =>
          prev && prev.status === 'connected' ? { ...prev, status: 'reconnecting' } : prev
        );
        if (typeof pc.restartIce === 'function') {
          try {
            pc.restartIce();
          } catch {
            // Ignore restartIce errors during teardown
          }
        }
      }
    };

    pc.onconnectionstatechange = () => {
      const state = pc.connectionState;
      if (state === 'connected') {
        setCallError('');
        setActiveCall((prev) => (prev ? { ...prev, status: 'connected' } : null));
      } else if (state === 'failed') {
        setCallError(
          'Peer-to-peer connection failed across networks. Check firewall/TURN relay or reconnect.'
        );
      } else if (state === 'disconnected' || state === 'closed') {
        setActiveCall((prev) =>
          prev && prev.status === 'connected' ? { ...prev, status: 'reconnecting' } : prev
        );
      }
    };

    peerConnectionRef.current = pc;
    return pc;
  }, [sendCallSignal]);

  const sendOfferToPeer = useCallback(
    async (pc, targetSocketId, targetUserId) => {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      const targetUser = targetUserId || peerUserIdRef.current;
      if (targetUser || targetSocketId) {
        sendCallSignal('webrtc:offer', targetUser, targetSocketId, {
          offer: {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
          },
        });
      }
    },
    [sendCallSignal]
  );

  const handleIncomingCallSignal = useCallback(
    async (type, payload) => {
      if (!payload) return;
      if (payload.signalId) {
        if (processedSignalIdsRef.current.has(payload.signalId)) return;
        processedSignalIdsRef.current.add(payload.signalId);
        if (processedSignalIdsRef.current.size > 400) {
          const first = processedSignalIdsRef.current.values().next().value;
          processedSignalIdsRef.current.delete(first);
        }
      }

      if (type === 'call:incoming') {
        if (activeCallRef.current) {
          sendCallSignal('call:reject', payload.callerId, payload.callerSocketId, {
            callId: payload.callId || null,
          });
          return;
        }
        if (incomingCallRef.current?.callId && incomingCallRef.current.callId === payload.callId) {
          return;
        }
        startCallRing();
        setIncomingCall(payload);
        return;
      }

      // Ignore stale signals from previous calls when callId is present
      if (
        payload.callId &&
        activeCallIdRef.current &&
        payload.callId !== activeCallIdRef.current
      ) {
        return;
      }

      if (type === 'call:accepted') {
        stopCallRing();
        if (payload.responderSocketId) {
          peerSocketIdRef.current = payload.responderSocketId;
        }
        if (payload.responderId) {
          peerUserIdRef.current = payload.responderId;
        }
        setActiveCall((prev) =>
          prev
            ? {
                ...prev,
                status: 'connecting',
                peerSocketId: payload.responderSocketId || prev.peerSocketId,
              }
            : null
        );

        try {
          const pc = createPeerConnection(
            payload.responderSocketId,
            activeCallRef.current?.callType || 'video'
          );
          await sendOfferToPeer(
            pc,
            payload.responderSocketId,
            payload.responderId || peerUserIdRef.current
          );
          emitMediaState(mediaFlagsRef.current);
        } catch (err) {
          console.error('[WebRTC] Offer creation error:', err);
          setCallError('Failed to start WebRTC peer connection.');
        }
        return;
      }

      if (type === 'webrtc:offer' && payload.offer) {
        try {
          if (payload.fromSocketId) peerSocketIdRef.current = payload.fromSocketId;
          if (payload.fromUserId) peerUserIdRef.current = payload.fromUserId;
          const pc = createPeerConnection(
            payload.fromSocketId,
            activeCallRef.current?.callType || 'video'
          );
          await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
          await flushIceCandidates(pc);

          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendCallSignal('webrtc:answer', peerUserIdRef.current, peerSocketIdRef.current, {
            answer: {
              type: pc.localDescription.type,
              sdp: pc.localDescription.sdp,
            },
          });
          emitMediaState(mediaFlagsRef.current);
        } catch (err) {
          console.error('[WebRTC] Failed handling offer:', err);
          setCallError('Failed to negotiate incoming WebRTC stream.');
        }
        return;
      }

      if (type === 'webrtc:answer' && payload.answer) {
        try {
          const pc = peerConnectionRef.current;
          if (!pc) return;
          await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
          await flushIceCandidates(pc);
        } catch (err) {
          console.error('[WebRTC] Failed handling answer:', err);
        }
        return;
      }

      if (type === 'webrtc:ice-candidate' && payload.candidate) {
        try {
          const pc = peerConnectionRef.current;
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(payload.candidate));
          } else {
            pendingIceCandidatesRef.current.push(payload.candidate);
          }
        } catch (err) {
          console.warn('[WebRTC] Failed adding ICE candidate:', err);
        }
        return;
      }

      if (type === 'call:media-state') {
        setRemoteMediaState({
          micMuted: !!payload.micMuted,
          videoOff: !!payload.videoOff,
          screenSharing: !!payload.screenSharing,
        });
        return;
      }

      if (type === 'call:rejected' || type === 'call:ended') {
        if (
          payload.callId &&
          incomingCallRef.current?.callId &&
          payload.callId === incomingCallRef.current.callId
        ) {
          cleanupCall();
          return;
        }
        if (activeCallRef.current || !payload.callId) {
          cleanupCall();
        }
      }
    },
    [
      cleanupCall,
      createPeerConnection,
      emitMediaState,
      flushIceCandidates,
      sendCallSignal,
      sendOfferToPeer,
    ]
  );

  // Load dynamic ICE/TURN servers & initialize Socket connection with JWT token handshake
  useEffect(() => {
    if (!token || !user) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      return undefined;
    }

    apiClient
      .get('/webrtc/ice-servers')
      .then((res) => {
        if (res?.success && Array.isArray(res.iceServers) && res.iceServers.length > 0) {
          iceServersRef.current = res.iceServers;
        }
      })
      .catch(() => {
        // Keep DEFAULT_ICE_SERVERS fallback
      });

    const socketUrl = API_ORIGIN || window.location.origin;
    const socketInstance = io(socketUrl, {
      auth: { token },
      transports: import.meta.env.PROD ? ['websocket'] : ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });

    socketRef.current = socketInstance;

    socketInstance.on('connect', () => {
      console.log('[Socket] Connected to real-time gateway with ID:', socketInstance.id);
      setConnected(true);
    });

    socketInstance.on('disconnect', (reason) => {
      console.log('[Socket] Disconnected:', reason);
      setConnected(false);
    });

    socketInstance.on('connect_error', (err) => {
      console.warn('[Socket Connection Error]:', err.message);
    });

    // Presence tracking
    socketInstance.on('user:online', ({ userId }) => {
      setOnlineUserIds((prev) => new Set([...prev, userId]));
    });

    socketInstance.on('user:offline', ({ userId }) => {
      setOnlineUserIds((prev) => {
        const next = new Set(prev);
        next.delete(userId);
        return next;
      });
    });

    // Real-time typing indicators
    socketInstance.on('user:typing', ({ conversationId, userId, userName, isTyping }) => {
      setTypingMap((prev) => {
        const convTyping = { ...(prev[conversationId] || {}) };
        if (isTyping) {
          convTyping[userId] = userName;
        } else {
          delete convTyping[userId];
        }
        return {
          ...prev,
          [conversationId]: convTyping,
        };
      });
    });

    // WebRTC Calling Signaling (Socket.IO real-time path)
    socketInstance.on('call:incoming', (callData) => {
      handleIncomingCallSignal('call:incoming', callData);
    });

    socketInstance.on('call:accepted', (data) => {
      handleIncomingCallSignal('call:accepted', data);
    });

    socketInstance.on('webrtc:offer', (data) => {
      handleIncomingCallSignal('webrtc:offer', data);
    });

    socketInstance.on('webrtc:answer', (data) => {
      handleIncomingCallSignal('webrtc:answer', data);
    });

    socketInstance.on('webrtc:ice-candidate', (data) => {
      handleIncomingCallSignal('webrtc:ice-candidate', data);
    });

    socketInstance.on('call:media-state', (data) => {
      handleIncomingCallSignal('call:media-state', data);
    });

    socketInstance.on('call:rejected', (data) => {
      handleIncomingCallSignal('call:rejected', data || {});
    });

    socketInstance.on('call:ended', (data) => {
      handleIncomingCallSignal('call:ended', data || {});
    });

    setSocket(socketInstance);

    return () => {
      cleanupCall();
      socketInstance.disconnect();
      socketRef.current = null;
      setSocket(null);
      setConnected(false);
    };
  }, [token, user, cleanupCall, handleIncomingCallSignal]);

  // Cross-region HTTP/Blob signaling poll guarantees calls ring & connect across Vercel regions
  useEffect(() => {
    if (!token || !user) return undefined;

    let cancelled = false;
    let inFlight = false;
    const isInCall = Boolean(incomingCall || activeCall);
    const intervalMs = isInCall ? 450 : 2500;

    const pollSignals = async () => {
      if (cancelled || inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      try {
        const query = signalEtagRef.current
          ? `?etag=${encodeURIComponent(signalEtagRef.current)}`
          : '';
        const res = await apiClient.get(`/calls/signals${query}`);
        if (cancelled || !res?.success || res.unchanged) return;
        if (res.etag !== undefined) {
          signalEtagRef.current = res.etag || '';
        }

        const list = Array.isArray(res.signals) ? res.signals : [];
        for (const sig of list) {
          if ((sig.ts || 0) < sessionStartTsRef.current - 5000) continue;
          const basePayload = {
            ...(sig.data || {}),
            signalId: sig.signalId,
            fromUserId: sig.fromUserId,
            fromSocketId: sig.data?.fromSocketId || null,
          };

          if (sig.type === 'call:initiate') {
            await handleIncomingCallSignal('call:incoming', {
              ...basePayload,
              callerId: sig.fromUserId,
              callerName: sig.fromUserName,
              callerAvatar: sig.fromAvatar,
              callerSocketId: sig.data?.fromSocketId || null,
            });
          } else if (sig.type === 'call:accept') {
            await handleIncomingCallSignal('call:accepted', {
              ...basePayload,
              responderId: sig.fromUserId,
              responderName: sig.fromUserName,
              responderSocketId: sig.data?.fromSocketId || null,
            });
          } else if (sig.type === 'call:reject') {
            await handleIncomingCallSignal('call:rejected', basePayload);
          } else if (sig.type === 'call:end') {
            await handleIncomingCallSignal('call:ended', basePayload);
          } else {
            await handleIncomingCallSignal(sig.type, basePayload);
          }
        }
      } catch {
        // Ignore transient polling errors
      } finally {
        inFlight = false;
      }
    };

    pollSignals();
    const timer = setInterval(pollSignals, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [token, user, incomingCall, activeCall, handleIncomingCallSignal]);

  // Send typing event
  const sendTyping = useCallback(
    (conversationId, isTyping) => {
      if (socket && connected) {
        socket.emit('message:typing', { conversationId, isTyping });
      }
    },
    [socket, connected]
  );

  // Initiate 1-on-1 call and acquire local media stream
  const initiateCall = useCallback(
    async (targetUserId, targetUserName, conversationId, callType = 'video') => {
      if (!targetUserId) return;

      cleanupCall();
      const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      activeCallIdRef.current = callId;
      peerUserIdRef.current = targetUserId;

      await acquireLocalMedia(callType);

      setActiveCall({
        callId,
        targetUserId,
        targetUserName,
        conversationId,
        callType,
        isCaller: true,
        status: 'calling',
      });

      sendCallSignal('call:initiate', targetUserId, null, {
        callId,
        conversationId,
        callType,
      });
    },
    [cleanupCall, acquireLocalMedia, sendCallSignal]
  );

  // Accept incoming call, acquire media, prepare peer connection
  const acceptCall = useCallback(async () => {
    const incoming = incomingCallRef.current;
    if (!incoming) return;

    stopCallRing();
    const callId = incoming.callId || `call_${Date.now()}`;
    activeCallIdRef.current = callId;
    peerSocketIdRef.current = incoming.callerSocketId || null;
    peerUserIdRef.current = incoming.callerId;

    await acquireLocalMedia(incoming.callType || 'video');
    createPeerConnection(incoming.callerSocketId, incoming.callType || 'video');

    setActiveCall({
      callId,
      targetUserId: incoming.callerId,
      targetUserName: incoming.callerName,
      conversationId: incoming.conversationId,
      callType: incoming.callType || 'video',
      peerSocketId: incoming.callerSocketId || null,
      isCaller: false,
      status: 'connecting',
    });
    setIncomingCall(null);

    sendCallSignal('call:accept', incoming.callerId, incoming.callerSocketId, {
      callId,
      callerId: incoming.callerId,
      callerSocketId: incoming.callerSocketId,
    });
  }, [acquireLocalMedia, createPeerConnection, sendCallSignal]);

  const rejectCall = useCallback(() => {
    const incoming = incomingCallRef.current;
    if (!incoming) return;
    stopCallRing();
    sendCallSignal('call:reject', incoming.callerId, incoming.callerSocketId, {
      callId: incoming.callId || null,
      callerId: incoming.callerId,
      callerSocketId: incoming.callerSocketId,
    });
    setIncomingCall(null);
  }, [sendCallSignal]);

  const endCall = useCallback(() => {
    if (activeCallRef.current) {
      sendCallSignal(
        'call:end',
        activeCallRef.current.targetUserId,
        peerSocketIdRef.current,
        {
          callId: activeCallRef.current.callId || activeCallIdRef.current || null,
          conversationId: activeCallRef.current.conversationId,
        }
      );
    }
    cleanupCall();
  }, [cleanupCall, sendCallSignal]);

  const toggleMic = useCallback(() => {
    const nextMuted = !mediaFlagsRef.current.micMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((track) => {
        track.enabled = !nextMuted;
      });
    }
    setMicMuted(nextMuted);
    emitMediaState({ ...mediaFlagsRef.current, micMuted: nextMuted });
  }, [emitMediaState]);

  const toggleVideo = useCallback(async () => {
    const nextVideoOff = !mediaFlagsRef.current.videoOff;

    if (localStreamRef.current) {
      const videoTracks = localStreamRef.current.getVideoTracks();
      if (videoTracks.length > 0) {
        videoTracks.forEach((track) => {
          track.enabled = !nextVideoOff;
        });
        setVideoOff(nextVideoOff);
        emitMediaState({ ...mediaFlagsRef.current, videoOff: nextVideoOff });
        return;
      }
    }

    // Audio-only call upgrading to video mid-call
    if (!nextVideoOff && navigator.mediaDevices?.getUserMedia) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const videoTrack = camStream.getVideoTracks()[0];
        if (videoTrack) {
          if (!localStreamRef.current) {
            localStreamRef.current = new MediaStream([videoTrack]);
          } else {
            localStreamRef.current.addTrack(videoTrack);
          }
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));

          const pc = peerConnectionRef.current;
          if (pc) {
            const videoTransceiver = pc
              .getTransceivers()
              .find((t) => t.sender?.track?.kind === 'video' || t.receiver?.track?.kind === 'video');
            if (videoTransceiver) {
              videoTransceiver.direction = 'sendrecv';
              await videoTransceiver.sender.replaceTrack(videoTrack);
            } else {
              pc.addTrack(videoTrack, localStreamRef.current);
            }
            if (peerUserIdRef.current || peerSocketIdRef.current) {
              await sendOfferToPeer(pc, peerSocketIdRef.current, peerUserIdRef.current);
            }
          }
          setVideoOff(false);
          emitMediaState({ ...mediaFlagsRef.current, videoOff: false });
        }
      } catch (err) {
        setCallError(`Could not enable camera (${err.message}).`);
      }
    }
  }, [emitMediaState, sendOfferToPeer]);

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }

    const cameraTrack = localStreamRef.current?.getVideoTracks()[0] || null;
    const pc = peerConnectionRef.current;
    if (pc) {
      const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (videoSender) {
        await videoSender.replaceTrack(cameraTrack);
      }
    }

    if (localStreamRef.current) {
      setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
    }
    setScreenSharing(false);
    emitMediaState({
      ...mediaFlagsRef.current,
      screenSharing: false,
      videoOff: !cameraTrack || !cameraTrack.enabled,
    });
  }, [emitMediaState]);

  const toggleScreenShare = useCallback(async () => {
    if (mediaFlagsRef.current.screenSharing) {
      await stopScreenShare();
      return;
    }

    if (!navigator.mediaDevices?.getDisplayMedia) {
      setCallError('Screen sharing is not supported in this browser.');
      return;
    }

    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      screenTrack.onended = () => {
        stopScreenShare();
      };

      const pc = peerConnectionRef.current;
      if (pc) {
        const videoTransceiver = pc
          .getTransceivers()
          .find((t) => t.sender?.track?.kind === 'video' || t.receiver?.track?.kind === 'video');
        if (videoTransceiver) {
          videoTransceiver.direction = 'sendrecv';
          await videoTransceiver.sender.replaceTrack(screenTrack);
          if (peerUserIdRef.current || peerSocketIdRef.current) {
            await sendOfferToPeer(pc, peerSocketIdRef.current, peerUserIdRef.current);
          }
        } else {
          pc.addTrack(screenTrack, displayStream);
          if (peerUserIdRef.current || peerSocketIdRef.current) {
            await sendOfferToPeer(pc, peerSocketIdRef.current, peerUserIdRef.current);
          }
        }
      }

      // Show screen share in local preview alongside local audio
      const previewTracks = [
        ...(localStreamRef.current ? localStreamRef.current.getAudioTracks() : []),
        screenTrack,
      ];
      setLocalStream(new MediaStream(previewTracks));
      setScreenSharing(true);
      emitMediaState({ ...mediaFlagsRef.current, screenSharing: true, videoOff: false });
    } catch (err) {
      if (err.name !== 'AbortError') {
        setCallError(`Screen share cancelled or failed (${err.message}).`);
      }
    }
  }, [emitMediaState, sendOfferToPeer, stopScreenShare]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        connected,
        onlineUserIds,
        typingMap,
        sendTyping,
        incomingCall,
        activeCall,
        localStream,
        remoteStream,
        micMuted,
        videoOff,
        screenSharing,
        remoteMediaState,
        iceState,
        callError,
        initiateCall,
        acceptCall,
        rejectCall,
        endCall,
        toggleMic,
        toggleVideo,
        toggleScreenShare,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};
