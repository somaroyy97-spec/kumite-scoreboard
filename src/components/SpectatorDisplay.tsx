import React, { useCallback, useEffect, useState } from 'react';
import { Maximize2, Minimize2, WifiOff } from 'lucide-react';
import {
  determineResult,
  getDisplayName,
  MAX_PENALTIES_PER_CATEGORY,
} from '../core/matchEngine';
import { useClockDisplay } from '../hooks/useClockDisplay';
import { usePWA } from '../hooks/usePWA';
import { useScoreboardStore } from '../hooks/useScoreboardStore';

export const SpectatorDisplay: React.FC = () => {
  const { state } = useScoreboardStore('spectator');
  const pwa = usePWA();
  const { match } = state;
  const { formatted, isUrgent } = useClockDisplay(match);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen API unavailable or blocked
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleFullscreen]);

  const akaName = getDisplayName(match.akaName, 'aka');
  const aoName = getDisplayName(match.aoName, 'ao');
  const result = determineResult(match.akaScore, match.aoScore);

  const statusText =
    match.phase === 'ready'
      ? 'READY'
      : match.phase === 'paused'
        ? 'PAUSED'
        : match.phase === 'finished'
          ? 'FINAL'
          : 'LIVE';

  const resultAnnouncement =
    result === 'aka'
      ? `${akaName} WINS`
      : result === 'ao'
        ? `${aoName} WINS`
        : 'DRAW';

  return (
    <main
      aria-label="KUMITE Spectator Display"
      className="relative flex min-h-dvh w-full flex-col justify-between overflow-hidden bg-[#050608] text-white pt-safe pb-safe px-safe select-none"
    >
      {/* Subtle Top Utility Row (Match # + Fullscreen control only — no persistent nav or editing) */}
      <div className="flex items-center justify-between px-3 py-2.5 sm:px-6 sm:py-4">
        <div className="flex min-w-0 items-center gap-2 text-xs font-medium tracking-wider text-[#9BA6B8] sm:text-sm">
          <span className="font-scoreboard text-base font-bold tracking-[0.14em] text-[#E5E9F0] sm:text-lg">
            KUMITE
          </span>
          <span aria-hidden="true">·</span>
          <span className="truncate tabular-nums">
            Match #{match.matchNumber}
            {match.bracketLink ? ` · ${match.bracketLink.roundLabel}` : ''}
          </span>
          {!pwa.isOnline && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#F59E0B]">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Offline
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            void toggleFullscreen();
          }}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-md border border-white/15 bg-white/[0.06] px-3 py-2 text-xs font-medium text-[#E5E9F0] transition-colors hover:bg-white/[0.14] sm:text-sm"
        >
          {isFullscreen ? (
            <Minimize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
        </button>
      </div>

      {/* Main Projector Scoreboard Field: AKA Left | Clock Center | AO Right */}
      <div className="mx-auto grid w-full max-w-[1920px] flex-1 grid-cols-1 items-stretch gap-3 px-3 pb-4 sm:gap-4 sm:px-6 sm:pb-6 lg:grid-cols-[1fr_minmax(320px,0.94fr)_1fr] lg:gap-6">
        {/* AKA (Red) — Strongest Vermilion Color Field */}
        <section
          aria-label={`AKA ${akaName} score ${match.akaScore}`}
          className={`flex flex-col justify-between rounded-xl border p-5 sm:p-7 lg:p-10 transition-opacity ${
            match.phase === 'finished' && result === 'ao'
              ? 'border-[#7F1D1D] bg-[#8C1915]/75 opacity-75'
              : 'border-[#F87171]/40 bg-[#C9241D]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-[0.2em] text-white/80 sm:text-sm lg:text-base">
                AKA · RED
              </p>
              <h1
                data-testid="spectator-aka-name"
                className="mt-1 break-words text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-[clamp(2rem,3vw,3.5rem)]"
              >
                {akaName}
              </h1>
            </div>
            {match.phase === 'finished' && result === 'aka' && (
              <span className="font-scoreboard text-xl font-bold tracking-[0.14em] text-[#FEF08A] sm:text-2xl lg:text-3xl shrink-0">
                WINNER
              </span>
            )}
          </div>

          <div className="my-4 flex flex-1 items-center justify-center">
            <div
              data-testid="spectator-aka-score"
              className="font-scoreboard text-[clamp(6.5rem,19vw,20rem)] leading-[0.82] font-bold tracking-tight text-white"
            >
              {match.akaScore}
            </div>
          </div>

          {/* Penalties Row (subtle, zero clutter when 0) */}
          <div className="flex min-h-[28px] items-center justify-between text-xs font-semibold tracking-wider text-white/85 sm:text-sm">
            {match.akaPenalties.C1 > 0 || match.akaPenalties.C2 > 0 ? (
              <div className="flex items-center gap-4">
                {(['C1', 'C2'] as const).map((cat) => (
                  <div key={cat} className="flex items-center gap-1.5">
                    <span>{cat}</span>
                    <div className="flex gap-1" aria-label={`AKA ${cat} penalties ${match.akaPenalties[cat]}`}>
                      {Array.from({ length: MAX_PENALTIES_PER_CATEGORY }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-2.5 w-3.5 rounded-[1px] ${
                            idx < match.akaPenalties[cat] ? 'bg-[#FDE047]' : 'bg-black/25'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <span className="sr-only">No AKA penalties</span>
            )}
          </div>
        </section>

        {/* Center Timer & Match Status Column */}
        <section
          aria-label="Match clock and status"
          className="order-first flex flex-col items-center justify-center overflow-hidden rounded-xl border border-[#1E222B] bg-[#0B0D11] px-4 py-6 sm:py-8 lg:order-none lg:px-6"
        >
          <div
            data-testid="spectator-status"
            className={`font-scoreboard text-2xl font-bold tracking-[0.22em] sm:text-3xl lg:text-4xl ${
              match.phase === 'running'
                ? 'text-[#34D399]'
                : match.phase === 'paused'
                  ? 'text-[#FBBF24]'
                  : match.phase === 'finished'
                    ? 'text-[#F87171]'
                    : 'text-[#9BA6B8]'
            }`}
          >
            {statusText}
          </div>

          <div
            data-testid="spectator-clock"
            className={`mt-3 font-scoreboard text-[clamp(4.75rem,8.8vw,10.5rem)] leading-[0.88] font-bold tracking-tight whitespace-nowrap ${
              isUrgent ? 'text-[#EF4444]' : 'text-white'
            }`}
          >
            {formatted}
          </div>

          {match.phase === 'finished' && (
            <div
              data-testid="spectator-result"
              className="animate-finish-reveal mt-5 w-full border-t border-[#222834] pt-4 text-center"
            >
              <p className="text-xs font-semibold tracking-[0.18em] text-[#9BA6B8] sm:text-sm">
                MATCH RESULT
              </p>
              <p
                className={`mt-1 break-words font-scoreboard text-[clamp(2rem,3.6vw,4rem)] leading-tight font-bold tracking-wide ${
                  result === 'aka'
                    ? 'text-[#F87171]'
                    : result === 'ao'
                      ? 'text-[#60A5FA]'
                      : 'text-[#F3F5F8]'
                }`}
              >
                {resultAnnouncement}
              </p>
            </div>
          )}
        </section>

        {/* AO (Blue) — Strongest Cobalt Color Field */}
        <section
          aria-label={`AO ${aoName} score ${match.aoScore}`}
          className={`flex flex-col justify-between rounded-xl border p-5 sm:p-7 lg:p-10 transition-opacity ${
            match.phase === 'finished' && result === 'aka'
              ? 'border-[#1E3A8A] bg-[#144399]/75 opacity-75'
              : 'border-[#60A5FA]/40 bg-[#1B63DC]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold tracking-[0.2em] text-white/80 sm:text-sm lg:text-base">
                AO · BLUE
              </p>
              <h1
                data-testid="spectator-ao-name"
                className="mt-1 break-words text-2xl font-bold leading-tight text-white sm:text-3xl lg:text-[clamp(2rem,3vw,3.5rem)]"
              >
                {aoName}
              </h1>
            </div>
            {match.phase === 'finished' && result === 'ao' && (
              <span className="font-scoreboard text-xl font-bold tracking-[0.14em] text-[#FEF08A] sm:text-2xl lg:text-3xl shrink-0">
                WINNER
              </span>
            )}
          </div>

          <div className="my-4 flex flex-1 items-center justify-center">
            <div
              data-testid="spectator-ao-score"
              className="font-scoreboard text-[clamp(6.5rem,19vw,20rem)] leading-[0.82] font-bold tracking-tight text-white"
            >
              {match.aoScore}
            </div>
          </div>

          <div className="flex min-h-[28px] items-center justify-between text-xs font-semibold tracking-wider text-white/85 sm:text-sm">
            {match.aoPenalties.C1 > 0 || match.aoPenalties.C2 > 0 ? (
              <div className="flex items-center gap-4">
                {(['C1', 'C2'] as const).map((cat) => (
                  <div key={cat} className="flex items-center gap-1.5">
                    <span>{cat}</span>
                    <div className="flex gap-1" aria-label={`AO ${cat} penalties ${match.aoPenalties[cat]}`}>
                      {Array.from({ length: MAX_PENALTIES_PER_CATEGORY }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`h-2.5 w-3.5 rounded-[1px] ${
                            idx < match.aoPenalties[cat] ? 'bg-[#FDE047]' : 'bg-black/25'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <span className="sr-only">No AO penalties</span>
            )}
          </div>
        </section>
      </div>
    </main>
  );
};
