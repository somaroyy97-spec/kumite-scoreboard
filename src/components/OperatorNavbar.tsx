import React from 'react';
import { ExternalLink, Menu, Monitor, WifiOff } from 'lucide-react';
import type { PWAState } from '../hooks/usePWA';
import { KumiteMark } from './KumiteLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface OperatorNavbarProps {
  matchNumber: number;
  bracketRoundLabel: string | null;
  pwa: PWAState;
  popupBlocked: boolean;
  isDrawerOpen: boolean;
  menuButtonRef: React.RefObject<HTMLButtonElement | null>;
  onOpenDisplay: () => void;
  onOpenDrawer: () => void;
}

export const OperatorNavbar: React.FC<OperatorNavbarProps> = ({
  matchNumber,
  bracketRoundLabel,
  pwa,
  popupBlocked,
  isDrawerOpen,
  menuButtonRef,
  onOpenDisplay,
  onOpenDrawer,
}) => {
  return (
    <header className="pointer-events-none sticky top-0 z-30 w-full px-capsule-safe pb-2 pt-capsule-safe">
      <nav
        aria-label="Operator controls"
        data-testid="operator-capsule"
        className="glass-capsule pointer-events-auto mx-auto flex h-14 max-w-[1120px] items-center justify-between gap-2 rounded-full pl-3 pr-1.5 sm:gap-3 sm:pl-4 sm:pr-2"
      >
        {/* Left: KUMITE icon, wordmark, and match number on sm+ (mobile shows match number near the clock) */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="flex shrink-0 items-center gap-2">
            <KumiteMark className="h-7 w-7 shrink-0 rounded-full" />
            <span className="font-scoreboard text-xl font-bold tracking-[0.09em] text-[#F4F6F9] whitespace-nowrap sm:text-2xl sm:tracking-[0.11em]">
              KUMITE
            </span>
          </div>
          <span className="hidden shrink-0 text-white/25 sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden min-w-0 truncate text-sm font-medium text-[#CBD5E1] tabular-nums whitespace-nowrap sm:inline">
            Match #{matchNumber}
            {bracketRoundLabel ? ` · ${bracketRoundLabel}` : ''}
          </span>
        </div>

        {/* Right: Offline indicator + Install App (md+) + rounded Open Display + rounded Hamburger */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {!pwa.isOnline && (
            <span
              role="status"
              className="flex items-center gap-1 pr-1 text-xs font-medium text-[#F59E0B] whitespace-nowrap"
              title="Offline — running from local cache"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Offline</span>
            </span>
          )}

          <PWAInstallButton pwa={pwa} variant="capsule" />

          {popupBlocked ? (
            <a
              href="/display"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open Display"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-0 text-sm font-medium text-[#F4F6F9] transition-colors hover:border-white/25 hover:bg-white/[0.15] whitespace-nowrap sm:px-4"
              title="Popup was blocked — open Spectator Display in a new tab"
            >
              <ExternalLink className="h-4 w-4 shrink-0 text-[#93C5FD]" aria-hidden="true" />
              <span className="hidden sm:inline">Open Display</span>
            </a>
          ) : (
            <button
              type="button"
              onClick={onOpenDisplay}
              aria-label="Open Display"
              className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center gap-2 rounded-full border border-white/12 bg-white/[0.06] px-0 text-sm font-medium text-[#F3F5F8] transition-colors hover:border-white/24 hover:bg-white/[0.13] whitespace-nowrap sm:px-4"
              title="Open Spectator Display window (move to a second monitor or projector on this device)"
            >
              <Monitor className="h-4 w-4 shrink-0 text-[#CBD5E1]" aria-hidden="true" />
              <span className="hidden sm:inline">Open Display</span>
            </button>
          )}

          <button
            ref={menuButtonRef}
            type="button"
            onClick={onOpenDrawer}
            aria-label="Open menu"
            aria-expanded={isDrawerOpen}
            aria-controls="kumite-operator-drawer"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-[#F3F5F8] transition-colors hover:border-white/24 hover:bg-white/[0.13]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </nav>
    </header>
  );
};
