import { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import heroMidnightBg from '../assets/images/hero_midnight_esports_1796143565372.jpg';
import { AuthUser } from '../types/auth';
import { CreatorAvatar } from './CreatorAvatar';

export const INSTAGRAM_USERNAME = '@rehangmr.91';
export const INSTAGRAM_PROFILE_URL =
  'https://www.instagram.com/rehangmr.91?knvt=eXZkdjVzMGw2a21r';

interface InstagramFollowGateProps {
  user: AuthUser;
  onUnlock: () => void;
  onSignOut: () => void;
}

function InstagramGlyph({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export function InstagramFollowGate({
  user,
  onUnlock,
  onSignOut,
}: InstagramFollowGateProps) {
  const [hasOpenedInstagram, setHasOpenedInstagram] = useState(false);
  const [reminderMessage, setReminderMessage] = useState<string | null>(null);
  const [bgFailed, setBgFailed] = useState(false);

  const handleFollowClick = () => {
    setHasOpenedInstagram(true);
    setReminderMessage(null);
  };

  const handleContinue = () => {
    if (!hasOpenedInstagram) {
      setReminderMessage(
        `Please tap "Follow ${INSTAGRAM_USERNAME} on Instagram" first, then tap Continue to unlock.`
      );
      return;
    }
    onUnlock();
  };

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
            className="w-full h-full object-cover opacity-35"
          />
        ) : (
          <div className="w-full h-full midnight-grid-bg opacity-80" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#04060e]/85 via-[#070d20]/85 to-[#04060e]" />
        <div className="absolute -top-36 left-1/2 -translate-x-1/2 w-[680px] h-[380px] rounded-full bg-violet-600/20 blur-[120px]" />
        <div className="absolute bottom-0 right-1/4 w-[380px] h-[260px] rounded-full bg-cyan-500/12 blur-[100px]" />
      </div>

      {/* Top Brand + Account Header */}
      <header className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <CreatorAvatar size="sm" />
          <span className="font-display text-lg sm:text-2xl font-extrabold tracking-wider text-white truncate">
            REHAN GMR AUTO SENSI
          </span>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-[#0a122a]/90 hover:bg-violet-600/25 border border-indigo-400/30 hover:border-cyan-400/60 text-xs font-semibold text-slate-200 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <LogOut className="w-3.5 h-3.5 text-cyan-300" />
          <span>Sign Out</span>
        </button>
      </header>

      {/* Main Follow Gate Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-lg glass-card rounded-3xl p-6 sm:p-8 space-y-6"
        >
          {/* Creator Avatar + Heading */}
          <div className="flex flex-col items-center text-center space-y-3">
            <CreatorAvatar size="xl" alt="REHAN GMR @rehangmr.91 Instagram Avatar" />

            <div className="space-y-1.5">
              <p className="text-xs font-semibold tracking-widest uppercase text-cyan-300">
                Follow Gate · Official Instagram {INSTAGRAM_USERNAME}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-wide text-white [text-wrap:balance]">
                Follow {INSTAGRAM_USERNAME} to Unlock
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-md mx-auto">
                Signed in as{' '}
                <span className="text-cyan-200 font-medium">{user.email}</span>. Follow
                the official Instagram page below to unlock the REHAN GMR AUTO SENSI
                generator.
              </p>
            </div>
          </div>

          {/* Official Instagram Profile Card */}
          <a
            href={INSTAGRAM_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleFollowClick}
            className="relative flex items-center justify-between gap-3 rounded-2xl bg-[#060c1f]/90 hover:bg-[#0b1536] border border-indigo-400/25 hover:border-cyan-400/60 px-4 py-3.5 transition-colors group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-violet-600 via-fuchsia-500 to-cyan-400 p-[2px] shrink-0">
                <div className="w-full h-full rounded-[10px] bg-[#060c1f] flex items-center justify-center text-cyan-300">
                  <InstagramGlyph className="w-5 h-5" />
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white truncate">
                  {INSTAGRAM_USERNAME}
                </p>
                <p className="text-[11px] text-cyan-300/90 truncate">
                  {INSTAGRAM_PROFILE_URL}
                </p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-slate-400 group-hover:text-cyan-300 shrink-0 transition-colors" />
          </a>

          {/* Follow Instructions */}
          <div className="relative rounded-2xl bg-[#050918]/80 border border-indigo-400/15 p-4 space-y-2.5 text-xs text-slate-300">
            <p className="text-[11px] font-semibold tracking-widest uppercase text-cyan-300">
              Follow Instructions
            </p>
            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-violet-600/30 border border-violet-400/40 text-violet-200 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span>
                Tap <strong className="text-white">Follow on Instagram</strong> below to
                open <strong className="text-cyan-300">{INSTAGRAM_USERNAME}</strong>.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-violet-600/30 border border-violet-400/40 text-violet-200 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span>
                Tap <strong className="text-white">Follow</strong> on{' '}
                <strong className="text-cyan-300">{INSTAGRAM_USERNAME}</strong> in the
                Instagram app or browser.
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <span>
                Return to this page and tap{' '}
                <strong className="text-white">I Followed {INSTAGRAM_USERNAME}</strong> to
                enter the generator.
              </span>
            </div>
          </div>

          {reminderMessage && (
            <div
              role="alert"
              className="rounded-xl bg-amber-950/45 border border-amber-500/50 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-200"
            >
              <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>{reminderMessage}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-3">
            <a
              href={INSTAGRAM_PROFILE_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleFollowClick}
              className="w-full min-h-[52px] px-5 py-3.5 rounded-xl glow-purple-btn text-white font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2.5 transition-all"
            >
              <InstagramGlyph className="w-5 h-5 shrink-0" />
              <span>Follow {INSTAGRAM_USERNAME} on Instagram</span>
              <ExternalLink className="w-4 h-4 shrink-0 opacity-85" />
            </a>

            <button
              type="button"
              onClick={handleContinue}
              className={`w-full min-h-[48px] px-5 py-3 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                hasOpenedInstagram
                  ? 'bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/60 text-cyan-100 shadow-[0_0_24px_-6px_rgba(34,211,238,0.55)]'
                  : 'bg-[#091128] hover:bg-[#0e193a] border border-indigo-400/25 text-slate-300'
              }`}
            >
              {hasOpenedInstagram ? (
                <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-violet-300 shrink-0" />
              )}
              <span>I Followed {INSTAGRAM_USERNAME} — Unlock Generator</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </motion.div>
      </main>

      <footer className="relative z-10 py-5 text-center text-xs text-slate-400">
        REHAN GMR © 2026 · {INSTAGRAM_USERNAME}
      </footer>
    </div>
  );
}
