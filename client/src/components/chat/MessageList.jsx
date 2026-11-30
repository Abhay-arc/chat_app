import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useChat } from '../../context/ChatContext.jsx';
import { MessageItem } from './MessageItem.jsx';
import { formatDateHeader } from '../../utils/formatters.js';
import { ArrowDown, MessageSquare, Loader2 } from 'lucide-react';

export const MessageList = ({ onReply }) => {
  const {
    messages,
    loadingMessages,
    loadingOlder,
    hasMoreMessages,
    loadOlderMessages,
    activeConversation,
  } = useChat();

  const containerRef = useRef(null);
  const bottomRef = useRef(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [isInitialLoad, setIsInitialLoad] = useState(true);

  // Group messages by calendar date using useMemo
  const messageGroups = useMemo(() => {
    const groups = [];
    let currentDate = null;
    let currentList = [];

    messages.forEach((msg) => {
      const dateHeader = formatDateHeader(msg.createdAt);
      if (dateHeader !== currentDate) {
        if (currentList.length > 0) {
          groups.push({ date: currentDate, messages: currentList });
        }
        currentDate = dateHeader;
        currentList = [msg];
      } else {
        currentList.push(msg);
      }
    });

    if (currentList.length > 0) {
      groups.push({ date: currentDate, messages: currentList });
    }

    return groups;
  }, [messages]);

  // Handle scroll events: detect if near bottom or scrolled up
  const handleScroll = () => {
    if (!containerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = containerRef.current;
    const isNearBottom = scrollHeight - scrollTop - clientHeight < 150;
    setShowScrollBottom(!isNearBottom);
  };

  // Auto-scroll to bottom on conversation change or initial load
  useEffect(() => {
    if (bottomRef.current && !loadingMessages) {
      bottomRef.current.scrollIntoView({ behavior: 'auto' });
      setIsInitialLoad(false);
    }
  }, [activeConversation?._id, loadingMessages]);

  // Smooth scroll to bottom when new message arrives if near bottom
  useEffect(() => {
    if (bottomRef.current && !showScrollBottom) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, showScrollBottom]);

  const scrollToBottom = () => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
      setShowScrollBottom(false);
    }
  };

  if (loadingMessages) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-slate-500">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mb-2" />
        <span className="text-xs">Loading message history...</span>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto px-1 py-4 space-y-6 relative"
    >
      {/* Reverse-chronological cursor pagination trigger */}
      {hasMoreMessages && (
        <div className="flex justify-center pt-2 pb-1">
          <button
            onClick={loadOlderMessages}
            disabled={loadingOlder}
            className="px-3 py-1 rounded-full bg-slate-800/90 hover:bg-slate-700 text-[11px] font-medium text-slate-300 hover:text-white border border-slate-700 transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
          >
            {loadingOlder ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin text-indigo-400" />
                <span>Loading earlier messages...</span>
              </>
            ) : (
              <span>Load older messages (Cursor Pagination)</span>
            )}
          </button>
        </div>
      )}

      {/* Welcome header when at the start of conversation */}
      {!hasMoreMessages && (
        <div className="px-6 py-6 text-left border-b border-slate-800/60 mb-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 text-indigo-400 flex items-center justify-center font-bold text-xl mb-3 border border-indigo-500/30">
            <MessageSquare className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-white">
            {activeConversation?.type === 'group'
              ? `Welcome to #${activeConversation.name}!`
              : `This is the start of your direct messaging history.`}
          </h3>
          <p className="text-xs text-slate-400 mt-1 max-w-lg">
            {activeConversation?.description ||
              'This is the very beginning of the channel history. Send messages, share attachments, or start a live call.'}
          </p>
        </div>
      )}

      {/* Grouped Messages by Date */}
      {messageGroups.map((group) => (
        <div key={group.date} className="space-y-1">
          {/* Date Separator Pill */}
          <div className="relative flex items-center justify-center my-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-slate-800/80" />
            </div>
            <span className="relative px-3 py-0.5 rounded-full bg-[#121622] text-[11px] font-semibold text-slate-400 border border-slate-800 shadow-sm">
              {group.date}
            </span>
          </div>

          {/* Messages in this date */}
          {group.messages.map((msg, idx) => (
            <MessageItem
              key={msg._id || msg.tempId}
              message={msg}
              onReply={onReply}
              isLastMessage={idx === group.messages.length - 1}
            />
          ))}
        </div>
      ))}

      <div ref={bottomRef} className="h-2" />

      {/* Floating Jump to Latest Button */}
      {showScrollBottom && (
        <button
          onClick={scrollToBottom}
          className="fixed bottom-24 right-8 z-30 px-3 py-1.5 rounded-full bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xl shadow-indigo-600/40 flex items-center gap-1.5 transition-all animate-bounce cursor-pointer"
        >
          <ArrowDown className="w-3.5 h-3.5" /> Jump to latest
        </button>
      )}
    </div>
  );
};
