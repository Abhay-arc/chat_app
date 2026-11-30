import React from 'react';
import { useChat } from '../../context/ChatContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSocket } from '../../context/SocketContext.jsx';
import {
  Hash,
  Phone,
  Video,
  Pin,
  Search,
  Users,
  Info,
  MoreVertical,
} from 'lucide-react';

export const ChatHeader = ({ onTogglePinned, onOpenSearch, pinnedCount }) => {
  const { activeConversation } = useChat();
  const { user } = useAuth();
  const { onlineUserIds, initiateCall } = useSocket();

  if (!activeConversation) {
    return (
      <div className="h-14 border-b border-slate-800 bg-[#121520] flex items-center px-4 text-xs text-slate-500">
        Select a conversation to start messaging
      </div>
    );
  }

  const isGroup = activeConversation.type === 'group';
  const members = activeConversation.members || [];

  // For DMs, find the other member
  const recipient = isGroup
    ? null
    : members.find((m) => m._id !== user?._id) || {
        name: 'Team Member',
        status: 'offline',
        statusMessage: '',
      };

  const isOnline = recipient
    ? onlineUserIds.has(recipient._id) || recipient.status === 'online'
    : false;

  const handleStartCall = (callType = 'video') => {
    if (recipient) {
      initiateCall(recipient._id, recipient.name, activeConversation._id, callType);
    } else {
      // Group call simulation or announcement
      alert(`Audio/Video calling is supported 1-on-1 for Direct Messages! Switch to a DM to call a teammate.`);
    }
  };

  return (
    <header className="h-14 border-b border-slate-800/80 bg-[#10131d]/90 backdrop-blur-md px-4 flex items-center justify-between shrink-0 z-10">
      {/* Title & Info */}
      <div className="flex items-center gap-3 min-w-0">
        {isGroup ? (
          <div className="w-8 h-8 rounded-lg bg-indigo-600/20 text-indigo-400 flex items-center justify-center font-bold">
            <Hash className="w-4 h-4" />
          </div>
        ) : (
          <div className="relative">
            <img
              src={recipient?.avatarUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${recipient?.name}`}
              alt={recipient?.name}
              className="w-8 h-8 rounded-full object-cover"
            />
            <span
              className={`absolute bottom-0 right-0 w-2 h-2 rounded-full ring-2 ring-[#10131d] ${
                isOnline ? 'bg-emerald-500' : 'bg-slate-500'
              }`}
            />
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-white truncate">
              {isGroup ? activeConversation.name : recipient?.name}
            </h2>
            {!isGroup && (
              <span className={`text-[10px] font-medium ${isOnline ? 'text-emerald-400' : 'text-slate-500'}`}>
                {isOnline ? 'Active now' : 'Offline'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-400 truncate">
            {isGroup
              ? activeConversation.description || `${members.length} members`
              : recipient?.statusMessage || recipient?.email}
          </p>
        </div>
      </div>

      {/* Action Toolbar */}
      <div className="flex items-center gap-1 sm:gap-2">
        {/* Call Buttons */}
        <button
          onClick={() => handleStartCall('audio')}
          title="Start Audio Call"
          className="p-2 rounded-lg text-slate-400 hover:text-emerald-400 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Phone className="w-4 h-4" />
        </button>

        <button
          onClick={() => handleStartCall('video')}
          title="Start Video Call"
          className="p-2 rounded-lg text-slate-400 hover:text-indigo-400 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Video className="w-4 h-4" />
        </button>

        {/* Pinned Messages Button with badge */}
        <button
          onClick={onTogglePinned}
          title="Pinned Messages"
          className="relative p-2 rounded-lg text-slate-400 hover:text-amber-400 hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Pin className="w-4 h-4" />
          {pinnedCount > 0 && (
            <span className="absolute 1 top-1 right-1 w-3.5 h-3.5 rounded-full bg-amber-500 text-slate-950 font-bold text-[9px] flex items-center justify-center">
              {pinnedCount}
            </span>
          )}
        </button>

        {/* Search in conversation */}
        <button
          onClick={onOpenSearch}
          title="Search in messages"
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
