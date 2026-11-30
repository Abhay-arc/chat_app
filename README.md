# Team Space • Real-Time Chat & Team Collaboration Platform

> **Intermediate • 60-75 hours build equivalent • Slack/Discord-grade architecture**  
> Built with **React 18 (Vite) + Tailwind CSS**, **Node.js + Express**, **Socket.io + @socket.io/redis-adapter**, **JWT Authentication**, and **Mongoose / In-Memory resilient data store**.

---

## 📸 Overview & Architectural Architecture

Team Space is an enterprise-grade team collaboration platform featuring live messaging, direct messages, group channels, file and image sharing, typing indicators, presence tracking, read receipts, threaded replies, emoji reactions, pinned messages, full-text history search, and 1-on-1 WebRTC audio/video calling.It is a full-stack web application.

```mermaid
graph TD
    subgraph Client ["Frontend (React 18 + Vite + Tailwind CSS)"]
        UI["UI Layer (ChatArea, Sidebar, Modals, CallModal)"]
        State["State Layer (AuthContext, SocketContext, ChatContext)"]
        SocketClient["Socket.io Client (auth: { token })"]
        ApiClient["REST ApiClient (Bearer JWT)"]
    end

    subgraph Server ["Backend (Node.js + Express 5 + Socket.io)"]
        Gateway["HTTP & WebSocket Gateway (Port 5001)"]
        Handshake["io.use() JWT Handshake Auth"]
        RoomMgr["Room & Presence Manager"]
        RestRouter["REST API Router (/api/auth, /conversations, /messages, /uploads, /search)"]
        Adapter["@socket.io/redis-adapter (Horizontal Scaling)"]
    end

    subgraph Data ["Persistence & Scaling Layer"]
        DB["MongoDB Atlas / Resilient In-Memory Repository"]
        RedisPubSub["Upstash Redis Pub/Sub Cluster"]
        DiskUploads["Static Uploads Storage (/uploads)"]
    end

    UI --> State
    State --> SocketClient
    State --> ApiClient

    SocketClient <==>|"Persistent WebSocket (Events: message:send, typing, read, call)"| Gateway
    ApiClient -->|"REST (History, Pagination, Auth, Uploads)"| Gateway

    Gateway --> Handshake
    Gateway --> RestRouter
    Gateway --> RoomMgr

    Gateway <--> Adapter
    Adapter <--> RedisPubSub
    RestRouter --> DB
    RoomMgr --> DB
    RestRouter --> DiskUploads
```

---

## 🚀 Key Features

| Feature | Implementation Details |
|---|---|
| **Dedicated Login & Signup Pages** | Split-screen visual landing with real-time feature mockup, password strength meter, interactive avatar picker, show/hide password toggle, and hash deep-linking (`#/login`, `#/signup`). |
| **Authentication & Presence** | JWT auth, auto-generated avatars, custom status messages (`"Reviewing comps 🎨"`), live status (Online / Away / Offline) synced over WebSockets. |
| **Instant 1-Click Demo Team** | 4 pre-seeded team profiles (**Angel, Abhay, Barbie, Chetanya**) for instant 2-tab evaluation without typing passwords. |
| **Channels & Direct Messages** | Public/private team channels (`#general`, `#engineering`, `#random`), member management, and private 1-on-1 direct messaging. |
| **Optimistic UI Delivery** | Immediate UI message updates with `pending` (clock/spinner) ➔ `sent` (single check) ➔ `delivered/read` (double blue check). |
| **Reverse-Chronological Cursor Pagination** | REST endpoint `/api/conversations/:id/messages?before=&limit=30` loads older history smoothly as the user scrolls up. |
| **Live Typing Indicators** | Auto-debounced typing indicator broadcasting `"... is typing"` with bouncing dot animations. |
| **Read Receipts & Unread Badges** | `readBy` array tracking per message with timestamp; active rooms auto-mark messages as read; inactive rooms show red/indigo badge counts. |
| **File & Image Attachments** | Drag-and-drop or paperclip file upload via Multer, image previews, and downloadable attachment cards with file size indicators. |
| **Emoji Reactions & Quoted Threads** | Quick reaction picker (😊,👍, ❤️, 😂, 🔥, 🎉, 🚀), reaction count badges with click-to-toggle, and quoted reply preview bars. |
| **Pinned Messages & History Search** | Dedicated Pinned Messages drawer (`Ctrl+K` or search trigger), and instant full-text message search across all accessible history. |
| **WebRTC 1-on-1 Calling (Stretch Goal)** | Live audio/video calling modal with incoming call ring (Web Audio API synth), accept/reject, call timer, mic mute, camera toggle, and screen share! |
| **Horizontal Scaling Ready** | Pre-configured `@socket.io/redis-adapter` for multi-instance deployments behind load balancers with sticky sessions. |

---

## 🛠️ Technology Stack & Core Concepts Demonstrated

### 1. JavaScript (ES6+ & Modern JS)
- **Promises & `async/await`**: Clean asynchronous control flow across database operations, API requests, and Socket acknowledgement callbacks.
- **Event Loop & Debouncing**: Used in `message:typing` events with `setTimeout`/`clearTimeout` to avoid socket flooding.
- **Synthesized Audio with Web Audio API**: Notification chimes and phone ringers synthesized in-browser with zero external MP3 dependencies.

### 2. CSS & Tailwind CSS
- **Tailwind CSS v4**: Modular utility classes, responsive grid/flexbox layouts.
- **Modern Design Tokens**: Glassmorphism (`backdrop-filter: blur()`), custom neon accents, smooth scrollbars, subtle hover transitions.
- **Micro-Animations**: Pulse rings for incoming calls, bouncing dots for typing indicators, confetti celebrations (`canvas-confetti`).

### 3. React.js (All Hooks Showcase)
- **`useState`**: Local component state (modals, dropdowns, editing text, file upload previews).
- **`useEffect`**: Socket listeners lifecycle, scroll position monitoring, keyboard shortcuts (`Ctrl+K`), auto-mark read.
- **`useRef`**: Direct DOM references for auto-scrolling to bottom, hidden file inputs, and debounce timer IDs.
- **`useContext`**: Global singleton state containers (`AuthContext`, `SocketContext`, `ChatContext`).
- **`useMemo`**: Filtering channels vs DMs, calendar date grouping ("Today", "Yesterday"), member search results.
- **`useCallback`**: Memoized event handlers preventing unnecessary child re-renders (`sendMessage`, `markConversationRead`, `loadOlderMessages`).
- **`useReducer`**: Predictable message history reducer handling `SET_MESSAGES`, `PREPEND_MESSAGES`, `ADD_MESSAGE`, `CONFIRM_OPTIMISTIC`, and `UPDATE_MESSAGE`.

### 4. Node.js & Express.js
- **Layered MVC Architecture**: Separated `config`, `controllers`, `middlewares`, `models`, `routes`, `sockets`, and `utils`.
- **Custom Middlewares**: JWT Bearer token authentication, input validation (`validateRegister`, `validateLogin`), Multer disk storage, centralized error handler.
- **Dual Database Strategy**: 
  - **Embedded Persistent Database**: Powered by NeDB (`users.db`, `conversations.db`, `messages.db` stored in `data/`), providing true append-only ACID disk persistence with MongoDB-compatible queries, indexing, and auto-seeding. Survives server reboots without data loss.
  - **MongoDB Atlas / Cloud**: If `MONGODB_URI` is provided in `server/.env`, the system automatically connects to your MongoDB cluster via Mongoose models.

### 5. Persistent Database Schema & Storage
The database persists collections into disk files:
- `data/users.db`: User profiles, bcrypt password hashes, avatars, status messages, and socket mappings.
- `data/conversations.db`: Channels and 1-on-1 direct message rooms with member and admin arrays.
- `data/messages.db`: Message history, attachments, emoji reactions, read receipts, threaded reply references, and pins.
- **Diagnostic Endpoint**: `GET /api/database/stats` provides real-time collection metrics and storage health.

---

## ⚡ Quick Start Guide

### 1. Installation
All dependencies for root, backend, and frontend are already installed. If starting on a fresh clone:
```bash
# Root
npm install

# Backend
cd server && npm install

# Frontend
cd ../client && npm install
```

### 2. Environment Configuration
The backend comes pre-configured with `server/.env`.
```env
PORT=5001
NODE_ENV=development
CLIENT_URL=http://localhost:5173
JWT_SECRET=supersecret_realtime_chat_jwt_key_2026
JWT_EXPIRES_IN=7d

# MongoDB Atlas Cloud URI (See ATLAS_SETUP_GUIDE.md):
# e.g. mongodb+srv://<username>:<password>@cluster0.mongodb.net/teamspace?retryWrites=true&w=majority
MONGODB_URI=

# Optional: Enable multi-instance horizontal scaling with Upstash Redis:
REDIS_URL=
```

> **📖 Complete MongoDB Atlas Setup**: See [ATLAS_SETUP_GUIDE.md](file:///c:/Users/LENOVO/OneDrive/Desktop/real_time_chat_app/ATLAS_SETUP_GUIDE.md) for step-by-step instructions. You can test your Atlas connection anytime with `npm run test:atlas`.

### 3. Run Development Server
Run the single root command to launch both server and client concurrently:
```bash
npm run dev
```
- **Frontend App**: [http://localhost:5173](http://localhost:5173)
- **Backend API**: [http://localhost:5001](http://localhost:5001)
- **Health Check**: [http://localhost:5001/api/health](http://localhost:5001/api/health)

---

## 👥 Instant 2-Tab Testing (Evaluation Guide)

1. Open **Tab 1** at `http://localhost:5173/`.
2. Click **Angel** in the 1-Click Demo Team bar. Angel is now online!
3. Open an **Incognito / Private Window** (Tab 2) at `http://localhost:5173/`.
4. Click **Abhay** in the Demo Team bar. Abhay is now online!
5. In Tab 1, observe Abhay's avatar dot turn **green (Online)** in real-time.
6. In Tab 2, click `#general` and type a message. Observe the live typing indicator `"... is typing"` appear in Tab 1!
7. Press Enter. Tab 1 receives the message instantly with an audio ping, and Tab 2 shows double checkmarks as soon as Tab 1 reads it.
8. Click the phone or video icon in the Direct Message to test the WebRTC call modal!

---

## 🎯 Placement Interview Answers & Architectural Discussion

### Q1: REST vs. WebSockets — which parts use which, and why?
- **REST**: Used for operations that are discrete, request-response driven, and benefit from standard HTTP caching and pagination:
  - User registration and login (POST `/api/auth/login`)
  - Initial conversation loading and search (GET `/api/conversations`)
  - Reverse-chronological historical cursor pagination (GET `/api/conversations/:id/messages?before=&limit=30`)
  - Large file and image uploads (POST `/api/uploads` using multipart/form-data)
- **WebSockets (Socket.io)**: Used for low-latency, bi-directional, push-oriented events where HTTP polling overhead would be prohibitive:
  - Real-time message delivery to active room participants (`message:new`)
  - Typing indicator pulses (`message:typing`) with automatic client-side debounce
  - Instant read receipts (`receipt:read`) and presence updates (`user:online`, `user:offline`)
  - WebRTC call signaling (`call:initiate`, `call:accept`, `call:reject`, `call:end`)

### Q2: How do you authenticate a WebSocket connection? Why is a query-string token risky?
- **Our Implementation**: We authenticate during the WebSocket handshake using `io.use()` middleware:
  ```javascript
  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Missing JWT token'));
    const decoded = verifyToken(token);
    socket.user = await store.getUserById(decoded.id);
    next();
  });
  ```
- **Why query-string tokens (`?token=xyz`) are dangerous**:
  1. URLs and query strings are recorded in plaintext in HTTP server access logs, reverse-proxy logs (Nginx, AWS CloudWatch, Datadog), and browser histories.
  2. Query strings can be leaked through the `Referer` header to external resources.
  3. Query strings have length limitations and cannot be renewed cleanly without tearing down the entire WebSocket connection.
  4. Socket.io `auth: { token }` transmits tokens inside the handshake payload or `Authorization` headers, keeping them out of logs.

### Q3: You scale to three server instances. Why do messages stop being delivered, and how does the Redis adapter fix it?
- **The Problem**: WebSockets establish persistent, stateful TCP connections between a specific client and a specific server instance. If User A is connected to Server 1 and User B is connected to Server 2, Server 1 cannot emit an in-memory event directly to User B's socket.
- **The Redis Adapter Solution**: `@socket.io/redis-adapter` attaches Redis Pub/Sub channels to Socket.io. When Server 1 emits to room `#general`, the adapter publishes the packet to Redis. All other server instances (Server 2, Server 3) subscribed to that channel receive the packet and broadcast it to their locally connected sockets.

### Q4: What are sticky sessions and why does Socket.io need them with HTTP long-polling fallback?
- Socket.io begins connections using HTTP long-polling and upgrades to WebSockets.
- During long-polling, multiple sequential HTTP requests are sent (handshake, poll, post).
- If a round-robin load balancer sends request #1 to Server A and request #2 to Server B without sticky sessions, Server B will reject the request with `Session ID unknown` (HTTP 400).
- **Sticky sessions** (via IP hash or a cookie like `io`) ensure all HTTP requests from a given client route to the same server node until the WebSocket upgrade completes.

### Q5: How do you render 50,000 messages without freezing the browser?
- Instead of keeping 50,000 DOM nodes in memory, we use:
  1. **Reverse-chronological cursor pagination**: We load only the latest 30 messages initially (`limit=30`).
  2. **Cursor pointer (`before=timestamp`)**: As the user scrolls up, we fetch the previous batch of 30 messages.
  3. **Virtualization**: Using windowing techniques (e.g., `react-virtuoso` or sliding window pruning) to only keep visible items in the DOM while retaining virtual scroll height.

---

## 📁 Repository Structure

```
real_time_chat_app/
├── client/                     # Vite + React 18 + Tailwind CSS frontend
│   ├── src/
│   │   ├── api/client.js       # Centralized API fetch wrapper with JWT token
│   │   ├── components/
│   │   │   ├── auth/           # AuthModal & 1-Click Demo Accounts
│   │   │   ├── chat/           # ChatHeader, MessageList, MessageItem, MessageInput
│   │   │   ├── sidebar/        # Channels, DMs, presence status, profile footer
│   │   │   ├── modals/         # CreateChannelModal, NewDMModal, SearchModal, PinnedDrawer, ProfileModal
│   │   │   └── calling/        # WebRTC Audio/Video Call Modal
│   │   ├── context/            # AuthContext, SocketContext, ChatContext (useReducer)
│   │   ├── utils/              # Web Audio API synthesizer, date/file formatters
│   │   ├── App.jsx             # Main Application layout
│   │   ├── main.jsx            # React root mount
│   │   └── index.css           # Design tokens, scrollbars, animations
│   ├── index.html              # SEO metadata & Google Fonts
│   └── vite.config.js          # Vite config with @tailwindcss/vite & proxy
├── server/                     # Node.js + Express + Socket.io backend
│   ├── src/
│   │   ├── config/             # db.js (Mongoose/In-Memory), redis.js (Adapter)
│   │   ├── controllers/        # auth, conversation, message, upload, search
│   │   ├── middlewares/        # auth (JWT), validate, upload (multer), errorHandler
│   │   ├── models/             # User, Conversation, Message (Mongoose)
│   │   ├── data/               # store.js (Unified repository), seed.js (Demo team)
│   │   ├── routes/             # REST route handlers
│   │   ├── sockets/            # socketManager.js (JWT auth, typing, receipts, WebRTC)
│   │   ├── utils/              # jwt.js
│   │   └── server.js           # Express + HTTP + Socket.io gateway
│   ├── uploads/                # Local attachments upload folder
│   └── .env                    # Environment configuration
└── package.json                # Root package with concurrently runner
```

---

## 🏆 Summary

Team Space delivers a complete, production-ready, beautifully designed real-time team collaboration platform built strictly following modern JavaScript, CSS, React hooks, and Express architectures.
