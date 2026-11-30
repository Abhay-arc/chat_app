import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { ChatProvider, useChat } from './context/ChatContext.jsx';

import { AuthPage } from './components/auth/AuthPage.jsx';
import { Sidebar } from './components/sidebar/Sidebar.jsx';
import { ChatHeader } from './components/chat/ChatHeader.jsx';
import { MessageList } from './components/chat/MessageList.jsx';
import { MessageInput } from './components/chat/MessageInput.jsx';

import { CreateChannelModal } from './components/modals/CreateChannelModal.jsx';
import { NewDMModal } from './components/modals/NewDMModal.jsx';
import { SearchModal } from './components/modals/SearchModal.jsx';
import { PinnedDrawer } from './components/modals/PinnedDrawer.jsx';
import { ProfileModal } from './components/modals/ProfileModal.jsx';
import { CallModal } from './components/calling/CallModal.jsx';

const ChatAppContent = () => {
  const { user, loading } = useAuth();
  const { setReplyingTo, pinnedMessages } = useChat();

  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [newDMOpen, setNewDMOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [pinnedOpen, setPinnedOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Global keyboard shortcut: Ctrl+K or Cmd+K opens SearchModal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setCreateChannelOpen(false);
        setNewDMOpen(false);
        setPinnedOpen(false);
        setProfileOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  if (loading) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-[#0a0c13] text-slate-400">
        <div className="w-10 h-10 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin mb-3" />
        <span className="text-xs font-medium">Connecting to Pulse Workspace...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <div className="h-screen w-screen flex bg-[#0c0e16] text-slate-100 overflow-hidden select-none">
      {/* 1. Left Sidebar */}
      <Sidebar
        onOpenCreateChannel={() => setCreateChannelOpen(true)}
        onOpenNewDM={() => setNewDMOpen(true)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenProfile={() => setProfileOpen(true)}
      />

      {/* 2. Main Chat Workspace */}
      <main className="flex-1 flex flex-col h-full bg-[#111420] min-w-0 relative">
        <ChatHeader
          onTogglePinned={() => setPinnedOpen((prev) => !prev)}
          onOpenSearch={() => setSearchOpen(true)}
          pinnedCount={pinnedMessages.length}
        />

        <MessageList onReply={(msg) => setReplyingTo(msg)} />

        <MessageInput />

        {/* Pinned Messages Slide-out Drawer */}
        <PinnedDrawer isOpen={pinnedOpen} onClose={() => setPinnedOpen(false)} />
      </main>

      {/* 3. Global Modals */}
      <CreateChannelModal
        isOpen={createChannelOpen}
        onClose={() => setCreateChannelOpen(false)}
      />
      <NewDMModal isOpen={newDMOpen} onClose={() => setNewDMOpen(false)} />
      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
      <ProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
      <CallModal />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <ChatProvider>
          <ChatAppContent />
        </ChatProvider>
      </SocketProvider>
    </AuthProvider>
  );
}
