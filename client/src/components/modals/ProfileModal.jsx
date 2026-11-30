import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useSocket } from '../../context/SocketContext.jsx';
import { User, X, Camera, Smile, Check, Database, HardDrive, Cloud, ExternalLink, Loader2 } from 'lucide-react';
import { apiClient } from '../../api/client.js';
import { UserAvatar } from '../common/UserAvatar.jsx';

export const ProfileModal = ({ isOpen, onClose }) => {
  const { user, updateProfile } = useAuth();
  const { socket } = useSocket();

  const [name, setName] = useState(user?.name || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [status, setStatus] = useState(user?.status || 'online');
  const [statusMessage, setStatusMessage] = useState(user?.statusMessage || '');
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [dbStats, setDbStats] = useState(null);

  const [atlasUri, setAtlasUri] = useState('');
  const [showAtlasInput, setShowAtlasInput] = useState(false);
  const [connectingAtlas, setConnectingAtlas] = useState(false);
  const [atlasMsg, setAtlasMsg] = useState({ type: '', text: '' });

  const loadDbStats = () => {
    apiClient
      .get('/database/stats')
      .then((res) => {
        if (res.success && res.database) {
          setDbStats(res.database);
        }
      })
      .catch(() => {});
  };

  React.useEffect(() => {
    if (isOpen) {
      loadDbStats();
    }
  }, [isOpen]);

  const handleConnectAtlas = async (e) => {
    e.preventDefault();
    if (!atlasUri.trim()) return;

    setConnectingAtlas(true);
    setAtlasMsg({ type: '', text: '' });

    try {
      const res = await apiClient.post('/database/connect', { uri: atlasUri.trim() });
      if (res.success) {
        setAtlasMsg({
          type: 'success',
          text: 'Connected to MongoDB Atlas Cloud! 🚀 Mongoose models synchronized.',
        });
        loadDbStats();
      } else {
        setAtlasMsg({ type: 'error', text: res.message || 'Failed to connect to MongoDB Atlas.' });
      }
    } catch (err) {
      setAtlasMsg({
        type: 'error',
        text: err.message || 'Failed to connect. Ensure IP 0.0.0.0/0 is whitelisted in Atlas.',
      });
    } finally {
      setConnectingAtlas(false);
    }
  };

  if (!isOpen) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    setLoading(true);
    setSuccess(false);

    try {
      await updateProfile({
        name: name.trim(),
        avatarUrl: avatarUrl.trim(),
        status,
        statusMessage: statusMessage.trim(),
      });

      // Emit status update to sockets
      if (socket) {
        socket.emit('user:status_update', {
          status,
          statusMessage: statusMessage.trim(),
        });
      }

      setSuccess(true);
      setTimeout(() => {
        onClose();
      }, 600);
    } catch (err) {
      console.error('Failed to update profile:', err);
    } finally {
      setLoading(false);
    }
  };

  const statusOptions = [
    { value: 'online', label: 'Online', color: 'bg-emerald-500' },
    { value: 'away', label: 'Away', color: 'bg-amber-500' },
    { value: 'offline', label: 'Offline / Invisible', color: 'bg-slate-500' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md glass-panel rounded-2xl p-6 shadow-2xl border border-slate-800 text-slate-100 relative">
        <button
          onClick={onClose}
          className="absolute top-5 right-5 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-lg font-bold text-white mb-1">Edit Profile & Status</h2>
        <p className="text-xs text-slate-400 mb-5">Customize your workspace appearance</p>

        {success && (
          <div className="mb-4 p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
            <Check className="w-4 h-4" /> Profile updated successfully!
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          {/* Avatar preview */}
          <div className="flex items-center gap-4">
            <UserAvatar
              src={avatarUrl || user?.avatarUrl}
              name={name || user?.name}
              className="w-14 h-14 rounded-2xl text-lg ring-2 ring-indigo-500/50"
            />
            <div className="flex-1">
              <label className="block text-xs font-medium text-slate-300 mb-1">Avatar Image URL</label>
              <input
                type="text"
                placeholder="https://..."
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                className="w-full px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Display Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1">Status Message</label>
            <div className="relative">
              <Smile className="w-4 h-4 absolute left-3 top-2.5 text-slate-500" />
              <input
                type="text"
                placeholder="What's your current focus? (e.g. In deep work ⚡)"
                value={statusMessage}
                onChange={(e) => setStatusMessage(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">Presence State</label>
            <div className="grid grid-cols-3 gap-2">
              {statusOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setStatus(opt.value)}
                  className={`flex items-center justify-center gap-1.5 p-2 rounded-xl text-xs font-medium border cursor-pointer transition-all ${
                    status === opt.value
                      ? 'bg-indigo-600/20 border-indigo-500 text-white'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${opt.color}`} />
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Persistent Database & MongoDB Atlas Cloud Info */}
          {dbStats && (
            <div className="p-3.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs space-y-2.5">
              <div className="flex items-center justify-between text-slate-300 font-semibold">
                <span className="flex items-center gap-1.5 text-indigo-400">
                  <Database className="w-3.5 h-3.5" /> Database Architecture
                </span>
                <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  {dbStats.mongoAtlas?.connected ? 'Atlas Cloud Connected' : 'Local Disk Persistent'}
                </span>
              </div>

              {/* Status details */}
              <div className="text-[11px] text-slate-400 space-y-1">
                <div>
                  Local Engine: <span className="text-slate-200">{dbStats.engine}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>
                    Cloud Atlas:{' '}
                    <span className={dbStats.mongoAtlas?.connected ? 'text-emerald-400 font-semibold' : 'text-slate-400'}>
                      {dbStats.mongoAtlas?.status || 'Disconnected'}
                    </span>
                  </span>
                  {!dbStats.mongoAtlas?.connected && (
                    <button
                      type="button"
                      onClick={() => setShowAtlasInput(!showAtlasInput)}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 font-medium underline cursor-pointer"
                    >
                      {showAtlasInput ? 'Cancel' : 'Connect MongoDB Atlas'}
                    </button>
                  )}
                </div>
              </div>

              {/* Expandable Atlas URI Connection Form */}
              {showAtlasInput && !dbStats.mongoAtlas?.connected && (
                <div className="p-2.5 rounded-lg bg-slate-950 border border-indigo-500/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-indigo-300 font-medium flex items-center gap-1">
                      <Cloud className="w-3.5 h-3.5" /> Enter MongoDB Atlas URI
                    </span>
                    <button
                      type="button"
                      onClick={() => setAtlasUri('mongodb://127.0.0.1:27017/teamspace')}
                      className="text-[10px] text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer underline"
                    >
                      Use Local MongoDB URI
                    </button>
                  </div>
                  <input
                    type="text"
                    placeholder="mongodb+srv://<user>:<password>@cluster0.mongodb.net/teamspace"
                    value={atlasUri}
                    onChange={(e) => setAtlasUri(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white focus:outline-none focus:border-indigo-500 placeholder-slate-600"
                  />
                  <div className="flex items-center justify-between">
                    <a
                      href="https://cloud.mongodb.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-slate-500 hover:text-slate-300 flex items-center gap-1"
                    >
                      Create free Atlas cluster <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                    <button
                      type="button"
                      onClick={handleConnectAtlas}
                      disabled={connectingAtlas || !atlasUri.trim()}
                      className="px-3 py-1 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-[10px] font-semibold flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50 shadow-sm"
                    >
                      {connectingAtlas ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          Connecting...
                        </>
                      ) : (
                        'Connect Cloud Cluster'
                      )}
                    </button>
                  </div>
                </div>
              )}

              {atlasMsg.text && (
                <div
                  className={`p-2 rounded-lg text-[11px] flex items-center gap-1.5 ${
                    atlasMsg.type === 'success'
                      ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/10 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  <span className="shrink-0">{atlasMsg.type === 'success' ? '✅' : '⚠️'}</span>
                  <span>{atlasMsg.text}</span>
                </div>
              )}

              {/* Collections stats row */}
              <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1.5 border-t border-slate-800">
                <span>Users: <strong className="text-white">{dbStats.collections?.users || 0}</strong></span>
                <span>Channels: <strong className="text-white">{dbStats.collections?.conversations || 0}</strong></span>
                <span>Messages: <strong className="text-white">{dbStats.collections?.messages || 0}</strong></span>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-all shadow-md shadow-indigo-600/30 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
