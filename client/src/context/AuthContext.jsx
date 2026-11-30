import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { apiClient } from '../api/client.js';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('pulse_token'));
  const [loading, setLoading] = useState(true);
  const [demoAccounts, setDemoAccounts] = useState([]);

  // Fetch demo accounts for easy 1-click evaluation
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

  // Check current session on mount
  useEffect(() => {
    const initializeAuth = async () => {
      fetchDemoAccounts();
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await apiClient.get('/auth/me');
        if (res.success && res.user) {
          setUser(res.user);
        } else {
          logout();
        }
      } catch (err) {
        console.warn('Auth token verification failed:', err.message);
        logout();
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, [token, fetchDemoAccounts]);

  const login = async (email, password) => {
    const res = await apiClient.post('/auth/login', { email, password });
    if (res.success) {
      localStorage.setItem('pulse_token', res.token);
      setToken(res.token);
      setUser(res.user);
      return res.user;
    }
    throw new Error(res.message || 'Login failed');
  };

  const register = async (userData) => {
    const res = await apiClient.post('/auth/register', userData);
    if (res.success) {
      localStorage.setItem('pulse_token', res.token);
      setToken(res.token);
      setUser(res.user);
      return res.user;
    }
    throw new Error(res.message || 'Registration failed');
  };

  const logout = () => {
    localStorage.removeItem('pulse_token');
    setToken(null);
    setUser(null);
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
