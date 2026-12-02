import { useState, type FormEvent } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { apiRequest, setMemoryUserToken } from '../lib/api';
import type { UserProfile } from '../types';

interface AuthPageProps {
  onAuthenticated: (user: UserProfile) => void;
  redirectReason?: string | null;
}

export function AuthPage({ onAuthenticated, redirectReason }: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'register') {
        const res = await apiRequest<{ token: string; user: UserProfile }>(
          '/api/auth/register',
          {
            method: 'POST',
            body: {
              fullName,
              email,
              mobileNumber,
              password,
              confirmPassword,
            },
          }
        );
        setMemoryUserToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ token: string; user: UserProfile }>(
          '/api/auth/login',
          {
            method: 'POST',
            body: { email, password },
          }
        );
        setMemoryUserToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      await cred.user.getIdToken();
      setMemoryUserToken(null);
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/google', {
        method: 'POST',
        authMode: 'user',
      });
      onAuthenticated(res.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white border border-[#E5E2DC] rounded-lg p-7 sm:p-9">
        <div className="mb-6">
          <p className="text-xs font-medium text-[#0F5132] mb-1">Member Access</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1917]">
            {mode === 'login' ? 'Sign in to your account' : 'Create a library account'}
          </h1>
          {redirectReason && (
            <p className="mt-2 text-sm text-[#57534E]">{redirectReason}</p>
          )}
        </div>

        {/* Segmented Mode Switch */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-[#F3F1EC] rounded-lg border border-[#E5E2DC] mb-6">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Login
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ayesha Khan"
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                  Mobile Number
                </label>
                <input
                  type="tel"
                  required
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
              className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-[#1C1917] mb-1.5">
                Confirm Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full h-10 px-3.5 text-sm bg-[#FAF9F6] border border-[#D6D3CD] rounded-md focus:outline-none focus:border-[#0F5132]"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-11 text-sm font-medium rounded-md bg-[#0F5132] text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {submitting
              ? 'Please wait...'
              : mode === 'login'
              ? 'Sign In'
              : 'Create Account'}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-[#E5E2DC]" />
          <span className="text-xs text-[#78716C]">or</span>
          <div className="h-px flex-1 bg-[#E5E2DC]" />
        </div>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={submitting}
          className="w-full h-11 px-4 text-sm font-medium rounded-md bg-white border border-[#D6D3CD] text-[#1C1917] hover:bg-[#FAF9F6] transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          Continue with Google
        </button>
      </div>
    </div>
  );
}
