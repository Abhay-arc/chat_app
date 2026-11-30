import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { store } from '../data/store.js';
import { signToken, verifyToken } from '../utils/jwt.js';

const getClientUrl = (req) => {
  if (process.env.VERCEL && req?.get?.('host')) {
    return `${req.protocol || 'https'}://${req.get('host')}`;
  }
  return (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, '');
};

const getGoogleCallbackUrl = (req) => {
  if (process.env.GOOGLE_CALLBACK_URL?.trim()) {
    return process.env.GOOGLE_CALLBACK_URL.trim();
  }
  const protocol = req.protocol || 'http';
  const host = req.get('host') || `localhost:${process.env.PORT || 5001}`;
  return `${protocol}://${host}/api/auth/google/callback`;
};

const ensureDefaultChannelMembership = async (userId) => {
  try {
    const general = await store.getConversationById('conv_channel_general');
    if (general && !general.memberIds.includes(userId)) {
      await store.updateConversation('conv_channel_general', {
        memberIds: [...general.memberIds, userId],
      });
    }
  } catch (err) {
    console.warn('[Auth] Failed adding user to #general:', err.message);
  }
};

export const register = async (req, res, next) => {
  try {
    const { name, email, password, avatarUrl, statusMessage } = req.body;

    const existingUser = await store.getUserByEmail(email);
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'A user with this email already exists',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const user = await store.createUser({
      name,
      email,
      passwordHash,
      authProvider: 'local',
      avatarUrl:
        avatarUrl ||
        `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`,
      statusMessage: statusMessage || 'Exploring Team Space 🚀',
    });

    await ensureDefaultChannelMembership(user._id);
    const token = signToken({ id: user._id, email: user.email });

    res.status(201).json({
      success: true,
      message: 'Account created successfully',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const userWithPassword = await store.getUserByEmail(email, true);
    if (!userWithPassword) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    if (!userWithPassword.passwordHash) {
      return res.status(401).json({
        success: false,
        message: 'This account uses Google Sign-In. Please click "Continue with Google".',
      });
    }

    const isMatch = await bcrypt.compare(password, userWithPassword.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password',
      });
    }

    const user = await store.getUserById(userWithPassword._id);
    const token = signToken({ id: user._id, email: user.email });

    res.json({
      success: true,
      message: 'Logged in successfully',
      token,
      user,
    });
  } catch (error) {
    next(error);
  }
};

export const getGoogleAuthStatus = (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || '';
  res.json({
    success: true,
    configured: Boolean(clientId && clientSecret),
    callbackUrl: getGoogleCallbackUrl(req),
  });
};

const renderPopupResultHtml = ({ clientUrl, token = '', error = '' }) => {
  const payload = JSON.stringify(
    error
      ? { type: 'TEAMSPACE_GOOGLE_AUTH_ERROR', error }
      : { type: 'TEAMSPACE_GOOGLE_AUTH', token }
  );
  const fallbackUrl = error
    ? `${clientUrl}/#/login?oauth_error=${encodeURIComponent(error)}`
    : `${clientUrl}/#oauth_token=${encodeURIComponent(token)}`;

  return `<!doctype html>
<html>
  <head><title>Team Space • Google Sign-In</title></head>
  <body style="background:#090b11;color:#e2e8f0;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
    <div style="text-align:center;">
      <p>${error ? 'Google Sign-In cancelled or failed.' : 'Signed in! Returning to Team Space...'}</p>
      <script>
        (function() {
          try {
            if (window.opener && !window.opener.closed) {
              window.opener.postMessage(${payload}, ${JSON.stringify(clientUrl)});
              window.close();
              return;
            }
          } catch (e) {}
          window.location.replace(${JSON.stringify(fallbackUrl)});
        })();
      </script>
    </div>
  </body>
</html>`;
};

export const googleAuthStart = (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  const clientUrl = getClientUrl(req);

  if (!clientId || !clientSecret) {
    return res.redirect(`${clientUrl}/#/login?oauth_error=google_not_configured`);
  }

  const mode = req.query.mode === 'redirect' ? 'redirect' : 'popup';
  const state = signToken({
    nonce: crypto.randomBytes(16).toString('hex'),
    mode,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getGoogleCallbackUrl(req),
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });

  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
};

export const googleAuthCallback = async (req, res, next) => {
  const clientUrl = getClientUrl(req);

  try {
    const { code, state, error } = req.query;
    let mode = 'popup';

    if (state) {
      try {
        const decodedState = verifyToken(String(state));
        if (decodedState?.mode === 'redirect') mode = 'redirect';
      } catch {
        const msg = 'Invalid OAuth state parameter';
        if (mode === 'popup') {
          return res.status(400).send(renderPopupResultHtml({ clientUrl, error: msg }));
        }
        return res.redirect(`${clientUrl}/#/login?oauth_error=${encodeURIComponent(msg)}`);
      }
    } else {
      const msg = 'Missing OAuth state parameter';
      return res.status(400).send(renderPopupResultHtml({ clientUrl, error: msg }));
    }

    if (error || !code) {
      const msg = error ? `Google Sign-In failed: ${error}` : 'Missing Google authorization code';
      if (mode === 'popup') {
        return res.send(renderPopupResultHtml({ clientUrl, error: msg }));
      }
      return res.redirect(`${clientUrl}/#/login?oauth_error=${encodeURIComponent(msg)}`);
    }

    const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
    if (!clientId || !clientSecret) {
      const msg = 'Google OAuth credentials are not configured on the server';
      return res.status(503).send(renderPopupResultHtml({ clientUrl, error: msg }));
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: String(code),
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: getGoogleCallbackUrl(req),
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      const msg = tokenData.error_description || tokenData.error || 'Failed to exchange Google code';
      if (mode === 'popup') {
        return res.status(400).send(renderPopupResultHtml({ clientUrl, error: msg }));
      }
      return res.redirect(`${clientUrl}/#/login?oauth_error=${encodeURIComponent(msg)}`);
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();

    if (!profileRes.ok || !profile.email) {
      const msg = 'Could not verify Google account email';
      if (mode === 'popup') {
        return res.status(400).send(renderPopupResultHtml({ clientUrl, error: msg }));
      }
      return res.redirect(`${clientUrl}/#/login?oauth_error=${encodeURIComponent(msg)}`);
    }

    let user = await store.getUserByEmail(profile.email);
    if (!user) {
      user = await store.createUser({
        name: profile.name || profile.email.split('@')[0],
        email: profile.email,
        passwordHash: '',
        authProvider: 'google',
        googleId: profile.sub || '',
        avatarUrl: profile.picture || '',
        statusMessage: 'Signed in with Google ✨',
      });
    } else {
      const updates = { googleId: profile.sub || user.googleId || '' };
      if (!user.avatarUrl && profile.picture) updates.avatarUrl = profile.picture;
      user = await store.updateUser(user._id, updates);
    }

    await ensureDefaultChannelMembership(user._id);
    const appToken = signToken({ id: user._id, email: user.email });

    if (mode === 'popup') {
      return res.send(renderPopupResultHtml({ clientUrl, token: appToken }));
    }
    return res.redirect(`${clientUrl}/#oauth_token=${encodeURIComponent(appToken)}`);
  } catch (err) {
    next(err);
  }
};

export const getMe = async (req, res, next) => {
  try {
    res.json({
      success: true,
      user: req.user,
    });
  } catch (error) {
    next(error);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const { name, avatarUrl, status, statusMessage } = req.body;
    const updates = {};
    if (name !== undefined) updates.name = name;
    if (avatarUrl !== undefined) updates.avatarUrl = avatarUrl;
    if (status !== undefined) updates.status = status;
    if (statusMessage !== undefined) updates.statusMessage = statusMessage;

    const updatedUser = await store.updateUser(req.user._id, updates);

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: updatedUser,
    });
  } catch (error) {
    next(error);
  }
};

export const getAllUsers = async (req, res, next) => {
  try {
    const users = await store.getAllUsers();
    const otherUsers = users.filter((u) => u._id !== req.user._id);
    res.json({
      success: true,
      users: otherUsers,
    });
  } catch (error) {
    next(error);
  }
};

export const getDemoAccounts = async (req, res, next) => {
  try {
    const users = await store.getAllUsers();
    const demoList = users.map((u) => ({
      _id: u._id,
      name: u.name,
      email: u.email,
      avatarUrl: u.avatarUrl,
      status: u.status,
      statusMessage: u.statusMessage,
      password: 'password123',
    }));
    res.json({
      success: true,
      demoAccounts: demoList,
    });
  } catch (error) {
    next(error);
  }
};
