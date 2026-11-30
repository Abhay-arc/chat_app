import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useChat } from '../../context/ChatContext.jsx';
import { resolveAssetUrl } from '../../api/client.js';
import { UserAvatar } from '../common/UserAvatar.jsx';
import { formatTime } from '../../utils/formatters.js';
import {
  Smile,
  Reply,
  Pin,
  Edit2,
  Trash2,
  Check,
  CheckCheck,
  Clock,
  Download,
  FileText,
  CornerUpLeft,
  Copy,
} from 'lucide-react';

const COMMON_EMOJIS = ['👍', '❤️', '😂', '🔥', '🎉', '🚀'];

export const MessageItem = ({ message, onReply, isLastMessage }) => {
  const { user } = useAuth();
  const { editMessage, deleteMessage, toggleReaction, togglePin } = useChat();

  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(message.body);
  const [showEmojiMenu, setShowEmojiMenu] = useState(false);
  const [copied, setCopied] = useState(false);

  const isOwn = message.senderId === user?._id;
  const isDeleted = !!message.deletedAt;
  const isPinned = !!message.isPinned;

  // Check read receipts
  // If at least one other user has read the message, display double blue check
  const isReadByOthers =
    message.readBy &&
    message.readBy.some((r) => r.userId !== message.senderId);

  const handleSaveEdit = (e) => {
    e.preventDefault();
    if (editText.trim() && editText !== message.body) {
      editMessage(message._id, editText.trim());
    }
    setIsEditing(false);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(message.body);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Render message body with basic markdown (code blocks, bold, links)
  const renderMessageBody = (text) => {
    if (!text) return null;

    // Check for code blocks
    if (text.startsWith('```') && text.endsWith('```')) {
      const code = text.slice(3, -3);
      return (
        <pre className="p-3 my-1 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-indigo-300 overflow-x-auto">
          <code>{code}</code>
        </pre>
      );
    }

    return (
      <p className="text-xs text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
        {text}
      </p>
    );
  };

  return (
    <div
      className={`relative group px-4 py-2 hover:bg-slate-900/40 transition-colors flex gap-3 ${
        isPinned ? 'bg-amber-500/5 border-l-2 border-amber-500/60' : ''
      }`}
    >
      {/* Pinned pill tag */}
      {isPinned && (
        <div className="absolute top-1 right-4 flex items-center gap-1 text-[10px] text-amber-400 font-medium">
          <Pin className="w-3 h-3 rotate-45" /> Pinned
        </div>
      )}

      {/* Sender Avatar */}
      <div className="shrink-0 mt-0.5">
        <UserAvatar
          src={message.sender?.avatarUrl}
          name={message.sender?.name || 'User'}
          className="w-8 h-8 rounded-full text-xs ring-1 ring-slate-800"
        />
      </div>

      {/* Message Body Content */}
      <div className="flex-1 min-w-0">
        {/* Header: Sender Name & Time */}
        <div className="flex items-center gap-2 mb-0.5">
          <span className="text-xs font-semibold text-white">
            {message.sender?.name || 'User'}
          </span>
          <span className="text-[10px] text-slate-500">{formatTime(message.createdAt)}</span>

          {message.editedAt && !isDeleted && (
            <span className="text-[10px] text-slate-500 italic">(edited)</span>
          )}

          {/* Delivery receipt status icons (for user's own messages) */}
          {isOwn && (
            <span className="inline-flex items-center ml-1">
              {message.status === 'sending' ? (
                <Clock className="w-3 h-3 text-slate-500 animate-spin" title="Sending..." />
              ) : isReadByOthers ? (
                <CheckCheck className="w-3.5 h-3.5 text-sky-400" title="Read by teammate" />
              ) : (
                <Check className="w-3.5 h-3.5 text-slate-400" title="Sent to server" />
              )}
            </span>
          )}
        </div>

        {/* Quoted Reply Preview */}
        {message.replyTo && (
          <div className="mb-1.5 flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-900/90 border-l-2 border-indigo-500 text-[11px] text-slate-400 max-w-lg">
            <CornerUpLeft className="w-3 h-3 text-indigo-400 shrink-0" />
            <span className="font-semibold text-slate-300 shrink-0">
              {message.replyTo.senderName}:
            </span>
            <span className="truncate">{message.replyTo.body}</span>
          </div>
        )}

        {/* Main Text Content or Edit Input */}
        {isEditing ? (
          <form onSubmit={handleSaveEdit} className="mt-1">
            <input
              type="text"
              autoFocus
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg bg-slate-900 border border-indigo-500 text-xs text-white focus:outline-none"
            />
            <div className="flex gap-2 mt-1.5 text-[10px]">
              <button
                type="submit"
                className="px-2 py-0.5 rounded bg-indigo-600 text-white font-medium cursor-pointer"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        ) : isDeleted ? (
          <p className="text-xs text-slate-500 italic">{message.body}</p>
        ) : (
          renderMessageBody(message.body)
        )}

        {/* Attachments Section */}
        {message.attachments && message.attachments.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {message.attachments.map((file, idx) => {
              const fileUrl = resolveAssetUrl(file.url);
              if (file.isImage) {
                return (
                  <div key={idx} className="relative group/img rounded-xl overflow-hidden border border-slate-800 max-w-sm">
                    <img
                      src={fileUrl}
                      alt={file.name}
                      className="max-h-60 rounded-xl object-contain bg-slate-950 cursor-pointer hover:opacity-95 transition-opacity"
                      onClick={() => window.open(fileUrl, '_blank')}
                    />
                  </div>
                );
              }

              return (
                <a
                  key={idx}
                  href={fileUrl}
                  download={file.name}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-indigo-500/50 transition-all text-xs text-slate-200"
                >
                  <FileText className="w-4 h-4 text-indigo-400" />
                  <div>
                    <div className="font-medium truncate max-w-[160px]">{file.name}</div>
                    <div className="text-[10px] text-slate-500">{file.type}</div>
                  </div>
                  <Download className="w-3.5 h-3.5 text-slate-400 hover:text-white ml-2" />
                </a>
              );
            })}
          </div>
        )}

        {/* Reactions List */}
        {message.reactions && message.reactions.length > 0 && (
          <div className="flex flex-wrap gap-1 mt-1.5">
            {message.reactions.map((react, i) => {
              const hasReacted = react.userIds?.includes(user?._id);
              return (
                <button
                  key={i}
                  onClick={() => toggleReaction(message._id, react.emoji)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition-all cursor-pointer ${
                    hasReacted
                      ? 'bg-indigo-600/20 border-indigo-500/60 text-indigo-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <span>{react.emoji}</span>
                  <span className="font-semibold text-[10px]">{react.userIds?.length || 1}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Hover Action Toolbar */}
      {!isDeleted && (
        <div className="absolute right-4 -top-3 hidden group-hover:flex items-center gap-0.5 bg-slate-900/95 border border-slate-700/80 rounded-xl px-1 py-0.5 shadow-xl backdrop-blur-md z-10">
          {/* Quick Reaction Bar */}
          <div className="flex items-center border-r border-slate-800 pr-1 mr-1">
            {COMMON_EMOJIS.slice(0, 3).map((emoji) => (
              <button
                key={emoji}
                onClick={() => toggleReaction(message._id, emoji)}
                className="p-1 hover:bg-slate-800 rounded text-xs transition-transform hover:scale-125 cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Full reaction toggle */}
          <div className="relative">
            <button
              onClick={() => setShowEmojiMenu(!showEmojiMenu)}
              title="Add Reaction"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Smile className="w-3.5 h-3.5" />
            </button>

            {showEmojiMenu && (
              <div className="absolute right-0 top-7 glass-dropdown p-2 rounded-xl flex gap-1 z-30 shadow-2xl">
                {COMMON_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => {
                      toggleReaction(message._id, emoji);
                      setShowEmojiMenu(false);
                    }}
                    className="p-1.5 hover:bg-slate-800 rounded text-sm hover:scale-125 transition-transform cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Reply in thread */}
          <button
            onClick={() => onReply(message)}
            title="Reply"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Reply className="w-3.5 h-3.5" />
          </button>

          {/* Pin/Unpin */}
          <button
            onClick={() => togglePin(message._id)}
            title={isPinned ? 'Unpin message' : 'Pin message'}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isPinned ? 'text-amber-400 hover:bg-slate-800' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
          </button>

          {/* Copy Text */}
          <button
            onClick={handleCopy}
            title={copied ? 'Copied!' : 'Copy text'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          {/* Edit / Delete (for message owner) */}
          {isOwn && (
            <>
              <button
                onClick={() => setIsEditing(true)}
                title="Edit message"
                className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-400 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => deleteMessage(message._id)}
                title="Delete message"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
