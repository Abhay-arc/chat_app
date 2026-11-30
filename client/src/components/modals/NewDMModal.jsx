import React, { useState, useEffect } from 'react';
import { useChat } from '../../context/ChatContext.jsx';
import { useSocket } from '../../context/SocketContext.jsx';
import { apiClient } from '../../api/client.js';
import { UserAvatar } from '../common/UserAvatar.jsx';
import { MessageSquarePlus, X, Search } from 'lucide-react';

export const NewDMModal = ({ isOpen, onClose }) => {
  const { createNewConversation } = useChat();
  const { onlineUserIds } = useSocket();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      apiClient
        .get('/auth/users')
        .then((res) => {
          if (res.success) setUsers(res.users);
        })
        .catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const filteredUsers = users.filter((u) =>
    u.name.toLowerCase().includes(search.toLowerCase()) ||
    u.email.toLowerCase().includes(search.toLowerCase())
  );

  const startDM = async (targetUser) => {
    try {
      setLoading(true);
      await createNewConversation({
        type: 'dm',
        memberIds: [targetUser._id],
      });
      onClose();
    } catch (err) {
      console.error('Failed to start DM:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md glass-panel rounded-2xl p-6 shadow-2xl border border-slate-800 text-slate-100 relative">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3 mb-5">
          <div className="w-10 h-10 rounded-xl bg-violet-600/20 text-violet-400 flex items-center justify-center border border-violet-500/30">
            <MessageSquarePlus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Direct Message</h2>
            <p className="text-xs text-slate-400">Start a private 1-on-1 conversation with a colleague</p>
          </div>
        </div>

        {/* Search input */}
        <div className="relative mb-4">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
          <input
            type="text"
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-500"
          />
        </div>

        {/* User list */}
        <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
          {filteredUsers.length > 0 ? (
            filteredUsers.map((u) => {
              const isOnline = onlineUserIds.has(u._id) || u.status === 'online';
              return (
                <div
                  key={u._id}
                  onClick={() => !loading && startDM(u)}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 hover:bg-indigo-600/15 border border-slate-800/80 hover:border-indigo-500/40 cursor-pointer transition-all group"
                >
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <UserAvatar src={u.avatarUrl} name={u.name} className="w-9 h-9 rounded-full text-xs" />
                      <span
                        className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-slate-950 ${
                          isOnline ? 'bg-emerald-500' : 'bg-slate-500'
                        }`}
                      />
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-200 group-hover:text-white flex items-center gap-1.5">
                        {u.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate max-w-[200px]">
                        {u.statusMessage || u.email}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                    Chat
                  </span>
                </div>
              );
            })
          ) : (
            <div className="py-8 text-center text-xs text-slate-500">No users found</div>
          )}
        </div>
      </div>
    </div>
  );
};
