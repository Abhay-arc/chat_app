import React, { useState, useEffect, useRef } from 'react';
import { useSocket } from '../../context/SocketContext.jsx';
import { UserAvatar } from '../common/UserAvatar.jsx';
import {
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Monitor,
  Volume2,
  AlertCircle,
} from 'lucide-react';

export const CallModal = () => {
  const {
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
    acceptCall,
    rejectCall,
    endCall,
    toggleMic,
    toggleVideo,
    toggleScreenShare,
  } = useSocket();

  const [durationSeconds, setDurationSeconds] = useState(0);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);

  const isCallConnected = activeCall?.status === 'connected';
  const hasRemoteVideoTrack =
    !!remoteStream && remoteStream.getVideoTracks().some((t) => t.readyState === 'live');
  const hasRemoteAudioTrack =
    !!remoteStream && remoteStream.getAudioTracks().some((t) => t.readyState === 'live');
  const hasRemoteVideo = hasRemoteVideoTrack && !remoteMediaState.videoOff;

  // Call timer when WebRTC peer connection is connected
  useEffect(() => {
    if (!isCallConnected) return undefined;
    const interval = setInterval(() => {
      setDurationSeconds((s) => s + 1);
    }, 1000);
    return () => {
      clearInterval(interval);
      setDurationSeconds(0);
    };
  }, [isCallConnected]);

  // Attach local MediaStream to self-preview <video>
  useEffect(() => {
    const videoEl = localVideoRef.current;
    if (!videoEl) return;
    videoEl.srcObject = localStream || null;
    if (localStream) {
      videoEl.play().catch(() => {});
    }
  }, [localStream, activeCall, videoOff, screenSharing]);

  // Attach remote MediaStream to remote <video> and dedicated audio-only <audio>
  useEffect(() => {
    const videoEl = remoteVideoRef.current;
    if (videoEl) {
      if (videoEl.srcObject !== (remoteStream || null)) {
        videoEl.srcObject = remoteStream || null;
      }
      if (remoteStream && hasRemoteVideo) {
        videoEl.play().catch(() => {});
      }
    }

    const audioEl = remoteAudioRef.current;
    if (audioEl) {
      const audioTracks = remoteStream ? remoteStream.getAudioTracks() : [];
      if (audioTracks.length > 0) {
        audioEl.srcObject = new MediaStream(audioTracks);
        audioEl.muted = false;
        audioEl.volume = 1;
        const playPromise = audioEl.play();
        if (playPromise && typeof playPromise.then === 'function') {
          playPromise
            .then(() => setAudioBlocked(false))
            .catch(() => setAudioBlocked(true));
        }
      } else {
        audioEl.srcObject = null;
        setAudioBlocked(false);
      }
    }
  }, [remoteStream, activeCall, hasRemoteVideo]);

  const handleEnableAudio = () => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    audioEl.muted = false;
    audioEl.volume = 1;
    audioEl
      .play()
      .then(() => setAudioBlocked(false))
      .catch(() => setAudioBlocked(true));
  };

  const formatTimer = (totalSec) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // 1. Incoming Call Prompt
  if (incomingCall && !activeCall) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
        <div className="w-full max-w-sm glass-panel rounded-2xl p-6 shadow-2xl border border-slate-800 text-slate-100 text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-indigo-500 to-emerald-500 animate-pulse" />

          <div className="relative mx-auto w-20 h-20 mb-4">
            <UserAvatar
              src={incomingCall.callerAvatar}
              name={incomingCall.callerName}
              className="w-20 h-20 rounded-full text-2xl ring-4 ring-indigo-500/50 shadow-xl"
            />
            <span className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-emerald-500 ring-4 ring-slate-950 flex items-center justify-center">
              <Phone className="w-2.5 h-2.5 text-white" />
            </span>
          </div>

          <h3 className="text-lg font-bold text-white mb-0.5">{incomingCall.callerName}</h3>
          <p className="text-xs text-indigo-400 font-medium mb-6">
            Incoming {incomingCall.callType === 'video' ? 'Video' : 'Audio'} Call...
          </p>

          <div className="flex items-center justify-center gap-6">
            <button
              onClick={rejectCall}
              className="flex flex-col items-center gap-1 group cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-rose-500/20 text-rose-400 group-hover:bg-rose-600 group-hover:text-white flex items-center justify-center transition-all border border-rose-500/40">
                <PhoneOff className="w-5 h-5" />
              </div>
              <span className="text-[11px] text-slate-400 group-hover:text-rose-300">Decline</span>
            </button>

            <button
              onClick={acceptCall}
              className="flex flex-col items-center gap-1 group cursor-pointer"
            >
              <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 group-hover:bg-emerald-600 group-hover:text-white flex items-center justify-center transition-all border border-emerald-500/40 pulse-ring">
                <Phone className="w-5 h-5" />
              </div>
              <span className="text-[11px] text-slate-400 group-hover:text-emerald-300">Accept</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Active Call Window
  if (activeCall) {
    const isCalling = activeCall.status === 'calling';
    const isConnecting = activeCall.status === 'connecting' || activeCall.status === 'reconnecting';
    const hasLocalVideo =
      !!localStream &&
      localStream.getVideoTracks().some((t) => t.readyState === 'live') &&
      (!videoOff || screenSharing);

    const statusLabel = isCalling
      ? 'Calling...'
      : isConnecting
      ? 'Connecting WebRTC...'
      : formatTimer(durationSeconds);

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
        <div className="w-full max-w-3xl glass-panel rounded-3xl shadow-2xl border border-slate-800 text-slate-100 overflow-hidden flex flex-col h-[540px]">
          {/* Non-hidden audio element avoids browser display:none autoplay suppression */}
          <audio ref={remoteAudioRef} autoPlay playsInline className="sr-only" />

          {/* Header */}
          <div className="px-6 py-3.5 bg-slate-900/80 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  isCallConnected ? 'bg-emerald-500' : 'bg-amber-400'
                } animate-pulse`}
              />
              <span className="text-sm font-semibold text-white">
                Call with {activeCall.targetUserName}
              </span>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 font-mono">
                {statusLabel}
              </span>
              {remoteMediaState.micMuted && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 flex items-center gap-1">
                  <MicOff className="w-3 h-3" /> Muted
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              {audioBlocked && (
                <button
                  type="button"
                  onClick={handleEnableAudio}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] cursor-pointer"
                >
                  Tap to Enable Audio
                </button>
              )}
              <Volume2 className={`w-4 h-4 ${hasRemoteAudioTrack ? 'text-emerald-400' : 'text-slate-500'}`} />
              <span>ICE: {iceState}</span>
            </div>
          </div>

          {callError && (
            <div className="px-4 py-2 bg-amber-500/15 border-b border-amber-500/30 text-amber-200 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
              <span>{callError}</span>
            </div>
          )}

          {/* Video Stream Stage */}
          <div className="flex-1 bg-slate-950 relative flex items-center justify-center overflow-hidden">
            {/* Keep remote <video> rendered (never display:none) so frames decode immediately */}
            <video
              ref={remoteVideoRef}
              autoPlay
              playsInline
              muted
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                hasRemoteVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            />

            {/* Remote Avatar Placeholder when remote camera is off or connecting */}
            {!hasRemoteVideo && (
              <div className="w-full h-full relative flex items-center justify-center bg-gradient-to-b from-slate-900 to-slate-950 z-10">
                <div className="text-center z-10">
                  <div className="relative mx-auto w-24 h-24 mb-4">
                    <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-2xl shadow-2xl">
                      {activeCall.targetUserName
                        ? activeCall.targetUserName.slice(0, 2).toUpperCase()
                        : 'U'}
                    </div>
                    {(isCalling || isConnecting) && (
                      <div className="absolute inset-0 rounded-full border-2 border-indigo-400 animate-ping opacity-30" />
                    )}
                  </div>
                  <h4 className="text-base font-bold text-white">{activeCall.targetUserName}</h4>
                  <p className="text-xs text-indigo-400 mt-1">
                    {isCalling
                      ? 'Ringing remote peer...'
                      : isConnecting
                      ? 'Establishing peer-to-peer WebRTC stream...'
                      : 'Audio connected (remote camera off)'}
                  </p>
                </div>
              </div>
            )}

            {/* Self Preview Thumbnail */}
            <div className="absolute bottom-4 right-4 z-20 w-44 h-28 rounded-2xl bg-slate-900/95 border border-slate-700/80 shadow-2xl flex items-center justify-center overflow-hidden">
              {hasLocalVideo ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${screenSharing ? '' : '-scale-x-100'}`}
                />
              ) : (
                <span className="text-[11px] text-slate-400 font-medium px-2 text-center">
                  You ({micMuted ? 'Mic Muted' : 'Camera Off'})
                </span>
              )}
              {screenSharing && (
                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-indigo-600/90 text-[10px] font-semibold text-white">
                  Screen
                </span>
              )}
            </div>
          </div>

          {/* Control Bar */}
          <div className="px-6 py-4 bg-slate-900/95 border-t border-slate-800 flex items-center justify-center gap-4">
            <button
              onClick={toggleMic}
              title={micMuted ? 'Unmute Mic' : 'Mute Mic'}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                micMuted
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/50'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {micMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
            </button>

            <button
              onClick={toggleVideo}
              title={videoOff ? 'Turn Video On' : 'Turn Video Off'}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                videoOff
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/50'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {videoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
            </button>

            <button
              onClick={toggleScreenShare}
              title={screenSharing ? 'Stop Screen Share' : 'Share Screen'}
              className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                screenSharing
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Monitor className="w-5 h-5" />
            </button>

            <button
              onClick={endCall}
              title="End Call"
              className="w-12 h-12 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-all shadow-lg shadow-rose-600/30 cursor-pointer ml-2"
            >
              <PhoneOff className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
