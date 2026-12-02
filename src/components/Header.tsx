import { useState } from 'react';
import { LogOut, Menu, X } from 'lucide-react';
import { CreatorAvatar } from './CreatorAvatar';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderProps {
  onNavigate: (sectionId: string) => void;
  onSignOut: () => void;
}

export function Header({ onNavigate, onSignOut }: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLinkClick = (sectionId: string) => {
    setMobileMenuOpen(false);
    onNavigate(sectionId);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#040712]/88 backdrop-blur-xl border-b border-indigo-400/20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand mark with exact REHAN GMR avatar */}
        <a
          href="#generator"
          onClick={(e) => {
            e.preventDefault();
            handleLinkClick('generator');
          }}
          className="inline-flex items-center gap-2.5 font-display text-lg sm:text-2xl font-extrabold tracking-wider text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-cyan-400 rounded"
        >
          <CreatorAvatar size="xs" />
          <span>REHAN GMR AUTO SENSI</span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300"
        >
          <a
            href="#generator"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('generator');
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-cyan-400"
          >
            Generator
          </a>
          <a
            href="#directory"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('directory');
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-cyan-400"
          >
            All Phones
          </a>
          <a
            href="#premium-sensi"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('premium-sensi');
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-cyan-400"
          >
            Premium Sensi
          </a>
          <a
            href="#admin"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('admin');
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-cyan-400"
          >
            Admin Panel
          </a>
          <a
            href="#user-profile"
            onClick={(e) => {
              e.preventDefault();
              handleLinkClick('user-profile');
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-cyan-400"
          >
            Profile
          </a>
        </nav>

        {/* Zone 3: Primary sign out action + install app + mobile drawer trigger */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:inline-flex">
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="hidden sm:inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl glow-purple-btn text-white text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-xl border border-indigo-400/25 bg-[#091026] text-slate-200 hover:text-white hover:border-cyan-400/60 transition-colors cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden border-t border-indigo-400/20 bg-[#070c1e]/95 backdrop-blur-xl px-4 py-3 flex flex-col gap-1"
        >
          <button
            type="button"
            onClick={() => handleLinkClick('generator')}
            className="text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium text-slate-200 hover:bg-indigo-950/60 hover:text-white cursor-pointer"
          >
            Generator
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('directory')}
            className="text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium text-slate-200 hover:bg-indigo-950/60 hover:text-white cursor-pointer"
          >
            All Phones
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('premium-sensi')}
            className="text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium text-slate-200 hover:bg-indigo-950/60 hover:text-white cursor-pointer"
          >
            Premium Sensi
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('admin')}
            className="text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium text-slate-200 hover:bg-indigo-950/60 hover:text-white cursor-pointer"
          >
            Admin Panel
          </button>
          <button
            type="button"
            onClick={() => handleLinkClick('user-profile')}
            className="text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-medium text-slate-200 hover:bg-indigo-950/60 hover:text-white cursor-pointer"
          >
            Profile
          </button>
          <div className="px-3 py-1.5">
            <PWAInstallButton />
          </div>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onSignOut();
            }}
            className="text-left px-3 py-3 min-h-[44px] rounded-lg text-sm font-semibold text-cyan-300 hover:bg-indigo-950/60 hover:text-white cursor-pointer inline-flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </nav>
      )}
    </header>
  );
}
