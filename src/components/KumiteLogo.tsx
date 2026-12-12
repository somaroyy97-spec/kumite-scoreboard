import React, { useEffect, useState } from 'react';

interface KumiteMarkProps {
  className?: string;
}

export const KumiteMark: React.FC<KumiteMarkProps> = ({ className = 'h-7 w-7' }) => (
  <svg
    viewBox="0 0 512 512"
    className={className}
    aria-hidden="true"
    focusable="false"
  >
    <rect width="512" height="512" rx="88" fill="#101216" />
    <rect
      x="14"
      y="14"
      width="484"
      height="484"
      rx="76"
      fill="none"
      stroke="#2D3442"
      strokeWidth="12"
    />
    <polygon points="104,96 184,96 184,416 104,416" fill="#F4F6F9" />
    <polygon points="204,244 334,96 420,96 278,244" fill="#E6392E" />
    <polygon points="204,268 278,268 420,416 334,416" fill="#1D6FE8" />
  </svg>
);

interface LaunchSplashProps {
  visible: boolean;
  reducedMotion: boolean;
  onDismiss: () => void;
}

const SPLASH_DURATION_MS = 1000;

export const LaunchSplash: React.FC<LaunchSplashProps> = ({
  visible,
  reducedMotion,
  onDismiss,
}) => {
  const [introElapsed, setIntroElapsed] = useState(false);
  const [startupReady, setStartupReady] = useState(false);

  useEffect(() => {
    if (!visible) return;

    let cancelled = false;
    setIntroElapsed(false);
    setStartupReady(false);

    const timer = window.setTimeout(() => {
      if (!cancelled) {
        setIntroElapsed(true);
      }
    }, SPLASH_DURATION_MS);

    const readyPromise =
      typeof document !== 'undefined' && document.fonts?.ready
        ? document.fonts.ready
        : Promise.resolve();

    void readyPromise.then(() => {
      if (!cancelled) {
        setStartupReady(true);
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === ' ' || e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        onDismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [visible, onDismiss]);

  useEffect(() => {
    if (visible && introElapsed && startupReady) {
      onDismiss();
    }
  }, [visible, introElapsed, startupReady, onDismiss]);

  if (!visible) return null;

  const showStaticPending = introElapsed && !startupReady;
  const animate = !reducedMotion && !showStaticPending;

  return (
    <div
      data-testid="launch-splash"
      role="dialog"
      aria-modal="true"
      aria-label="KUMITE Scoreboard loading screen"
      onClick={onDismiss}
      className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#08090C] px-6 text-[#F4F6F9] pt-safe pb-safe select-none"
    >
      {/* Subtle AKA / AO ambient glow behind the loading mark */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 42% 50%, rgba(230,57,46,0.11) 0%, transparent 38%), radial-gradient(circle at 58% 50%, rgba(29,111,232,0.11) 0%, transparent 38%)',
        }}
      />

      <div
        className={`relative z-10 flex flex-col items-center gap-4 ${
          animate ? 'animate-splash-mark' : ''
        }`}
      >
        <div className="flex items-center gap-3.5">
          <KumiteMark className="h-12 w-12 shrink-0" />
          <span className="font-scoreboard text-5xl font-bold tracking-[0.14em] text-[#F4F6F9]">
            KUMITE
          </span>
        </div>

        {/* 300ms red-and-blue animated loading bar (static for reduced motion or pending startup) */}
        <div
          aria-hidden="true"
          className="flex h-[3px] w-52 overflow-hidden rounded-full bg-[#191D26] sm:w-60"
        >
          <div
            className={`h-full w-1/2 origin-right bg-[#E6392E] ${
              animate ? 'animate-split-line' : ''
            }`}
          />
          <div
            className={`h-full w-1/2 origin-left bg-[#1D6FE8] ${
              animate ? 'animate-split-line' : ''
            }`}
          />
        </div>

        <p
          role="status"
          aria-live="polite"
          className="text-[11px] font-medium tracking-[0.22em] text-[#8C96A8] uppercase"
        >
          {showStaticPending ? 'Loading scoreboard…' : 'Loading'}
        </p>
      </div>

      <button
        type="button"
        data-testid="skip-launch-splash"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
        className="fixed bottom-6 z-10 inline-flex min-h-[44px] min-w-[72px] items-center justify-center rounded-full border border-white/12 bg-white/[0.05] px-4 py-2 text-xs font-medium text-[#B8C0CE] transition-colors hover:border-white/25 hover:text-white"
      >
        Skip
      </button>
    </div>
  );
};
