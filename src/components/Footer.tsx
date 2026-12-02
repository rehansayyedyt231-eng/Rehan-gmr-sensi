import { CreatorAvatar } from './CreatorAvatar';
import { INSTAGRAM_PROFILE_URL, INSTAGRAM_USERNAME } from './InstagramFollowGate';

interface FooterProps {
  onNavigate: (sectionId: string) => void;
}

const DEVELOPER_WHATSAPP_URL =
  'https://wa.me/919657828565?text=Hello%2C%20I%20want%20a%20website%20or%20app%20developed.';

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="relative border-t border-indigo-400/20 bg-[#03050c]">
      {/* Subtle, Elegant Developer Glass Card */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-6">
        <div className="relative glass-card rounded-2xl border border-indigo-400/20 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 max-w-2xl">
            <CreatorAvatar size="md" alt="REHAN GMR Developer Avatar" />
            <div className="space-y-1.5">
              <h2 className="font-display text-sm font-bold tracking-widest uppercase text-cyan-300">
                DEVELOPER
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Want a website like this or something even better? Need a custom website,
                Android app or any other digital tool? Contact the developer.
              </p>
            </div>
          </div>

          <a
            href={DEVELOPER_WHATSAPP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0a132c] hover:bg-violet-600/25 border border-cyan-400/40 hover:border-cyan-300 text-cyan-200 hover:text-white text-xs font-semibold tracking-wider uppercase inline-flex items-center justify-center transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            CONTACT DEVELOPER
          </a>
        </div>
      </div>

      {/* Bottom Copyright & Navigation Row */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 border-t border-indigo-400/10 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <CreatorAvatar size="xs" alt="REHAN GMR Avatar" />
          <p className="text-sm font-medium text-slate-300 tracking-wide">
            REHAN GMR © 2026
          </p>
          <span className="text-slate-600" aria-hidden="true">·</span>
          <a
            href={INSTAGRAM_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-cyan-300 hover:text-white transition-colors"
          >
            {INSTAGRAM_USERNAME}
          </a>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-slate-400">
          <button
            type="button"
            onClick={() => onNavigate('generator')}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Generator
          </button>
          <button
            type="button"
            onClick={() => onNavigate('directory')}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            All Phones
          </button>
          <button
            type="button"
            onClick={() => onNavigate('premium-sensi')}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Premium Sensi
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Admin Panel
          </button>
          <button
            type="button"
            onClick={() => onNavigate('user-profile')}
            className="hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            Profile
          </button>
        </div>
      </div>
    </footer>
  );
}
