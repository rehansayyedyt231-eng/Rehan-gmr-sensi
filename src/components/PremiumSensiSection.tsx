import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Lock,
  Maximize2,
  QrCode,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { submitPremiumPaymentRequest } from '../services/presetStorage';
import { AuthUser } from '../types/auth';
import {
  PAYMENT_CONSTANTS,
  PremiumPaymentRequest,
  PremiumUserEntitlement,
  StorageBackendMode,
} from '../types/preset';

interface PremiumSensiSectionProps {
  currentUser: AuthUser;
  mode: StorageBackendMode;
  userPayments: PremiumPaymentRequest[];
  entitlement: PremiumUserEntitlement | null;
  onPaymentSubmitted: () => void;
}

const OFFICIAL_FAM_QR_IMAGE_SRC =
  '/assets/aistudio/Screenshot_2026-12-01-22-47-35-53_ba41e9a642e6e0e2b03656bfbbffd6e4_5bc94f72.jpg';

export function PremiumSensiSection({
  currentUser,
  mode,
  userPayments,
  entitlement,
  onPaymentSubmitted,
}: PremiumSensiSectionProps) {
  const [showFullQrModal, setShowFullQrModal] = useState(false);
  const [upiCopied, setUpiCopied] = useState(false);
  const [utrInput, setUtrInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formFeedback, setFormFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [vipCopied, setVipCopied] = useState(false);

  const isPremiumUnlocked = entitlement?.status === 'active';
  const latestPayment = userPayments[0] ?? null;
  const hasPendingPayment = userPayments.some((p) => p.status === 'pending');

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(PAYMENT_CONSTANTS.UPI_ID);
      setUpiCopied(true);
      window.setTimeout(() => setUpiCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = PAYMENT_CONSTANTS.UPI_ID;
      textarea.className = 'fixed opacity-0 pointer-events-none';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setUpiCopied(true);
      window.setTimeout(() => setUpiCopied(false), 2200);
    }
  };

  const handleSubmitUtr = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);

    if (isPremiumUnlocked) {
      setFormFeedback({
        type: 'error',
        message: 'Your account already has active VIP Premium access.',
      });
      return;
    }

    if (hasPendingPayment) {
      setFormFeedback({
        type: 'error',
        message:
          'You already have a payment Pending Verification. Duplicate submissions are disabled.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPremiumPaymentRequest({
        uid: currentUser.uid,
        userEmail: currentUser.email || '',
        userName: currentUser.displayName || 'REHAN GMR Player',
        utr: utrInput,
        amount: PAYMENT_CONSTANTS.DEFAULT_AMOUNT,
        useCloud: mode === 'firebase',
      });
      setUtrInput('');
      setFormFeedback({
        type: 'success',
        message: `UTR ${res.entry.utr} submitted. Status: Pending Verification. Premium unlocks after Admin approval.`,
      });
      onPaymentSubmitted();
    } catch (err) {
      setFormFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Unable to submit UTR right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyVipConfig = async () => {
    const vipText = [
      'REHAN GMR VIP PREMIUM CALIBRATION',
      '--------------------------------',
      'General: 198 | Red Dot: 0 | 2X Scope: 192',
      '4X Scope: 189 | Sniper Scope: 196 | Free Look: 195',
      'Pro Drag Speed: Fast upward J-drag from lower-right quadrant',
      'Touch Sampling Sync: Match DPI +20 over standard preset for 120Hz panels',
    ].join('\n');
    try {
      await navigator.clipboard.writeText(vipText);
      setVipCopied(true);
      window.setTimeout(() => setVipCopied(false), 2200);
    } catch {
      setVipCopied(false);
    }
  };

  return (
    <section
      id="premium-sensi"
      aria-labelledby="premium-sensi-heading"
      className="relative py-12 sm:py-16 border-b border-indigo-500/20 bg-[#040712] overflow-hidden"
    >
      {/* Subtle midnight navy, electric purple & cyan ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(124,58,237,0.18),transparent_60%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-1/4 w-[420px] h-[260px] rounded-full bg-cyan-500/10 blur-[110px]"
      />

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="relative glass-card rounded-2xl border border-cyan-400/30 p-6 sm:p-8 lg:p-10 shadow-[0_0_50px_-18px_rgba(34,211,238,0.28)] overflow-hidden space-y-8"
        >
          {/* Subtle top edge cyan-to-purple shimmer */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/80 to-transparent"
          />

          {/* Section Heading */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <p className="text-xs font-semibold tracking-widest uppercase text-cyan-300">
                VIP Custom Calibration · Direct UPI QR Payment
              </p>
              <h2
                id="premium-sensi-heading"
                className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-wide silver-text-gradient [text-wrap:balance]"
              >
                BUY PREMIUM SENSI
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Get VIP Pro Headshot Calibration &amp; Custom Sensitivity Settings. Scan the
                official Fam UPI QR code, submit your UTR reference number, and unlock
                automatically once Admin verifies your payment.
              </p>
            </div>

            {/* Current Payment / Premium Status Readout */}
            <div className="glass-subcard relative rounded-xl px-4 py-3 shrink-0 self-start lg:self-auto">
              <p className="text-[11px] font-medium text-slate-400">Account Access Status</p>
              {isPremiumUnlocked ? (
                <p className="mt-0.5 text-sm font-bold text-cyan-300 inline-flex items-center gap-1.5">
                  <Crown className="w-4 h-4 shrink-0" />
                  <span>VIP Premium Unlocked</span>
                </p>
              ) : hasPendingPayment ? (
                <p className="mt-0.5 text-sm font-bold text-amber-300 inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span>Pending Verification</span>
                </p>
              ) : latestPayment?.status === 'rejected' ? (
                <p className="mt-0.5 text-sm font-bold text-rose-300 inline-flex items-center gap-1.5">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>Previous UTR Rejected</span>
                </p>
              ) : (
                <p className="mt-0.5 text-sm font-bold text-slate-200 inline-flex items-center gap-1.5">
                  <Lock className="w-4 h-4 text-violet-300 shrink-0" />
                  <span>Locked · Manual QR Verification</span>
                </p>
              )}
            </div>
          </div>

          {/* Unlocked VIP Vault vs QR Payment Grid */}
          {isPremiumUnlocked ? (
            <div className="relative glass-subcard rounded-2xl border border-cyan-400/40 p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-indigo-400/20">
                <div className="space-y-1">
                  <p className="text-xs font-semibold tracking-widest uppercase text-cyan-300 inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verified &amp; Approved · UTR {entitlement?.utr}</span>
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl font-bold text-white">
                    REHAN GMR VIP Pro Headshot Vault
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleCopyVipConfig}
                  className="min-h-[44px] px-4 py-2 rounded-xl glow-cyan-btn text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {vipCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{vipCopied ? 'Copied VIP Settings' : 'Copy VIP Pro Config'}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  {
                    title: 'Pro Drag Calibration',
                    value: '198 General · 0 Red Dot',
                    detail: 'Micro-flick curve tuned for close & mid-range headshots.',
                  },
                  {
                    title: 'VIP Scope Stability',
                    value: '192 2X · 189 4X · 196 Sniper',
                    detail: 'Balanced recoil lock with high-speed scope tracking.',
                  },
                  {
                    title: 'Pro Fire HUD Tuning',
                    value: '195 Free Look · +20 Hz DPI',
                    detail: 'Clean upward J-drag timing for 60Hz, 90Hz & 120Hz displays.',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="relative rounded-xl bg-[#050918]/85 border border-indigo-400/25 p-4 space-y-1.5"
                  >
                    <p className="text-xs font-semibold text-cyan-300">{item.title}</p>
                    <p className="font-mono text-sm font-bold text-white">{item.value}</p>
                    <p className="text-xs text-slate-300 leading-relaxed">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
              {/* Left: Premium Fam UPI QR Payment Card */}
              <div className="lg:col-span-5 relative glass-subcard rounded-2xl border border-cyan-400/30 p-5 sm:p-6 flex flex-col items-center justify-between gap-5 text-center">
                <div className="space-y-1">
                  <p className="text-xs font-semibold tracking-widest uppercase text-cyan-300 inline-flex items-center gap-1.5">
                    <QrCode className="w-3.5 h-3.5" />
                    <span>SCAN &amp; PAY VIA FAM / UPI</span>
                  </p>
                  <h3 className="font-display text-2xl font-bold text-white">
                    Official FamPay QR Code
                  </h3>
                </div>

                {/* Official Uploaded FamPay QR Frame (exact unmodified screenshot) */}
                <div className="w-full max-w-[260px] sm:max-w-[280px] space-y-2.5 flex flex-col items-center">
                  <div className="w-full rounded-2xl bg-[#f6f3ee] p-2 shadow-[0_0_32px_-8px_rgba(34,211,238,0.45)] border-2 border-cyan-400/60 overflow-hidden">
                    <div className="fam-qr-crop rounded-xl">
                      <img
                        src={OFFICIAL_FAM_QR_IMAGE_SRC}
                        alt={`Official FamPay UPI QR code for ${PAYMENT_CONSTANTS.UPI_ID}`}
                        referrerPolicy="no-referrer"
                        className="fam-qr-crop-img select-none"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowFullQrModal(true)}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-[#091229] hover:bg-violet-600/25 border border-indigo-400/30 hover:border-cyan-400/50 text-[11px] font-medium text-cyan-200 hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>View Full QR Screenshot</span>
                  </button>
                </div>

                {/* UPI ID & Copy Button */}
                <div className="w-full space-y-2.5">
                  <div className="rounded-xl bg-[#040714] border border-indigo-400/30 px-3.5 py-2.5 flex items-center justify-between gap-2">
                    <div className="text-left min-w-0">
                      <span className="block text-[11px] text-slate-400">UPI ID</span>
                      <span className="font-mono text-sm font-bold text-white truncate block">
                        {PAYMENT_CONSTANTS.UPI_ID}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        upiCopied
                          ? 'bg-emerald-600 text-white'
                          : 'bg-violet-600/30 hover:bg-violet-600/50 border border-cyan-400/40 text-cyan-200 hover:text-white'
                      }`}
                    >
                      {upiCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy UPI ID</span>
                        </>
                      )}
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-400">
                    Payee: <span className="text-slate-200 font-medium">REHAN GMR</span> ·
                    Works with FamApp, GPay, PhonePe, Paytm &amp; BHIM
                  </p>
                </div>
              </div>

              {/* Right: SCAN & PAY Instructions + UTR Submission + Verification Status */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-5">
                {/* SCAN & PAY Instructions Card */}
                <div className="relative glass-subcard rounded-2xl border border-indigo-400/25 p-5 sm:p-6 space-y-3">
                  <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                    SCAN &amp; PAY Instructions
                  </h3>
                  <ol className="space-y-2.5 text-xs sm:text-sm text-slate-300">
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-violet-600/35 border border-violet-400/45 text-violet-200 font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span>
                        Scan the QR code on the left or copy UPI ID{' '}
                        <code className="font-mono text-cyan-300 font-semibold">
                          {PAYMENT_CONSTANTS.UPI_ID}
                        </code>{' '}
                        in FamApp, Google Pay, PhonePe, or Paytm.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-violet-600/35 border border-violet-400/45 text-violet-200 font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span>
                        Complete your UPI payment and copy the{' '}
                        <strong className="text-white">UTR / Reference Number</strong> from
                        your payment receipt.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span>
                        Enter your UTR number below. Your status will show{' '}
                        <strong className="text-amber-300">Pending Verification</strong>{' '}
                        until Admin manually approves and unlocks Premium.
                      </span>
                    </li>
                  </ol>
                </div>

                {/* UTR Verification Form & Live Payment Status Card */}
                <div className="relative glass-subcard rounded-2xl border border-indigo-400/25 p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-white">
                      Submit UTR / Reference Number
                    </h3>
                  </div>

                  {/* Latest Payment Status Banner */}
                  {latestPayment && (
                    <div
                      role="status"
                      className={`relative rounded-xl p-4 border space-y-1.5 ${
                        latestPayment.status === 'pending'
                          ? 'bg-amber-950/35 border-amber-400/45 text-amber-100'
                          : latestPayment.status === 'rejected'
                            ? 'bg-rose-950/35 border-rose-400/45 text-rose-100'
                            : 'bg-cyan-950/35 border-cyan-400/45 text-cyan-100'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5">
                          {latestPayment.status === 'pending' ? (
                            <>
                              <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                              <span>Payment Status: Pending Verification</span>
                            </>
                          ) : latestPayment.status === 'rejected' ? (
                            <>
                              <XCircle className="w-4 h-4 text-rose-300 shrink-0" />
                              <span>Payment Status: Rejected</span>
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0" />
                              <span>Payment Status: Approved</span>
                            </>
                          )}
                        </span>
                        <span className="font-mono text-xs tabular-nums opacity-90">
                          UTR: {latestPayment.utr}
                        </span>
                      </div>
                      <p className="text-xs opacity-90 leading-relaxed">
                        {latestPayment.status === 'pending'
                          ? 'Your UTR has been received and queued for manual Admin review. Premium will unlock automatically once approved.'
                          : latestPayment.status === 'rejected'
                            ? `Reason: ${latestPayment.reviewNote || 'UTR could not be verified.'} You may submit a valid UTR below.`
                            : 'Your payment has been approved by Admin.'}
                      </p>
                    </div>
                  )}

                  <form onSubmit={handleSubmitUtr} className="space-y-3">
                    <div>
                      <label
                        htmlFor="premium-utr-input"
                        className="block text-xs font-medium text-slate-300 mb-1.5"
                      >
                        UTR / Transaction Reference Number (6–32 alphanumeric characters)
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          id="premium-utr-input"
                          type="text"
                          required
                          minLength={PAYMENT_CONSTANTS.MIN_UTR_LEN}
                          maxLength={PAYMENT_CONSTANTS.MAX_UTR_LEN}
                          disabled={submitting || hasPendingPayment}
                          value={utrInput}
                          onChange={(e) => {
                            setUtrInput(e.target.value.toUpperCase());
                            if (formFeedback) setFormFeedback(null);
                          }}
                          placeholder="e.g. 432198765432"
                          className="flex-1 min-h-[46px] px-3.5 py-2 rounded-xl bg-[#040714] border border-indigo-400/30 text-sm font-mono uppercase tracking-wider text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 disabled:opacity-50"
                        />
                        <button
                          type="submit"
                          disabled={submitting || hasPendingPayment || !utrInput.trim()}
                          className="min-h-[46px] px-5 py-2.5 rounded-xl glow-purple-btn disabled:opacity-45 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>
                            {submitting
                              ? 'Submitting...'
                              : hasPendingPayment
                                ? 'Pending Verification'
                                : 'Submit UTR for Verification'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {formFeedback && (
                      <div
                        role="alert"
                        className={`rounded-xl px-3.5 py-2.5 border flex items-start gap-2 text-xs ${
                          formFeedback.type === 'success'
                            ? 'bg-cyan-950/35 border-cyan-400/45 text-cyan-100'
                            : 'bg-amber-950/40 border-amber-500/50 text-amber-200'
                        }`}
                      >
                        {formFeedback.type === 'success' ? (
                          <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                        )}
                        <span>{formFeedback.message}</span>
                      </div>
                    )}
                  </form>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </div>

      {showFullQrModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="full-qr-modal-title"
          className="fixed inset-0 z-50 bg-[#02040b]/85 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setShowFullQrModal(false)}
        >
          <div
            className="relative w-full max-w-sm glass-card rounded-2xl border border-cyan-400/40 p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <p
                id="full-qr-modal-title"
                className="text-xs font-semibold tracking-wider uppercase text-cyan-300"
              >
                Official FamPay QR · {PAYMENT_CONSTANTS.UPI_ID}
              </p>
              <button
                type="button"
                onClick={() => setShowFullQrModal(false)}
                aria-label="Close full QR screenshot"
                className="w-8 h-8 rounded-lg bg-[#091229] hover:bg-violet-600/30 border border-indigo-400/30 text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden border border-indigo-400/25 bg-[#040714] max-h-[75vh] flex items-center justify-center">
              <img
                src={OFFICIAL_FAM_QR_IMAGE_SRC}
                alt={`Full FamPay UPI QR screenshot for ${PAYMENT_CONSTANTS.UPI_ID}`}
                referrerPolicy="no-referrer"
                className="w-full h-auto max-h-[75vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
