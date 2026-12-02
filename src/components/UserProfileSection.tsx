import {
  Clock,
  Crown,
  ExternalLink,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { AuthUser } from '../types/auth';
import { PremiumPaymentRequest, PremiumUserEntitlement } from '../types/preset';
import { CreatorAvatar } from './CreatorAvatar';
import { INSTAGRAM_PROFILE_URL, INSTAGRAM_USERNAME } from './InstagramFollowGate';

interface UserProfileSectionProps {
  user: AuthUser;
  isVerifiedAdmin: boolean;
  entitlement: PremiumUserEntitlement | null;
  latestPayment: PremiumPaymentRequest | null;
  onSignOut: () => void;
}

export function UserProfileSection({
  user,
  isVerifiedAdmin,
  entitlement,
  latestPayment,
  onSignOut,
}: UserProfileSectionProps) {
  const initials = (user.displayName || user.email || 'RG')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isPremium = entitlement?.status === 'active';

  return (
    <section
      id="user-profile"
      aria-labelledby="user-profile-heading"
      className="relative py-12 border-t border-indigo-400/15 bg-[#050816]"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative glass-card rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">

          {/* Official Creator Avatar + Signed-In Player Details */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
            <div className="flex items-center gap-4 shrink-0">
              <CreatorAvatar size="xl" />
              <div className="sm:hidden">
                <p className="text-[11px] font-semibold tracking-widest uppercase text-cyan-300">
                  Official Creator
                </p>
                <p className="font-display text-lg font-bold text-white">
                  REHAN GMR AUTO SENSI
                </p>
              </div>
            </div>

            <div className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold tracking-widest uppercase text-cyan-300">
                  User Profile &amp; Official Creator
                </p>
              </div>

              <div className="flex items-center gap-3 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Google account avatar'}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full border border-cyan-400/40 object-cover shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-violet-600 to-indigo-700 border border-cyan-400/40 flex items-center justify-center font-display text-sm font-bold text-white shrink-0">
                    {initials}
                  </div>
                )}
                <h2
                  id="user-profile-heading"
                  className="font-display text-2xl sm:text-3xl font-bold text-white truncate"
                >
                  {user.displayName || 'Verified Player'}
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Mail className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-cyan-300">
                  {isVerifiedAdmin ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Verified Admin Account</span>
                    </>
                  ) : (
                    <>
                      <UserIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Verified Email Session</span>
                    </>
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    isPremium
                      ? 'text-cyan-300'
                      : latestPayment?.status === 'pending'
                        ? 'text-amber-300'
                        : latestPayment?.status === 'rejected'
                          ? 'text-rose-300'
                          : 'text-slate-300'
                  }`}
                >
                  {isPremium ? (
                    <>
                      <Crown className="w-3.5 h-3.5 shrink-0" />
                      <span>VIP Premium Active</span>
                    </>
                  ) : latestPayment?.status === 'pending' ? (
                    <>
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>Payment Pending Verification</span>
                    </>
                  ) : latestPayment?.status === 'rejected' ? (
                    <>
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Payment Rejected</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Standard Access</span>
                    </>
                  )}
                </span>
                <span aria-hidden="true">·</span>
                <a
                  href={INSTAGRAM_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-violet-300 hover:text-cyan-300 transition-colors"
                >
                  <span>Instagram: {INSTAGRAM_USERNAME}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0a122a] hover:bg-violet-600/25 border border-indigo-400/30 hover:border-cyan-400/60 text-slate-100 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start lg:self-auto"
          >
            <LogOut className="w-4 h-4 text-cyan-300" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </section>
  );
}
