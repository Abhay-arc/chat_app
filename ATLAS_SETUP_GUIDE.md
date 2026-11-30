# 🍃 MongoDB Atlas Cloud Setup Guide for Team Space

This guide walks you through connecting your **Team Space** application to a free, cloud-hosted **MongoDB Atlas** cluster in under 3 minutes.

---

## ⚡ Quick Steps to Set Up MongoDB Atlas (100% Free)

### Step 1: Create a Free MongoDB Atlas Account
1. Visit [mongodb.com/cloud/atlas](https://www.mongodb.com/cloud/atlas).
2. Sign up or log in.
3. Choose the **Free "M0 Sandbox"** tier (shared cluster, 512MB storage, free forever).
4. Select your preferred cloud provider (AWS, Google Cloud, or Azure) and closest region.
5. Click **Create Deployment**.

---

### Step 2: Configure Database User & Password
1. In the **Database Access** tab (left sidebar):
   - Click **Add New Database User**.
   - Authentication Method: **Password**.
   - Username: e.g. `pulseadmin`.
   - Password: Click "Autogenerate" or create a secure password (e.g. `PulseSecret2026!`).
   - Database User Privileges: Select **Read and write to any database** (Atlas admin).
   - Click **Add User**.

> [!IMPORTANT]
> If your password has special symbols like `@`, `:`, `/`, or `#`, URL-encode them (e.g., use `%40` instead of `@`) in your connection string.

---

### Step 3: Whitelist Network IP Address
1. In the **Network Access** tab (left sidebar):
   - Click **Add IP Address**.
   - Select **Allow Access From Anywhere** (`0.0.0.0/0`).
   - Click **Confirm**. (This enables your local dev machine, cloud servers, and team members to connect without IP blocking).

---

### Step 4: Get Your Connection String
1. Go to the **Clusters** or **Database** view.
2. Click the **Connect** button next to your cluster.
3. Select **Drivers** (Node.js).
4. Copy the connection string format:
   ```
   mongodb+srv://<username>:<password>@cluster0.abcde.mongodb.net/teamspace?retryWrites=true&w=majority
   ```
5. Replace `<username>` and `<password>` with your created database credentials, and set the database name to `/teamspace`.

---

## 🔌 Two Ways to Connect Team Space to MongoDB Atlas

### Option A: Via `server/.env` File (Permanent)
Open `server/.env` and paste your URI:
```env
MONGODB_URI=mongodb+srv://pulseadmin:PulseSecret2026!@cluster0.abcde.mongodb.net/teamspace?retryWrites=true&w=majority
```
Restart the server:
```bash
npm run dev
```
The server will output:
```
[Database] Connecting to MongoDB Atlas Cloud at: mongodb+srv://pulseadmin:****@cluster0...
[Database] MongoDB Atlas Cloud Connected Successfully! 🚀
[Database] MongoDB Atlas seeded with initial team, channels, and messages.
```

---

### Option B: Directly from the Team Space UI (Live on the Fly)
1. Open [http://localhost:5173/](http://localhost:5173/) in your browser.
2. Sign in (or use 1-Click Demo Login).
3. Click your **Profile avatar** at the bottom-left of the sidebar to open **Edit Profile & Settings**.
4. In the **Database Architecture** card, click **Connect MongoDB Atlas**.
5. Paste your `mongodb+srv://...` URI and click **Connect Cloud Cluster**.
6. The app instantly connects, verifies cloud access, and updates the live badge to **Atlas Cloud Connected**!

---

## 🧪 Verify Your Atlas Connection

Run our diagnostic tool from the terminal:
```bash
npm run test:atlas
```
Or pass your connection string directly:
```bash
npm run test:atlas -- "mongodb+srv://pulseadmin:PulseSecret2026!@cluster0.abcde.mongodb.net/teamspace"
```

Output:
```
=======================================================
🍃 MongoDB Atlas Cloud Connection Diagnostic Tool
=======================================================
Connecting to: mongodb+srv://pulseadmin:****@cluster0...

✅ Connection Successful! 🚀
- Response Latency: 142ms
- Database Name: teamspace
- Ready State: 1 (Connected)

Verifying Cloud Read & Write permissions...
- Inserted test document ID: 671ca...
- Retrieved test document: app="Team Space"
- Cleaned up test document. Read/Write confirmed!

🎉 Your MongoDB Atlas cluster is 100% Cloud Ready!
```
