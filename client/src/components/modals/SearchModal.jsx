import React, { useState, useEffect } from 'react';
import { useChat } from '../../context/ChatContext.jsx';
import { apiClient } from '../../api/client.js';
import { formatTime, formatDateHeader } from '../../utils/formatters.js';
import { Search, X, MessageSquare, ArrowRight } from 'lucide-react';
import { UserAvatar } from '../common/UserAvatar.jsx';

export const SearchModal = ({ isOpen, onClose }) => {
  const { setActiveConversationId } = useChat();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setQuery('');
      setResults([]);
      return;
    }

    const timer = setTimeout(() => {
      if (query.trim()) {
        setLoading(true);
        apiClient
          .get(`/search/messages?q=${encodeURIComponent(query.trim())}`)
          .then((res) => {
            if (res.success) setResults(res.messages || []);
          })
          .catch(() => {})
          .finally(() => setLoading(false));
      } else {
        setResults([]);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [query, isOpen]);

  if (!isOpen) return null;

  const handleSelectMessage = (msg) => {
    setActiveConversationId(msg.conversationId);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4 bg-slate-950/75 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-2xl glass-panel rounded-2xl shadow-2xl border border-slate-800 text-slate-100 overflow-hidden flex flex-col max-h-[75vh]">
        {/* Search header */}
        <div className="p-4 border-b border-slate-800 flex items-center gap-3">
          <Search className="w-5 h-5 text-indigo-400" />
          <input
            type="text"
            autoFocus
            placeholder="Search across all channels and direct messages..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent border-none text-white text-sm focus:outline-none placeholder-slate-500"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="text-xs text-slate-400 hover:text-white px-2 py-1 rounded bg-slate-800"
            >
              Clear
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
              <span className="w-4 h-4 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
              Searching message history...
            </div>
          ) : results.length > 0 ? (
            results.map((msg) => (
              <div
                key={msg._id}
                onClick={() => handleSelectMessage(msg)}
                className="p-3 rounded-xl bg-slate-900/60 hover:bg-indigo-600/15 border border-slate-800 hover:border-indigo-500/40 cursor-pointer transition-all group"
              >
                <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                  <span className="font-semibold text-indigo-300 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" />
                    {msg.conversationName}
                  </span>
                  <span>{formatTime(msg.createdAt)}</span>
                </div>
                <div className="flex items-start gap-2.5">
                  <UserAvatar
                    src={msg.sender?.avatarUrl}
                    name={msg.sender?.name}
                    className="w-6 h-6 rounded-full text-[10px] mt-0.5"
                  />
                  <div className="flex-1">
                    <span className="text-xs font-semibold text-slate-200 mr-2">
                      {msg.sender?.name}
                    </span>
                    <p className="text-xs text-slate-300 line-clamp-2 mt-0.5">{msg.body}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 transition-colors mt-1" />
                </div>
              </div>
            ))
          ) : query ? (
            <div className="py-12 text-center text-xs text-slate-500">
              No messages found matching &quot;{query}&quot;
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500">
              Type to search conversations, announcements, code snippets, and files.
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-900/80 border-t border-slate-800 text-[11px] text-slate-500 flex justify-between items-center">
          <span>Tip: Press ESC to close</span>
          <span>{results.length} matches found</span>
        </div>
      </div>
    </div>
  );
};
