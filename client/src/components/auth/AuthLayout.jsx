import React, { useState } from 'react';
import {
  Zap,
  MessageSquare,
  ShieldCheck,
  Video,
  Users,
  CheckCheck,
  Send,
  Hash,
  Sparkles,
  PhoneCall,
} from 'lucide-react';

const INITIAL_SANDBOX_MESSAGES = {
  engineering: [
    {
      id: 'm1',
      author: 'Alice Johnson',
      avatar:
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80',
      time: '11:42 AM',
      text: 'Just shipped Mongoose persistence & WebRTC media streams! 🚀',
      own: false,
      reactions: [
        { emoji: '🚀', count: 3, reacted: false },
        { emoji: '🔥', count: 2, reacted: true },
      ],
    },
    {
      id: 'm2',
      author: 'Bob Smith',
      avatar:
        'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80',
      time: '11:43 AM',
      text: 'Try clicking a reaction or typing a message below — everything updates live.',
      own: true,
      reactions: [{ emoji: '👍', count: 1, reacted: false }],
    },
  ],
  design: [
    {
      id: 'd1',
      author: 'Diana Prince',
      avatar:
        'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=100&auto=format&fit=crop&q=80',
      time: '10:15 AM',
      text: 'Updated Team Space glassmorphism cards & interactive Google OAuth flow ✨',
      own: false,
      reactions: [{ emoji: '🎉', count: 4, reacted: true }],
    },
  ],
};

const FEATURES = [
  {
    id: 'auth',
    icon: ShieldCheck,
    color: 'text-emerald-400',
    label: 'Google OAuth & JWT',
    detail: 'Sign in with Google OAuth 2.0 or email/password with verified JWT handshakes.',
  },
  {
    id: 'webrtc',
    icon: Video,
    color: 'text-violet-400',
    label: 'WebRTC 1-on-1 Calling',
    detail: 'Peer-to-peer HD audio, video, and live screen sharing right from any DM.',
  },
  {
    id: 'threads',
    icon: MessageSquare,
    color: 'text-indigo-400',
    label: 'Reactions & Pinned Posts',
    detail: 'Instant emoji reactions, quoted replies, pinned messages, and Ctrl+K search.',
  },
  {
    id: 'presence',
    icon: Users,
    color: 'text-amber-400',
    label: 'Presence & Typing Dots',
    detail: 'Real-time online badges, typing indicators, and read receipts across tabs.',
  },
];

export const AuthLayout = ({ children, isLogin, onToggleMode }) => {
  const [activeTab, setActiveTab] = useState('engineering');
  const [sandboxMessages, setSandboxMessages] = useState(INITIAL_SANDBOX_MESSAGES);
  const [draft, setDraft] = useState('');
  const [selectedFeature, setSelectedFeature] = useState(FEATURES[0]);

  const handleToggleReaction = (channel, msgId, emoji) => {
    setSandboxMessages((prev) => ({
      ...prev,
      [channel]: prev[channel].map((m) => {
        if (m.id !== msgId) return m;
        return {
          ...m,
          reactions: m.reactions.map((r) =>
            r.emoji === emoji
              ? { ...r, reacted: !r.reacted, count: r.reacted ? r.count - 1 : r.count + 1 }
              : r
          ),
        };
      }),
    }));
  };

  const handleSendSandbox = (e) => {
    e.preventDefault();
    if (!draft.trim() || activeTab === 'call') return;

    const newMsg = {
      id: 'you_' + Date.now(),
      author: 'You (Preview)',
      avatar:
        'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=100&auto=format&fit=crop&q=80',
      time: 'Just now',
      text: draft.trim(),
      own: true,
      reactions: [{ emoji: '✨', count: 1, reacted: true }],
    };

    const channel = activeTab;
    setSandboxMessages((prev) => ({
      ...prev,
      [channel]: [...prev[channel].slice(-2), newMsg],
    }));
    setDraft('');
  };

  return (
    <div className="min-h-screen w-screen flex bg-[#090b11] text-slate-100 overflow-y-auto">
      {/* Left Column: Interactive Brand Showcase */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-10 xl:p-12 bg-gradient-to-br from-[#0e121e] via-[#090b11] to-[#131127] border-r border-slate-800/80 relative overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-violet-600/15 rounded-full blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-white block">Team Space</span>
              <span className="text-[11px] font-medium text-indigo-400">Team Collaboration Platform</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleMode}
            className="text-xs px-3 py-1.5 rounded-full bg-slate-900/90 border border-slate-700/80 text-slate-300 hover:text-white hover:border-indigo-500/60 transition-all cursor-pointer"
          >
            {isLogin ? 'New here? Sign Up →' : 'Have an account? Log In →'}
          </button>
        </div>

        {/* Middle: Interactive Preview Card */}
        <div className="relative z-10 my-6 space-y-5 max-w-lg">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-semibold mb-3">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Interactive Workspace Preview • Try Clicking Below
            </div>
            <h1 className="text-3xl xl:text-4xl font-extrabold text-white tracking-tight leading-tight">
              Connect your team with real-time conversations.
            </h1>
          </div>

          {/* Interactive Chat & Call Sandbox */}
          <div className="glass-panel rounded-2xl p-4 border border-slate-700/60 shadow-2xl space-y-3">
            {/* Switchable Tabs */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5 gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('engineering')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                    activeTab === 'engineering'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                  }`}
                >
                  <Hash className="w-3 h-3" /> engineering
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('design')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                    activeTab === 'design'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                  }`}
                >
                  <Hash className="w-3 h-3" /> design
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('call')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer ${
                    activeTab === 'call'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                  }`}
                >
                  <PhoneCall className="w-3 h-3" /> HD Call
                </button>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Live
              </div>
            </div>

            {activeTab === 'call' ? (
              <div className="py-5 text-center space-y-2.5 bg-slate-950/60 rounded-xl border border-slate-800/80">
                <div className="w-14 h-14 mx-auto rounded-full bg-gradient-to-tr from-emerald-500 to-indigo-600 flex items-center justify-center text-white font-bold shadow-lg pulse-ring">
                  <Video className="w-6 h-6" />
                </div>
                <p className="text-xs font-semibold text-white">
                  1-on-1 WebRTC Audio, Video &amp; Screen Share
                </p>
                <p className="text-[11px] text-slate-400 max-w-xs mx-auto">
                  Sign in with Google or a demo account to start live peer-to-peer calls in any DM.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                  {sandboxMessages[activeTab].map((msg) => (
                    <div key={msg.id} className="flex items-start gap-2.5">
                      <img
                        src={msg.avatar}
                        alt={msg.author}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                      <div
                        className={`flex-1 p-2.5 rounded-xl border text-xs ${
                          msg.own
                            ? 'bg-indigo-950/40 border-indigo-500/30'
                            : 'bg-slate-900/80 border-slate-800'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className={`font-semibold ${
                              msg.own ? 'text-indigo-200' : 'text-slate-200'
                            }`}
                          >
                            {msg.author}
                          </span>
                          <span className="text-[10px] text-slate-400 flex items-center gap-1">
                            {msg.time}
                            {msg.own && <CheckCheck className="w-3.5 h-3.5 text-sky-400" />}
                          </span>
                        </div>
                        <p className={msg.own ? 'text-indigo-100' : 'text-slate-300'}>{msg.text}</p>
                        <div className="flex items-center gap-1.5 mt-2">
                          {msg.reactions.map((r) => (
                            <button
                              key={r.emoji}
                              type="button"
                              onClick={() => handleToggleReaction(activeTab, msg.id, r.emoji)}
                              className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition-all cursor-pointer active:scale-95 ${
                                r.reacted
                                  ? 'bg-indigo-600/30 border-indigo-400/60 text-indigo-200'
                                  : 'bg-slate-800/80 border-slate-700 text-slate-300 hover:border-slate-500'
                              }`}
                            >
                              {r.emoji} {r.count}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendSandbox} className="flex items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Try sending a test message to #${activeTab}...`}
                    className="flex-1 px-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700/80 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-colors cursor-pointer"
                    title="Send preview message"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </>
            )}
          </div>

          {/* Interactive Feature Highlights Grid */}
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                const active = selectedFeature.id === feat.id;
                return (
                  <button
                    key={feat.id}
                    type="button"
                    onClick={() => setSelectedFeature(feat)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-slate-800/90 border-indigo-500/60 text-white shadow-sm'
                        : 'bg-slate-900/40 border-slate-800/80 text-slate-300 hover:bg-slate-800/50'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${feat.color}`} />
                    <span className="truncate font-medium">{feat.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="px-3 py-2 rounded-xl bg-indigo-950/25 border border-indigo-500/20 text-[11px] text-indigo-200 flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              <span>{selectedFeature.detail}</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 text-xs text-slate-500 flex items-center justify-between border-t border-slate-800/80 pt-4">
          <span>Team Space Collaboration Platform</span>
          <span>Google OAuth • Mongoose • WebRTC</span>
        </div>
      </div>

      {/* Right Column: Login / Signup Container */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-10 relative">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Top Brand */}
          <div className="lg:hidden flex items-center justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md shadow-indigo-600/30">
                <Zap className="w-5 h-5" />
              </div>
              <div>
                <span className="text-lg font-bold text-white block">Team Space</span>
                <span className="text-xs text-indigo-400">Team Collaboration Platform</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMode}
              className="text-xs text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer"
            >
              {isLogin ? 'Sign Up' : 'Log In'}
            </button>
          </div>

          {children}
        </div>
      </div>
    </div>
  );
};
