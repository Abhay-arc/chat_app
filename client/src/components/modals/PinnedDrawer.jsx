import React from 'react';
import { useChat } from '../../context/ChatContext.jsx';
import { formatTime, formatDateHeader } from '../../utils/formatters.js';
import { Pin, X, Trash2 } from 'lucide-react';
import { UserAvatar } from '../common/UserAvatar.jsx';

export const PinnedDrawer = ({ isOpen, onClose }) => {
  const { pinnedMessages, togglePin, activeConversation } = useChat();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full sm:w-96 glass-panel border-l border-slate-800 p-5 shadow-2xl flex flex-col bg-slate-950/95 animate-in slide-in-from-right duration-200">
      <div className="flex items-center justify-between pb-4 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
            <Pin className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Pinned Messages</h3>
            <p className="text-[11px] text-slate-400">
              {activeConversation?.type === 'group' ? `#${activeConversation.name}` : 'Conversation'}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-4 space-y-3">
        {pinnedMessages && pinnedMessages.length > 0 ? (
          pinnedMessages.map((msg) => (
            <div
              key={msg._id}
              className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 transition-all text-xs group"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <UserAvatar
                    src={msg.sender?.avatarUrl}
                    name={msg.sender?.name}
                    className="w-5 h-5 rounded-full text-[9px]"
                  />
                  <span className="font-semibold text-slate-200">{msg.sender?.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] text-slate-500">{formatTime(msg.createdAt)}</span>
                  <button
                    onClick={() => togglePin(msg._id)}
                    title="Unpin message"
                    className="text-slate-500 hover:text-rose-400 p-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Pin className="w-3.5 h-3.5 rotate-45" />
                  </button>
                </div>
              </div>
              <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">{msg.body}</p>
            </div>
          ))
        ) : (
          <div className="py-16 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <Pin className="w-6 h-6 text-slate-600" />
            No pinned messages in this channel yet
          </div>
        )}
      </div>
    </div>
  );
};
