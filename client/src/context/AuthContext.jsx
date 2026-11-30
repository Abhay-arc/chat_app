import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  apiClient,
  API_ORIGIN,
  getStoredToken,
  setStoredToken,
  clearStoredToken,
} from '../api/client.js';

const AuthContext = createContext(null);

const extractHashOAuthResult = () => {
  const hash = window.location.hash || '';
  if (hash.startsWith('#oauth_token=')) {
    const token = decodeURIComponent(hash.slice('#oauth_token='.length));
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return { token, error: '' };
  }
  const queryIdx = hash.indexOf('oauth_error=');
  if (queryIdx !== -1) {
    const params = new URLSearchParams(hash.slice(hash.indexOf('?') + 1));
    const error = params.get('oauth_error') || 'Google sign-in failed';
    window.history.replaceState(null, '', window.location.pathname + window.location.search + '#/login');
    return { token: '', error };
  }
  return { token: '', error: '' };
};

export const AuthProvider = ({ children }) => {
  const [initialHashResult] = useState(() => extractHashOAuthResult());
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => {
    if (initialHashResult.token) {
      setStoredToken(initialHashResult.token, false);
      return initialHashResult.token;
    }
    return getStoredToken();
  });
  const [loading, setLoading] = useState(true);
  const [demoAccounts, setDemoAccounts] = useState([]);
  const [googleOAuth, setGoogleOAuth] = useState({
    configured: false,
    callbackUrl: 'http://localhost:5001/api/auth/google/callback',
    loading: true,
  });
  const [oauthError, setOauthError] = useState(initialHashResult.error || '');

  const logout = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
  }, []);

  const fetchDemoAccounts = useCallback(async () => {
    try {
      const res = await apiClient.get('/auth/demo-accounts');
      if (res.success) {
        setDemoAccounts(res.demoAccounts);
      }
    } catch (err) {
      console.warn('Could not load demo accounts:', err.message);
    }
  }, []);

  const fetchGoogleStatus = useCallback(async () => {
    try {
      const res = await apiClient.get('/auth/google/status');
      if (res.success) {
        setGoogleOAuth({
          configured: !!res.configured,
          callbackUrl: res.callbackUrl || 'http://localhost:5001/api/auth/google/callback',
          loading: false,
        });
      }
    } catch {
      setGoogleOAuth((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  // Verify current session on mount & listen for Google OAuth popup messages
  useEffect(() => {
    let active = true;

    const initializeAuth = async () => {
      fetchDemoAccounts();
      fetchGoogleStatus();

      if (!token) {
        if (active) setLoading(false);
        return;
      }

      try {
        const res = await apiClient.get('/auth/me');
        if (active) {
          if (res.success && res.user) {
            setUser(res.user);
          } else {
            logout();
          }
        }
      } catch (err) {
        console.warn('Auth token verification failed:', err.message);
        if (active) logout();
      } finally {
        if (active) setLoading(false);
      }
    };

    initializeAuth();
    return () => {
      active = false;
    };
  }, [token, fetchDemoAccounts, fetchGoogleStatus, logout]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (!event.data || typeof event.data !== 'object') return;
      if (event.data.type === 'TEAMSPACE_GOOGLE_AUTH' && event.data.token) {
        setOauthError('');
        setStoredToken(event.data.token, false);
        setToken(event.data.token);
      } else if (event.data.type === 'TEAMSPACE_GOOGLE_AUTH_ERROR') {
        setOauthError(event.data.error || 'Google sign-in failed');
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const login = async (email, password, rememberMe = false) => {
    const res = await apiClient.post('/auth/login', { email, password });
    if (res.success) {
      setOauthError('');
      setStoredToken(res.token, rememberMe);
      setToken(res.token);
      setUser(res.user);
      return res.user;
    }
    throw new Error(res.message || 'Login failed');
  };

  const register = async (userData) => {
    const res = await apiClient.post('/auth/register', userData);
    if (res.success) {
      setOauthError('');
      setStoredToken(res.token, false);
      setToken(res.token);
      setUser(res.user);
      return res.user;
    }
    throw new Error(res.message || 'Registration failed');
  };

  const startGoogleOAuth = () => {
    setOauthError('');
    const width = 520;
    const height = 640;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;

    const popup = window.open(
      `${API_ORIGIN}/api/auth/google?mode=popup`,
      'teamspace_google_oauth',
      `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`
    );

    if (!popup || popup.closed) {
      window.location.href = `${API_ORIGIN}/api/auth/google?mode=redirect`;
    }
  };

  const updateProfile = async (updates) => {
    const res = await apiClient.put('/auth/profile', updates);
    if (res.success) {
      setUser(res.user);
      return res.user;
    }
    throw new Error(res.message || 'Update profile failed');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        register,
        logout,
        updateProfile,
        demoAccounts,
        googleOAuth,
        oauthError,
        clearOauthError: () => setOauthError(''),
        startGoogleOAuth,
        isAuthenticated: !!user,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
