import React, { useState, useMemo } from 'react';
import { useChat } from '../../context/ChatContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSocket } from '../../context/SocketContext.jsx';
import {
  Hash,
  Plus,
  Search,
  Settings,
  LogOut,
  ChevronDown,
  Volume2,
  Zap,
  Users,
} from 'lucide-react';

export const Sidebar = ({ onOpenCreateChannel, onOpenNewDM, onOpenSearch, onOpenProfile }) => {
  const { conversations, activeConversationId, setActiveConversationId } = useChat();
  const { user, logout } = useAuth();
  const { onlineUserIds } = useSocket();

  // Separate channels (group) and direct messages (dm) using useMemo
  const { channels, directMessages } = useMemo(() => {
    const ch = [];
    const dm = [];
    (conversations || []).forEach((c) => {
      if (c.type === 'group') ch.push(c);
      else dm.push(c);
    });
    return { channels: ch, directMessages: dm };
  }, [conversations]);

  // Helper to get DM other user
  const getDMRecipient = (conv) => {
    if (!conv.members) return { name: 'Direct Message', avatarUrl: '', status: 'offline' };
    const other = conv.members.find((m) => m._id !== user?._id);
    return other || { name: 'Direct Message', avatarUrl: '', status: 'offline' };
  };

  return (
    <aside className="w-64 sm:w-72 bg-[#0e111a] border-r border-slate-800/80 flex flex-col h-full select-none shrink-0 z-20">
      {/* Workspace Header */}
      <div className="p-3.5 border-b border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center text-white shadow-md shadow-indigo-600/30 font-bold">
            <Zap className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-bold text-white flex items-center gap-1">
              Pulse Workspace
            </div>
            <div className="text-[10px] text-emerald-400 flex items-center gap-1 font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live WebSocket Synced
            </div>
          </div>
        </div>

        <button
          onClick={onOpenProfile}
          title="Workspace Settings"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <Settings className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Search Button */}
      <div className="p-3">
        <button
          onClick={onOpenSearch}
          className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-850 border border-slate-800 text-slate-400 hover:text-slate-200 text-xs transition-all shadow-sm cursor-pointer group"
        >
          <span className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-400 transition-colors" />
            <span>Search messages...</span>
          </span>
          <kbd className="px-1.5 py-0.5 text-[10px] bg-slate-800 rounded border border-slate-700 text-slate-400">
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* Navigation Lists */}
      <div className="flex-1 overflow-y-auto px-2 space-y-5 py-1">
        {/* CHANNELS SECTION */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Channels ({channels.length})
            </span>
            <button
              onClick={onOpenCreateChannel}
              title="Create Channel"
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {channels.map((ch) => {
              const isActive = ch._id === activeConversationId;
              const hasUnread = ch.unreadCount > 0;

              return (
                <button
                  key={ch._id}
                  onClick={() => setActiveConversationId(ch._id)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Hash className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                    <span className="truncate">{ch.name}</span>
                  </div>

                  {hasUnread && !isActive && (
                    <span className="px-1.5 py-0.2 rounded-full bg-indigo-500 text-white text-[10px] font-bold shrink-0 shadow-sm animate-pulse">
                      {ch.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* DIRECT MESSAGES SECTION */}
        <div>
          <div className="flex items-center justify-between px-2 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Direct Messages ({directMessages.length})
            </span>
            <button
              onClick={onOpenNewDM}
              title="New Direct Message"
              className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-0.5">
            {directMessages.map((dm) => {
              const isActive = dm._id === activeConversationId;
              const recipient = getDMRecipient(dm);
              const isOnline = onlineUserIds.has(recipient._id) || recipient.status === 'online';
              const hasUnread = dm.unreadCount > 0;

              return (
                <button
                  key={dm._id}
                  onClick={() => setActiveConversationId(dm._id)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/20'
                      : 'text-slate-300 hover:bg-slate-800/60 hover:text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <div className="relative shrink-0">
                      <img
                        src={recipient.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${recipient.name}`}
                        alt={recipient.name}
                        className="w-5 h-5 rounded-full object-cover"
                      />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-[#0e111a] ${
                          isOnline ? 'bg-emerald-500' : 'bg-slate-500'
                        }`}
                      />
                    </div>
                    <span className="truncate">{recipient.name}</span>
                  </div>

                  {hasUnread && !isActive && (
                    <span className="px-1.5 py-0.2 rounded-full bg-indigo-500 text-white text-[10px] font-bold shrink-0 shadow-sm animate-pulse">
                      {dm.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* User Profile Footer */}
      <div className="p-3 border-t border-slate-800/80 bg-[#0b0d14] flex items-center justify-between">
        <button
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 text-left flex-1 min-w-0 mr-2 hover:opacity-80 transition-opacity cursor-pointer"
        >
          <div className="relative shrink-0">
            <img
              src={user?.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.name}`}
              alt={user?.name}
              className="w-8 h-8 rounded-full object-cover ring-2 ring-indigo-500/40"
            />
            <span
              className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-slate-950 ${
                user?.status === 'online'
                  ? 'bg-emerald-500'
                  : user?.status === 'away'
                  ? 'bg-amber-500'
                  : 'bg-slate-500'
              }`}
            />
          </div>
          <div className="truncate">
            <div className="text-xs font-semibold text-slate-100 truncate">{user?.name}</div>
            <div className="text-[10px] text-slate-400 truncate">
              {user?.statusMessage || user?.email}
            </div>
          </div>
        </button>

        <button
          onClick={logout}
          title="Sign Out"
          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
