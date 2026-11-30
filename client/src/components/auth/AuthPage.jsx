import React, { useState, useEffect } from 'react';
import { AuthLayout } from './AuthLayout.jsx';
import { LoginPage } from './LoginPage.jsx';
import { SignupPage } from './SignupPage.jsx';

export const AuthPage = () => {
  // Check URL hash for direct deep-linking (#/signup or #/login)
  const [isLogin, setIsLogin] = useState(() => {
    return window.location.hash !== '#/signup';
  });

  useEffect(() => {
    const handleHashChange = () => {
      setIsLogin(window.location.hash !== '#/signup');
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const switchToSignup = () => {
    window.location.hash = '#/signup';
    setIsLogin(false);
  };

  const switchToLogin = () => {
    window.location.hash = '#/login';
    setIsLogin(true);
  };

  return (
    <AuthLayout isLogin={isLogin} onToggleMode={() => (isLogin ? switchToSignup() : switchToLogin())}>
      {isLogin ? (
        <LoginPage onSwitchToSignup={switchToSignup} />
      ) : (
        <SignupPage onSwitchToLogin={switchToLogin} />
      )}
    </AuthLayout>
  );
};
