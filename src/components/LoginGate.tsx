import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import heroMidnightBg from '../assets/images/hero_midnight_esports_1796143565372.jpg';
import {
  AuthApiError,
  loginWithEmail,
  registerWithEmail,
  requestPasswordReset,
  resendOtp,
  resetPasswordWithOtp,
  verifyRegistrationOtp,
} from '../services/authApi';
import { AuthUser } from '../types/auth';
import { CreatorAvatar } from './CreatorAvatar';

type AuthView =
  | 'login'
  | 'register'
  | 'verify_otp'
  | 'forgot_password'
  | 'reset_password';

interface LoginGateProps {
  onAuthenticated: (user: AuthUser) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function validatePasswordClient(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

export function LoginGate({ onAuthenticated }: LoginGateProps) {
  const [view, setView] = useState<AuthView>('login');
  const [bgFailed, setBgFailed] = useState(false);

  // Form fields
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Password visibility
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Status & feedback
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [emailPreviewUrl, setEmailPreviewUrl] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [needsVerifyPromptEmail, setNeedsVerifyPromptEmail] = useState<string | null>(null);

  useEffect(() => {
    if (resendCooldown <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  const switchView = (nextView: AuthView, options?: { keepNotice?: boolean }) => {
    setView(nextView);
    setError(null);
    if (!options?.keepNotice) {
      setNotice(null);
      setEmailPreviewUrl(null);
    }
    setNeedsVerifyPromptEmail(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setNeedsVerifyPromptEmail(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!password) {
      setError('Enter your account password.');
      return;
    }

    setBusy(true);
    try {
      const user = await loginWithEmail({ email: trimmedEmail, password });
      onAuthenticated(user);
    } catch (err) {
      if (err instanceof AuthApiError && err.code === 'EMAIL_NOT_VERIFIED') {
        setNeedsVerifyPromptEmail(err.email || trimmedEmail);
      }
      setError(
        err instanceof Error ? err.message : 'Unable to sign in. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setEmailPreviewUrl(null);

    const trimmedEmail = email.trim().toLowerCase();
    const trimmedName = displayName.trim();

    if (trimmedName.length > 0 && trimmedName.length < 2) {
      setError('Player name must be at least 2 characters.');
      return;
    }
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    const pwdErr = validatePasswordClient(password);
    if (pwdErr) {
      setError(pwdErr);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await registerWithEmail({
        displayName: trimmedName || trimmedEmail.split('@')[0],
        email: trimmedEmail,
        password,
      });
      setEmail(trimmedEmail);
      setOtp('');
      setResendCooldown(30);
      setNotice(res.message);
      setEmailPreviewUrl(res.previewUrl ?? null);
      switchView('verify_otp', { keepNotice: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create account. Please try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Enter the 6-digit OTP code sent to your email.');
      return;
    }

    setBusy(true);
    try {
      const user = await verifyRegistrationOtp({
        email: email.trim().toLowerCase(),
        otp: cleanOtp,
      });
      onAuthenticated(user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Invalid or expired OTP code.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async (purpose: 'register' | 'reset_password') => {
    if (resendCooldown > 0 || busy) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const targetEmail = (needsVerifyPromptEmail || email).trim().toLowerCase();
      const res = await resendOtp({ email: targetEmail, purpose });
      setEmail(targetEmail);
      setResendCooldown(30);
      setNotice(res.message);
      setEmailPreviewUrl(res.previewUrl ?? null);
      if (needsVerifyPromptEmail) {
        setOtp('');
        switchView('verify_otp', { keepNotice: true });
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to resend verification code.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setEmailPreviewUrl(null);

    const trimmedEmail = email.trim().toLowerCase();
    if (!EMAIL_REGEX.test(trimmedEmail)) {
      setError('Enter your registered email address.');
      return;
    }

    setBusy(true);
    try {
      const res = await requestPasswordReset({ email: trimmedEmail });
      setEmail(trimmedEmail);
      setOtp('');
      setNewPassword('');
      setConfirmNewPassword('');
      setResendCooldown(30);
      setNotice(res.message);
      setEmailPreviewUrl(res.previewUrl ?? null);
      switchView('reset_password', { keepNotice: true });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to send password reset OTP.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Enter the 6-digit password reset OTP.');
      return;
    }
    const pwdErr = validatePasswordClient(newPassword);
    if (pwdErr) {
      setError(pwdErr);
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await resetPasswordWithOtp({
        email: email.trim().toLowerCase(),
        otp: cleanOtp,
        newPassword,
      });
      setPassword('');
      setConfirmPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setOtp('');
      setEmailPreviewUrl(null);
      setNotice(res.message);
      switchView('login', { keepNotice: true });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to reset password.'
      );
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full min-h-[46px] rounded-xl bg-[#050918]/90 border border-indigo-400/25 focus:border-cyan-400/75 focus:outline-none px-3.5 text-sm text-white placeholder:text-slate-500 transition-colors';

  return (
    <div className="relative min-h-screen flex flex-col justify-between bg-[#03050b] text-slate-100 overflow-hidden">
      {/* Midnight Navy + Purple + Cyan Atmospheric Backdrop */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        {!bgFailed ? (
          <img
            src={heroMidnightBg}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="w-full h-full object-cover opacity-40"
          />
        ) : (
          <div className="w-full h-full midnight-grid-bg opacity-80" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#04060e]/85 via-[#070d20]/82 to-[#04060e]" />
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[720px] h-[420px] rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-[420px] h-[280px] rounded-full bg-cyan-500/12 blur-[100px]" />
      </div>

      {/* Top Minimal Brand Bar */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <CreatorAvatar size="sm" />
          <span className="font-display text-lg sm:text-2xl font-extrabold tracking-wider text-white truncate">
            REHAN GMR AUTO SENSI
          </span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300/90 tracking-wide whitespace-nowrap shrink-0">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Verified Email Access</span>
        </span>
      </header>

      {/* Main Centered Glassmorphism Auth Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8 sm:py-10">
        <motion.div
          key={view}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-md glass-card rounded-3xl p-6 sm:p-8 space-y-6"
        >
          {/* App Logo & Title */}
          <div className="space-y-3 text-center">
            <div className="flex justify-center">
              <CreatorAvatar size="xl" alt="REHAN GMR AUTO SENSI official logo" />
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-semibold tracking-widest uppercase text-cyan-300">
                REHAN GMR · AUTO SENSI PLATFORM
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide silver-text-gradient [text-wrap:balance]">
                {view === 'login' && 'Player Login'}
                {view === 'register' && 'Create Player Account'}
                {view === 'verify_otp' && 'Verify Email OTP'}
                {view === 'forgot_password' && 'Forgot Password'}
                {view === 'reset_password' && 'Reset Password'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {view === 'login' &&
                  'Sign in with your verified email and password to access the sensitivity generator.'}
                {view === 'register' &&
                  'Register with your email and password. We will send a 6-digit OTP to verify your inbox.'}
                {view === 'verify_otp' && (
                  <>
                    Enter the 6-digit verification code sent to{' '}
                    <span className="text-cyan-200 font-semibold">{email}</span>.
                  </>
                )}
                {view === 'forgot_password' &&
                  'Enter your registered email address to receive a 6-digit password reset code.'}
                {view === 'reset_password' && (
                  <>
                    Enter the 6-digit reset OTP sent to{' '}
                    <span className="text-cyan-200 font-semibold">{email}</span> and
                    choose a new password.
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Login / Sign Up Switcher Tabs */}
          {(view === 'login' || view === 'register') && (
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 p-1 rounded-xl bg-[#050918]/90 border border-indigo-400/25"
            >
              <button
                type="button"
                role="tab"
                aria-selected={view === 'login'}
                onClick={() => switchView('login')}
                className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  view === 'login'
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-[0_0_18px_-4px_rgba(124,58,237,0.7)]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={view === 'register'}
                onClick={() => switchView('register')}
                className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  view === 'register'
                    ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-[0_0_18px_-4px_rgba(124,58,237,0.7)]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Sign Up
              </button>
            </div>
          )}

          {/* Success / Info Notice */}
          {notice && (
            <div
              role="status"
              className="rounded-xl bg-cyan-950/40 border border-cyan-400/40 px-4 py-3 flex items-start gap-2.5 text-xs text-cyan-100"
            >
              <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              <div className="space-y-1.5 min-w-0">
                <p className="leading-relaxed">{notice}</p>
                {emailPreviewUrl && (
                  <a
                    href={emailPreviewUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200 underline"
                  >
                    <span>Open Email Inbox Preview (Read OTP)</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-amber-950/45 border border-amber-500/50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200"
            >
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-2 min-w-0">
                <p className="leading-relaxed">{error}</p>
                {needsVerifyPromptEmail && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleResendOtp('register')}
                    className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Send Verification OTP to {needsVerifyPromptEmail}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* VIEW 1: LOGIN */}
          {view === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="login-email"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@example.com"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-200"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => switchView('forgot_password')}
                    className="text-xs font-semibold text-cyan-300 hover:text-cyan-200 transition-colors cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className={`${inputClass} pl-10 pr-11`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] px-5 py-3 rounded-xl glow-purple-btn text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Signing In...</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Login to App</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* VIEW 2: REGISTER */}
          {view === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="reg-name"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Player Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-name"
                    type="text"
                    autoComplete="name"
                    maxLength={60}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Rehan Pro"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@example.com"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reg-password"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars (letter + number)"
                    className={`${inputClass} pl-10 pr-11`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reg-confirm-password"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className={`${inputClass} pl-10 pr-11`}
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                    }
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] px-5 py-3 rounded-xl glow-cyan-btn text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending Verification OTP...</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    <span>Sign Up &amp; Send Email OTP</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* VIEW 3: VERIFY REGISTRATION OTP */}
          {view === 'verify_otp' && (
            <form onSubmit={handleVerifyOtpSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="reg-otp"
                  className="block text-xs font-semibold text-slate-200 text-center"
                >
                  6-Digit Verification OTP
                </label>
                <input
                  id="reg-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full min-h-[54px] rounded-xl bg-[#050918]/90 border border-cyan-400/40 focus:border-cyan-300 focus:outline-none px-4 text-center font-mono text-2xl font-bold tracking-[0.45em] text-cyan-200 placeholder:text-slate-600"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] px-5 py-3 rounded-xl glow-cyan-btn text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying OTP...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify OTP &amp; Continue</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchView('register')}
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Change Email</span>
                </button>
                <button
                  type="button"
                  disabled={busy || resendCooldown > 0}
                  onClick={() => handleResendOtp('register')}
                  className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {resendCooldown > 0
                      ? `Resend OTP (${resendCooldown}s)`
                      : 'Resend OTP'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* VIEW 4: FORGOT PASSWORD */}
          {view === 'forgot_password' && (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="forgot-email"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="forgot-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="player@example.com"
                    className={`${inputClass} pl-10`}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] px-5 py-3 rounded-xl glow-purple-btn text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending Reset OTP...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Send Password Reset OTP</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => switchView('login')}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white py-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back to Login</span>
              </button>
            </form>
          )}

          {/* VIEW 5: RESET PASSWORD */}
          {view === 'reset_password' && (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="reset-otp"
                  className="block text-xs font-semibold text-slate-200"
                >
                  6-Digit Reset OTP
                </label>
                <input
                  id="reset-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full min-h-[50px] rounded-xl bg-[#050918]/90 border border-cyan-400/40 focus:border-cyan-300 focus:outline-none px-4 text-center font-mono text-xl font-bold tracking-[0.45em] text-cyan-200 placeholder:text-slate-600"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reset-new-password"
                  className="block text-xs font-semibold text-slate-200"
                >
                  New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reset-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 chars (letter + number)"
                    className={`${inputClass} pl-10 pr-11`}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reset-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className={`${inputClass} pl-10 pr-11`}
                  />
                  <button
                    type="button"
                    aria-label={
                      showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                    }
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-cyan-300 cursor-pointer"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[50px] px-5 py-3 rounded-xl glow-cyan-btn text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Resetting Password...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>Reset Password</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => switchView('login')}
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Login</span>
                </button>
                <button
                  type="button"
                  disabled={busy || resendCooldown > 0}
                  onClick={() => handleResendOtp('reset_password')}
                  className="inline-flex items-center gap-1.5 font-semibold text-cyan-300 hover:text-cyan-200 disabled:text-slate-500 cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>
                    {resendCooldown > 0
                      ? `Resend Code (${resendCooldown}s)`
                      : 'Resend Code'}
                  </span>
                </button>
              </div>
            </form>
          )}

          <p className="text-[11px] text-center text-slate-400 pt-1">
            You stay logged in securely until you choose Sign Out.
          </p>
        </motion.div>
      </main>

      <footer className="relative z-10 py-5 text-center text-xs text-slate-400">
        REHAN GMR © 2026
      </footer>
    </div>
  );
}
