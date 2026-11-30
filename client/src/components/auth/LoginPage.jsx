import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { GoogleAuthButton } from './GoogleAuthButton.jsx';
import { UserAvatar } from '../common/UserAvatar.jsx';
import { Mail, Lock, Eye, EyeOff, LogIn, ArrowRight, Sparkles, AlertCircle } from 'lucide-react';

export const LoginPage = ({ onSwitchToSignup }) => {
  const { login, demoAccounts, oauthError, clearOauthError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  // Default false so opening a new browser tab to localhost starts on the Login Page
  const [rememberMe, setRememberMe] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const displayError = error || oauthError;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    clearOauthError();
    setLoading(true);

    try {
      await login(email, password, rememberMe);
    } catch (err) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (demo) => {
    setError('');
    clearOauthError();
    setLoading(true);
    try {
      await login(demo.email, demo.password, rememberMe);
    } catch (err) {
      setError(err.message || 'Demo login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="glass-panel rounded-3xl p-6 sm:p-8 border border-slate-800 shadow-2xl space-y-5">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-white tracking-tight">Sign in to Team Space</h2>
        <p className="text-xs text-slate-400 mt-1">
          Continue with Google, pick a demo teammate, or enter your workspace credentials.
        </p>
      </div>

      {/* Google OAuth 2.0 */}
      <GoogleAuthButton label="Continue with Google" />

      {/* 1-Click Demo Accounts Section */}
      <div className="p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-400 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" /> 1-Click Demo Login
          </span>
          <span className="text-[10px] text-slate-400">Open 2 tabs to test live chat</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {demoAccounts && demoAccounts.length > 0 ? (
            demoAccounts.map((account) => (
              <button
                key={account._id}
                type="button"
                onClick={() => handleDemoLogin(account)}
                disabled={loading}
                className="flex flex-col items-center p-2 rounded-xl bg-slate-850 hover:bg-indigo-600/20 hover:border-indigo-500/50 hover:-translate-y-0.5 border border-slate-700/60 transition-all text-left group cursor-pointer"
              >
                <UserAvatar
                  src={account.avatarUrl}
                  name={account.name}
                  className="w-8 h-8 rounded-full mb-1 text-[11px] ring-2 ring-slate-700 group-hover:ring-indigo-500 transition-all"
                />
                <span className="text-xs font-semibold text-slate-200 group-hover:text-white truncate w-full text-center">
                  {account.name.split(' ')[0]}
                </span>
                <span className="text-[10px] text-slate-400 group-hover:text-indigo-300 truncate w-full text-center">
                  {account.statusMessage ? account.statusMessage.slice(0, 12) + '...' : 'Available'}
                </span>
              </button>
            ))
          ) : (
            <div className="text-xs text-slate-500 col-span-4 text-center py-2">Loading demo team...</div>
          )}
        </div>
      </div>

      <div className="relative flex items-center justify-center">
        <div className="w-full border-t border-slate-800" />
        <span className="absolute px-3 bg-[#111422] text-[11px] font-medium text-slate-500">
          or sign in with email
        </span>
      </div>

      {/* Error Alert */}
      {displayError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{displayError}</span>
        </div>
      )}

      {/* Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Email */}
        <div>
          <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
          <div className="relative">
            <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              type="email"
              required
              placeholder="name@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 placeholder-slate-500 transition-all"
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="block text-xs font-medium text-slate-300">Password</label>
            <span className="text-[11px] text-slate-400">Demo pass: password123</span>
          </div>
          <div className="relative">
            <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              type={showPassword ? 'text' : 'password'}
              required
              placeholder="••••••••"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-white text-xs focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 placeholder-slate-500 transition-all"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3.5 top-3 text-slate-500 hover:text-slate-300 cursor-pointer"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Remember me */}
        <div className="flex items-center justify-between text-xs text-slate-400">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="rounded bg-slate-900 border-slate-700 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Remember this device across tabs</span>
          </label>
        </div>

        {/* Submit button */}
        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 active:scale-[0.99] text-white font-medium text-xs transition-all shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {loading ? (
            <span className="inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              <LogIn className="w-4 h-4" />
              <span>Sign In to Workspace</span>
              <ArrowRight className="w-4 h-4 ml-1" />
            </>
          )}
        </button>
      </form>

      {/* Switch to Signup */}
      <div className="text-center text-xs text-slate-400 pt-2 border-t border-slate-800">
        Don&apos;t have an account yet?{' '}
        <button
          type="button"
          onClick={onSwitchToSignup}
          className="text-indigo-400 hover:text-indigo-300 font-semibold cursor-pointer underline underline-offset-2 ml-1"
        >
          Create an account
        </button>
      </div>
    </div>
  );
};
