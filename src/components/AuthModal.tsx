import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Lock, Mail, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { InlineSpinner } from './BrandEmblems.tsx';
import { MTILogo } from './TopNav.tsx';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'signin' | 'signup';
  onClose: () => void;
}

function formatAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  const msg = err instanceof Error ? err.message : String(err ?? '');

  if (code === 'auth/popup-closed-by-user' || msg.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing. Please click the Google button again.';
  }
  if (code === 'auth/cancelled-popup-request' || msg.includes('auth/cancelled-popup-request')) {
    return 'A Google sign-in window is already open. Please complete or close it and try again.';
  }
  if (code === 'auth/popup-blocked' || msg.includes('auth/popup-blocked')) {
    return 'Popups were blocked by your browser. Please allow popups for this site and click Google again.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    return 'This app domain is not yet authorized in Firebase Authentication. Reload once or check Authorized Domains in Firebase Console.';
  }
  if (code === 'auth/operation-not-allowed' || msg.includes('auth/operation-not-allowed')) {
    return 'Email/Password sign-in is not enabled in Firebase Authentication yet. You can sign in immediately with Google above, or enable Email/Password under Firebase Console -> Authentication -> Sign-in method.';
  }
  if (
    code === 'auth/account-exists-with-different-credential' ||
    msg.includes('auth/account-exists-with-different-credential')
  ) {
    return 'An account already exists for this email with a different sign-in method.';
  }
  if (code === 'auth/email-already-in-use' || msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists. Please Sign In or continue with Google.';
  }
  if (code === 'auth/invalid-email' || msg.includes('auth/invalid-email')) {
    return 'Please enter a valid email address.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    msg.includes('auth/invalid-credential')
  ) {
    return 'Invalid email or password. If you created your account with Google, click Continue with Google.';
  }
  if (code === 'auth/weak-password' || msg.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/too-many-requests' || msg.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/user-disabled' || msg.includes('auth/user-disabled')) {
    return 'This account has been disabled in Firebase Authentication.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('auth/network-request-failed')) {
    return 'Network error contacting Firebase Authentication. Please check your internet connection.';
  }
  if (msg.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
    return 'Signed in, but Firestore permissions prevented creating your traveler profile. Please refresh and try again.';
  }
  return msg || 'Authentication failed. Please try again.';
}

export function AuthModal({ open, initialMode = 'signin', onClose }: AuthModalProps) {
  const {
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resetPassword,
    resendVerification,
    refreshProfile,
    settings,
  } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setError('');
      setNotice('');
      setPendingVerificationEmail('');
    }
  }, [open, initialMode]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (mode === 'signup' && !settings.allowNewRegistrations) {
      setError('New account registrations are currently paused by the administrator.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'reset') {
        if (!email.trim()) {
          setError('Please enter your email address first.');
          setLoading(false);
          return;
        }
        await resetPassword(email);
        setNotice(`Password reset link sent to ${email.trim()}. Check your inbox and spam folder.`);
        setLoading(false);
        return;
      }
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        onClose();
      } else {
        if (!name.trim()) {
          setError('Please enter your full name.');
          setLoading(false);
          return;
        }
        const res = await registerWithEmail(name, email, password);
        if (res.emailVerified) {
          onClose();
        } else {
          setPendingVerificationEmail(email.trim());
          setNotice(
            res.verificationSent
              ? `Account created! We sent a verification link to ${email.trim()}. Verify your email to unlock bookings and saved travelers.`
              : `Account created! Please verify your email address (${email.trim()}) from your profile to unlock bookings.`,
          );
        }
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setNotice('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const anyLoading = loading || googleLoading;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white p-6 sm:p-8 shadow-2xl border border-slate-200 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          aria-label="Close"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-5">
          <MTILogo brandShortName={settings.brandShortName} />
          <h2 className="mt-4 text-xl font-bold text-[#00026E]">
            {pendingVerificationEmail
              ? 'Verify Your Email'
              : mode === 'signin'
                ? 'Sign In'
                : mode === 'signup'
                  ? 'Create Your Account'
                  : 'Reset Password'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {pendingVerificationEmail
              ? 'Your account is ready. Complete email verification to place bookings.'
              : mode === 'signin'
                ? 'Access your e-tickets, saved travelers, and Club Limitless rewards.'
                : mode === 'signup'
                  ? 'Create your Maliha Travels International (MTI) account in seconds with Google or email.'
                  : 'Enter your registered email address to receive a password reset link.'}
          </p>
        </div>

        {pendingVerificationEmail ? (
          <div className="space-y-4">
            {error && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{notice}</span>
            </div>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setLoading(true);
                  setError('');
                  try {
                    await refreshProfile();
                    onClose();
                  } catch (err) {
                    setError(formatAuthError(err));
                  } finally {
                    setLoading(false);
                  }
                }}
                className="w-full rounded-lg bg-[#FCCD03] hover:bg-[#f0c200] py-2.5 text-sm font-bold text-[#00026E] cursor-pointer disabled:opacity-60"
              >
                {loading ? 'Checking...' : "I've Verified — Continue"}
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={async () => {
                  setError('');
                  try {
                    await resendVerification();
                    setNotice(`Verification link re-sent to ${pendingVerificationEmail}.`);
                  } catch (err) {
                    setError(formatAuthError(err));
                  }
                }}
                className="w-full rounded-lg border border-slate-300 bg-white hover:bg-slate-50 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Resend Verification Email
              </button>
            </div>
          </div>
        ) : (
          <>
            {mode !== 'reset' && (
              <>
                <button
                  type="button"
                  onClick={handleGoogle}
                  disabled={anyLoading}
                  className="w-full flex items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 py-2.5 text-sm font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                  <span>
                    {googleLoading ? (
                      <span className="inline-flex items-center gap-2">
                        <InlineSpinner size="xs" tone="navy" />
                        <span>Connecting to Google...</span>
                      </span>
                    ) : mode === 'signin' ? (
                      'Continue with Google'
                    ) : (
                      'Sign up with Google'
                    )}
                  </span>
                </button>
                <p className="mt-1.5 text-[11px] text-center text-slate-500 leading-relaxed">
                  Customer accounts activate automatically on Google or email sign-up. Staff and Manager roles activate when provisioned by an Admin.
                </p>

                <div className="my-4 flex items-center gap-3">
                  <div className="h-px flex-1 bg-slate-200" />
                  <span className="text-xs font-medium text-slate-400">OR</span>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>
              </>
            )}

            {error && (
              <div className="mb-4 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            {notice && (
              <div className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                {notice}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="MD Salim Bhuiyan"
                      className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-[#00026E]"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                <div className="relative">
                  <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="someone@example.com"
                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:border-[#00026E]"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-600">Password</label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setNotice('');
                          setMode('reset');
                        }}
                        className="text-[11px] font-semibold text-[#00026E] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type={showPwd ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-lg border border-slate-300 pl-9 pr-10 py-2 text-sm focus:border-[#00026E]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label="Toggle password visibility"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={anyLoading}
                className="mti-cta-sheen w-full rounded-lg bg-[#FCCD03] hover:bg-[#f0c200] py-2.5 text-sm font-bold text-[#00026E] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {loading && <InlineSpinner size="sm" tone="navy" />}
                <span>
                  {loading
                    ? 'Processing...'
                    : mode === 'signin'
                      ? 'Sign In'
                      : mode === 'signup'
                        ? 'Sign Up'
                        : 'Send Reset Link'}
                </span>
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-600">
              {mode === 'signin' ? (
                <>
                  {"Don't have an account? "}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setMode('signup');
                    }}
                    className="font-bold text-[#00026E] hover:underline cursor-pointer"
                  >
                    Sign Up
                  </button>
                </>
              ) : (
                <>
                  {'Already have an account? '}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setNotice('');
                      setMode('signin');
                    }}
                    className="font-bold text-[#00026E] hover:underline cursor-pointer"
                  >
                    Sign In
                  </button>
                </>
              )}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
