import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { ExternalLink, Copy, Check, KeyRound, ChevronDown, ChevronUp } from 'lucide-react';

export const GoogleAuthButton = ({ label = 'Continue with Google' }) => {
  const { googleOAuth, startGoogleOAuth } = useAuth();
  const [showSetup, setShowSetup] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleClick = () => {
    if (googleOAuth.configured) {
      startGoogleOAuth();
    } else {
      setShowSetup((prev) => !prev);
    }
  };

  const handleCopyCallback = () => {
    navigator.clipboard?.writeText(googleOAuth.callbackUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={handleClick}
        className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 active:scale-[0.99] text-slate-900 font-semibold text-xs transition-all shadow-md flex items-center justify-center gap-2.5 cursor-pointer border border-slate-200"
      >
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        <span>{label}</span>
        {!googleOAuth.loading && (
          <span
            className={`ml-auto text-[10px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 ${
              googleOAuth.configured
                ? 'bg-emerald-100 text-emerald-700'
                : 'bg-amber-100 text-amber-700'
            }`}
          >
            {googleOAuth.configured ? 'OAuth Ready' : 'Configure'}
            {!googleOAuth.configured &&
              (showSetup ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
          </span>
        )}
      </button>

      {showSetup && !googleOAuth.configured && (
        <div className="p-3.5 rounded-xl bg-slate-900/95 border border-amber-500/30 text-[11px] text-slate-300 space-y-2 animate-in fade-in duration-150">
          <div className="flex items-center justify-between text-amber-300 font-semibold">
            <span className="flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" /> Enable Google OAuth 2.0
            </span>
            <a
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noopener noreferrer"
              className="text-indigo-400 hover:text-indigo-300 flex items-center gap-1 underline"
            >
              Google Console <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <p className="text-slate-400 leading-relaxed">
            Add <code className="text-indigo-300">GOOGLE_CLIENT_ID</code> and{' '}
            <code className="text-indigo-300">GOOGLE_CLIENT_SECRET</code> to{' '}
            <code className="text-slate-200">server/.env</code>, then restart the server.
          </p>
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-1.5">
            <span className="text-[10px] text-slate-500 shrink-0">Redirect URI:</span>
            <code className="text-[10px] text-emerald-400 truncate flex-1">
              {googleOAuth.callbackUrl}
            </code>
            <button
              type="button"
              onClick={handleCopyCallback}
              className="text-slate-400 hover:text-white cursor-pointer shrink-0"
              title="Copy callback URL"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
