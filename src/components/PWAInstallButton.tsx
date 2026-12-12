import React, { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import type { PWAState } from '../hooks/usePWA';

interface PWAInstallButtonProps {
  pwa: PWAState;
  variant: 'capsule' | 'settings';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ pwa, variant }) => {
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  useEffect(() => {
    if (!showIOSGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setShowIOSGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [showIOSGuide]);

  // Suppress install UI automatically when running in standalone PWA mode
  if (pwa.isInstalled) {
    return null;
  }

  const iosGuideModal = showIOSGuide ? (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kumite-ios-install-title"
        className="glass-panel w-full max-w-sm rounded-2xl p-5 text-left"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 id="kumite-ios-install-title" className="text-base font-semibold text-[#F4F6F9]">
            Install on iPhone / iPad
          </h3>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            aria-label="Close iOS install instructions"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-[#F3F5F8] hover:bg-white/[0.14]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <ol className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#CBD5E1]">
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">
              1
            </span>
            <span>
              Tap the <strong className="text-white">Share</strong>{' '}
              <Share className="inline h-3.5 w-3.5 text-[#93C5FD]" aria-hidden="true" /> button in the Safari toolbar.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-white">
              2
            </span>
            <span>
              Scroll down and tap <strong className="text-white">Add to Home Screen</strong>, then tap <strong className="text-white">Add</strong>.
            </span>
          </li>
        </ol>
        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-[#F3F5F8] px-4 py-2 text-sm font-semibold text-[#101216] hover:bg-white"
        >
          Got it
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'capsule') {
    if (pwa.isInstallable) {
      return (
        <button
          type="button"
          data-testid="pwa-install-capsule-btn"
          onClick={() => {
            void pwa.install();
          }}
          aria-label="Install App"
          className="hidden min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#60A5FA]/30 bg-[#1D5ED1]/25 px-3.5 text-xs font-semibold text-[#DBEAFE] transition-colors hover:border-[#60A5FA]/50 hover:bg-[#1D5ED1]/40 whitespace-nowrap md:inline-flex"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Install App</span>
        </button>
      );
    }

    if (pwa.isIOS) {
      return (
        <>
          <button
            type="button"
            data-testid="pwa-install-ios-capsule-btn"
            onClick={() => setShowIOSGuide(true)}
            aria-label="Install on iOS"
            className="hidden min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-3.5 text-xs font-medium text-[#E5E9F0] transition-colors hover:bg-white/[0.14] whitespace-nowrap md:inline-flex"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Install on iOS</span>
          </button>
          {iosGuideModal}
        </>
      );
    }

    return null;
  }

  // Settings variant (always accessible on both mobile and desktop when not standalone)
  return (
    <div className="border-t border-[#252B36] pt-5" data-testid="pwa-install-settings">
      <h3 className="text-sm font-semibold text-[#F3F5F8]">Install App (Offline PWA)</h3>
      {pwa.isInstallable ? (
        <div className="mt-2">
          <p className="text-xs text-[#8C96A8]">
            Install KUMITE Scoreboard to launch directly in standalone mode with full offline support.
          </p>
          <button
            type="button"
            data-testid="pwa-install-settings-btn"
            onClick={() => {
              void pwa.install();
            }}
            className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-[#F3F5F8] px-4 py-2 text-sm font-semibold text-[#101216] hover:bg-white"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span>Install KUMITE Scoreboard</span>
          </button>
        </div>
      ) : pwa.isIOS ? (
        <div className="mt-2">
          <p className="text-xs leading-relaxed text-[#9BA6B8]">
            Add KUMITE Scoreboard to your iPhone or iPad Home Screen for full-screen offline use.
          </p>
          <button
            type="button"
            data-testid="pwa-install-ios-settings-btn"
            onClick={() => setShowIOSGuide(true)}
            className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[#323A49] bg-[#1B2029] px-4 py-2 text-sm font-medium text-[#E5E9F0] hover:bg-[#252B37]"
          >
            <Share className="h-4 w-4" aria-hidden="true" />
            <span>Install on iOS</span>
          </button>
          {iosGuideModal}
        </div>
      ) : (
        <p className="mt-1.5 text-xs leading-relaxed text-[#9BA6B8]">
          Use your browser address bar or menu (<strong className="text-[#E5E9F0]">Install app</strong> /{' '}
          <strong className="text-[#E5E9F0]">Add to Home Screen</strong>) to install KUMITE Scoreboard for standalone offline use.
        </p>
      )}
    </div>
  );
};
