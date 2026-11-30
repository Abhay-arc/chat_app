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
  const pendingIceCandidatesRef = useRef([]);
  const activeCallRef = useRef(null);
  const incomingCallRef = useRef(null);
  const mediaFlagsRef = useRef({ micMuted: false, videoOff: false, screenSharing: false });

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  useEffect(() => {
    incomingCallRef.current = incomingCall;
  }, [incomingCall]);

  const emitMediaState = useCallback((nextFlags) => {
    mediaFlagsRef.current = nextFlags;
    if (socketRef.current && peerSocketIdRef.current) {
      socketRef.current.emit('call:media-state', {
        targetSocketId: peerSocketIdRef.current,
        ...nextFlags,
      });
    }
  }, []);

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
      const targetId = peerSocketIdRef.current || targetSocketId;
      if (event.candidate && targetId && socketRef.current) {
        socketRef.current.emit('webrtc:ice-candidate', {
          targetSocketId: targetId,
          candidate: event.candidate,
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
  }, []);

  const sendOfferToPeer = useCallback(async (pc, targetSocketId) => {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    if (socketRef.current && targetSocketId) {
      socketRef.current.emit('webrtc:offer', {
        targetSocketId,
        offer: pc.localDescription,
      });
    }
  }, []);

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

    // WebRTC Calling Signaling
    socketInstance.on('call:incoming', (callData) => {
      console.log('[Socket] Incoming call:', callData);
      if (activeCallRef.current) {
        // Busy on another call
        socketInstance.emit('call:reject', { callerSocketId: callData.callerSocketId });
        return;
      }
      startCallRing();
      setIncomingCall(callData);
    });

    socketInstance.on('call:accepted', async (data) => {
      console.log('[Socket] Call accepted by remote peer:', data);
      stopCallRing();
      peerSocketIdRef.current = data.responderSocketId;
      setActiveCall((prev) =>
        prev ? { ...prev, status: 'connecting', peerSocketId: data.responderSocketId } : null
      );

      try {
        const pc = createPeerConnection(
          data.responderSocketId,
          activeCallRef.current?.callType || 'video'
        );
        await sendOfferToPeer(pc, data.responderSocketId);
        emitMediaState(mediaFlagsRef.current);
      } catch (err) {
        console.error('[WebRTC] Offer creation error:', err);
        setCallError('Failed to start WebRTC peer connection.');
      }
    });

    socketInstance.on('webrtc:offer', async ({ offer, fromSocketId }) => {
      try {
        peerSocketIdRef.current = fromSocketId;
        const pc = createPeerConnection(
          fromSocketId,
          activeCallRef.current?.callType || 'video'
        );
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await flushIceCandidates(pc);

        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socketInstance.emit('webrtc:answer', {
          targetSocketId: fromSocketId,
          answer: pc.localDescription,
        });
        emitMediaState(mediaFlagsRef.current);
      } catch (err) {
        console.error('[WebRTC] Failed handling offer:', err);
        setCallError('Failed to negotiate incoming WebRTC stream.');
      }
    });

    socketInstance.on('webrtc:answer', async ({ answer }) => {
      try {
        const pc = peerConnectionRef.current;
        if (!pc) return;
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        await flushIceCandidates(pc);
      } catch (err) {
        console.error('[WebRTC] Failed handling answer:', err);
      }
    });

    socketInstance.on('webrtc:ice-candidate', async ({ candidate }) => {
      try {
        const pc = peerConnectionRef.current;
        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } else {
          pendingIceCandidatesRef.current.push(candidate);
        }
      } catch (err) {
        console.warn('[WebRTC] Failed adding ICE candidate:', err);
      }
    });

    socketInstance.on('call:media-state', ({ micMuted: m, videoOff: v, screenSharing: s }) => {
      setRemoteMediaState({ micMuted: !!m, videoOff: !!v, screenSharing: !!s });
    });

    socketInstance.on('call:rejected', () => {
      console.log('[Socket] Call rejected');
      cleanupCall();
    });

    socketInstance.on('call:ended', () => {
      console.log('[Socket] Call ended');
      cleanupCall();
    });

    setSocket(socketInstance);

    return () => {
      cleanupCall();
      socketInstance.disconnect();
      socketRef.current = null;
      setSocket(null);
      setConnected(false);
    };
  }, [
    token,
    user,
    cleanupCall,
    createPeerConnection,
    emitMediaState,
    flushIceCandidates,
    sendOfferToPeer,
  ]);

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
      if (!socket || !connected) return;

      cleanupCall();
      await acquireLocalMedia(callType);

      setActiveCall({
        targetUserId,
        targetUserName,
        conversationId,
        callType,
        isCaller: true,
        status: 'calling',
      });

      socket.emit('call:initiate', {
        targetUserId,
        conversationId,
        callType,
      });
    },
    [socket, connected, cleanupCall, acquireLocalMedia]
  );

  // Accept incoming call, acquire media, prepare peer connection
  const acceptCall = useCallback(async () => {
    const incoming = incomingCallRef.current;
    if (!socket || !incoming) return;

    stopCallRing();
    peerSocketIdRef.current = incoming.callerSocketId;

    await acquireLocalMedia(incoming.callType || 'video');
    createPeerConnection(incoming.callerSocketId, incoming.callType || 'video');

    setActiveCall({
      targetUserId: incoming.callerId,
      targetUserName: incoming.callerName,
      conversationId: incoming.conversationId,
      callType: incoming.callType || 'video',
      peerSocketId: incoming.callerSocketId,
      isCaller: false,
      status: 'connecting',
    });
    setIncomingCall(null);

    socket.emit('call:accept', {
      callerSocketId: incoming.callerSocketId,
    });
  }, [socket, acquireLocalMedia, createPeerConnection]);

  const rejectCall = useCallback(() => {
    const incoming = incomingCallRef.current;
    if (!socket || !incoming) return;
    stopCallRing();
    socket.emit('call:reject', {
      callerSocketId: incoming.callerSocketId,
    });
    setIncomingCall(null);
  }, [socket]);

  const endCall = useCallback(() => {
    if (socket && activeCallRef.current) {
      socket.emit('call:end', {
        targetSocketId: peerSocketIdRef.current,
        targetUserId: activeCallRef.current.targetUserId,
        conversationId: activeCallRef.current.conversationId,
      });
    }
    cleanupCall();
  }, [socket, cleanupCall]);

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
            if (peerSocketIdRef.current) {
              await sendOfferToPeer(pc, peerSocketIdRef.current);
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
          if (peerSocketIdRef.current) {
            await sendOfferToPeer(pc, peerSocketIdRef.current);
          }
        } else {
          pc.addTrack(screenTrack, displayStream);
          if (peerSocketIdRef.current) {
            await sendOfferToPeer(pc, peerSocketIdRef.current);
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
