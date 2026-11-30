import React from 'react';
import { Zap, MessageSquare, ShieldCheck, Video, Users, CheckCheck } from 'lucide-react';

export const AuthLayout = ({ children, isLogin, onToggleMode }) => {
  return (
    <div className="min-h-screen w-screen flex bg-[#090b11] text-slate-100 overflow-y-auto">
      {/* Left Column: Visual Showcase & Brand Intro (Hidden on small mobile screens, shown on lg+) */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 bg-gradient-to-br from-[#0e121e] via-[#090b11] to-[#131127] border-r border-slate-800/80 relative overflow-hidden select-none">
        {/* Glow ambient background effects */}
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-violet-600/15 rounded-full blur-3xl pointer-events-none" />

        {/* Brand Header */}
        <div className="relative z-10">
          <div className="inline-flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-lg shadow-indigo-600/30">
              <Zap className="w-6 h-6" />
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-white block">Team Space</span>
              <span className="text-[11px] font-medium text-indigo-400">Team Collaboration Platform</span>
            </div>
          </div>
        </div>

        {/* Middle: Rich Showcase Card */}
        <div className="relative z-10 my-8 space-y-6 max-w-lg">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-semibold mb-4">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Real-Time WebSockets • Redis Scalable • JWT Handshake
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
              Connect your team with real-time conversations.
            </h1>
            <p className="text-sm text-slate-400 mt-3 leading-relaxed">
              Experience zero-latency messaging, channels, direct messages, presence indicators,
              read receipts, file sharing, and WebRTC calling built for modern engineering teams.
            </p>
          </div>

          {/* Interactive Chat Mockup Card */}
          <div className="glass-panel rounded-2xl p-4 border border-slate-700/60 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-300">#engineering</span>
                <span className="text-[10px] text-slate-500">4 members active</span>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Live Socket Connected
              </div>
            </div>

            {/* Simulated message 1 */}
            <div className="flex items-start gap-2.5">
              <img
                src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80"
                alt="Alice"
                className="w-7 h-7 rounded-full object-cover"
              />
              <div className="flex-1 bg-slate-900/80 p-2.5 rounded-xl border border-slate-800 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-slate-200">Alice Johnson</span>
                  <span className="text-[10px] text-slate-500">11:42 AM</span>
                </div>
                <p className="text-slate-300">
                  Just verified the reverse-chronological pagination & WebSocket scaling adapter! 🚀
                </p>
              </div>
            </div>

            {/* Simulated message 2 */}
            <div className="flex items-start gap-2.5">
              <img
                src="https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80"
                alt="Bob"
                className="w-7 h-7 rounded-full object-cover"
              />
              <div className="flex-1 bg-indigo-950/40 p-2.5 rounded-xl border border-indigo-500/30 text-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-indigo-200">Bob Smith</span>
                  <span className="text-[10px] text-slate-400 flex items-center gap-1">
                    11:43 AM <CheckCheck className="w-3.5 h-3.5 text-sky-400" />
                  </span>
                </div>
                <p className="text-indigo-100">
                  Delivery is instant. Check out the WebRTC audio & video call modal as well!
                </p>
              </div>
            </div>
          </div>

          {/* Feature Highlights Grid */}
          <div className="grid grid-cols-2 gap-3 text-xs text-slate-300 pt-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>JWT Handshake Auth</span>
            </div>
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-violet-400 shrink-0" />
              <span>WebRTC 1-on-1 Calling</span>
            </div>
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-indigo-400 shrink-0" />
              <span>Reactions & Pinned Posts</span>
            </div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Presence & Typing Dots</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 text-xs text-slate-500 flex items-center justify-between border-t border-slate-800/80 pt-4">
          <span>Team Space Collaboration Platform</span>
          <span>Deployment: Persistent WebSockets</span>
        </div>
      </div>

      {/* Right Column: Form Container */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12 relative">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Top Brand (Shown only on small screens) */}
          <div className="lg:hidden flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shadow-md shadow-indigo-600/30">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <span className="text-lg font-bold text-white block">Team Space</span>
              <span className="text-xs text-indigo-400">Team Collaboration Platform</span>
            </div>
          </div>

          {/* Render Child (LoginPage or SignupPage) */}
          {children}
        </div>
      </div>
    </div>
  );
};
