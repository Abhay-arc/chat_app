import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useChat } from '../../context/ChatContext.jsx';
import { useSocket } from '../../context/SocketContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { apiClient } from '../../api/client.js';
import confetti from 'canvas-confetti';
import {
  Send,
  Paperclip,
  Smile,
  X,
  CornerUpLeft,
  Image as ImageIcon,
  FileText,
  Loader2,
} from 'lucide-react';

const POPULAR_EMOJIS = ['👍', '❤️', '🔥', '🎉', '🚀', '😂', '🙌', '👀', '💯', '✨', '💡', '✅'];

export const MessageInput = () => {
  const { sendMessage, replyingTo, setReplyingTo, activeConversationId, activeConversation } =
    useChat();
  const { sendTyping, typingMap } = useSocket();
  const { user } = useAuth();

  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Typing indicator calculation
  const convTyping = typingMap[activeConversationId] || {};
  const activeTypers = Object.entries(convTyping)
    .filter(([userId]) => userId !== user?._id)
    .map(([, name]) => name);

  // Trigger typing event with debounce
  const handleTextChange = (e) => {
    const val = e.target.value;
    setText(val);

    // Send typing status
    sendTyping(activeConversationId, true);
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      sendTyping(activeConversationId, false);
    }, 2500);

    // Auto-expand textarea
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`;
    }
  };

  // Upload handler for files
  const handleFiles = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    try {
      setUploading(true);
      const res = await apiClient.uploadFiles(fileList);
      if (res.success && res.files) {
        setAttachments((prev) => [...prev, ...res.files]);
      }
    } catch (err) {
      console.error('File upload error:', err);
    } finally {
      setUploading(false);
    }
  };

  // Drag and drop events
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files) {
      handleFiles(e.dataTransfer.files);
    }
  };

  // Send message
  const handleSend = () => {
    if (!text.trim() && attachments.length === 0) return;

    // Check celebratory confetti
    if (text.includes('🎉') || text.includes('congrats') || text.includes('celebrate') || text.includes('deployed')) {
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.8 } });
    }

    sendMessage(text, attachments, replyingTo);
    setText('');
    setAttachments([]);
    setReplyingTo(null);
    setShowEmojiPicker(false);
    sendTyping(activeConversationId, false);

    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const addEmoji = (emoji) => {
    setText((prev) => prev + emoji);
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const removeAttachment = (index) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`p-3 bg-[#0d1017] border-t border-slate-800/80 transition-colors relative ${
        isDragging ? 'bg-indigo-950/30 border-indigo-500' : ''
      }`}
    >
      {/* Drag Overlay Hint */}
      {isDragging && (
        <div className="absolute inset-0 bg-indigo-950/80 backdrop-blur-sm z-30 flex items-center justify-center border-2 border-dashed border-indigo-400 rounded-xl m-2 pointer-events-none">
          <span className="text-sm font-semibold text-indigo-300 flex items-center gap-2">
            <Paperclip className="w-4 h-4" /> Drop files to upload instantly
          </span>
        </div>
      )}

      {/* Typing Indicators Banner */}
      <div className="h-4 mb-1 px-1 flex items-center text-[11px] text-indigo-400 font-medium">
        {activeTypers.length > 0 && (
          <div className="flex items-center gap-1.5 animate-in fade-in duration-200">
            <span className="flex gap-0.5">
              <span className="w-1 h-1 rounded-full bg-indigo-400 typing-dot-1" />
              <span className="w-1 h-1 rounded-full bg-indigo-400 typing-dot-2" />
              <span className="w-1 h-1 rounded-full bg-indigo-400 typing-dot-3" />
            </span>
            <span>
              {activeTypers.length === 1
                ? `${activeTypers[0]} is typing...`
                : `${activeTypers.join(', ')} are typing...`}
            </span>
          </div>
        )}
      </div>

      {/* Quoted Replying Preview */}
      {replyingTo && (
        <div className="mb-2 p-2 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between text-xs text-slate-300 animate-in fade-in duration-150">
          <div className="flex items-center gap-2 truncate">
            <CornerUpLeft className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="text-indigo-300 font-semibold shrink-0">
              Replying to {replyingTo.sender?.name || 'User'}:
            </span>
            <span className="text-slate-400 truncate">{replyingTo.body}</span>
          </div>
          <button
            onClick={() => setReplyingTo(null)}
            className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Uploaded Attachment Chips */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-2">
          {attachments.map((file, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-800/90 border border-slate-700 text-xs text-slate-200"
            >
              {file.isImage ? (
                <ImageIcon className="w-3.5 h-3.5 text-indigo-400" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-indigo-400" />
              )}
              <span className="truncate max-w-[140px] font-medium">{file.name}</span>
              <button
                onClick={() => removeAttachment(idx)}
                className="text-slate-400 hover:text-rose-400 p-0.5 rounded cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Input Box */}
      <div className="relative rounded-2xl bg-slate-900/90 border border-slate-700/80 focus-within:border-indigo-500/80 focus-within:ring-1 focus-within:ring-indigo-500/40 transition-all shadow-inner">
        <textarea
          ref={textareaRef}
          rows={1}
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          placeholder={`Message ${
            activeConversation?.type === 'group'
              ? `#${activeConversation.name}`
              : activeConversation?.name || 'conversation'
          }... (Shift+Enter for newline)`}
          className="w-full bg-transparent px-4 py-3 text-xs text-white focus:outline-none placeholder-slate-500 resize-none max-h-36"
        />

        {/* Input Bottom Action Bar */}
        <div className="px-3 pb-2 pt-1 flex items-center justify-between border-t border-slate-800/50">
          <div className="flex items-center gap-1">
            {/* Attachment Button */}
            <input
              type="file"
              ref={fileInputRef}
              multiple
              onChange={(e) => handleFiles(e.target.files)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              title="Attach files or images"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
              ) : (
                <Paperclip className="w-4 h-4" />
              )}
            </button>

            {/* Emoji Picker Button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                title="Add emoji"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <Smile className="w-4 h-4" />
              </button>

              {showEmojiPicker && (
                <div className="absolute left-0 bottom-10 glass-dropdown p-2.5 rounded-2xl shadow-2xl z-40 border border-slate-700/80 w-64">
                  <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2 px-1">
                    Quick Emojis
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {POPULAR_EMOJIS.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => addEmoji(emoji)}
                        className="p-1.5 text-base hover:bg-slate-800 rounded-lg transition-transform hover:scale-125 cursor-pointer flex items-center justify-center"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Send Button */}
          <button
            type="button"
            onClick={handleSend}
            disabled={!text.trim() && attachments.length === 0}
            className={`p-2 rounded-xl transition-all flex items-center justify-center cursor-pointer ${
              text.trim() || attachments.length > 0
                ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-600 bg-slate-800/50 cursor-not-allowed'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
