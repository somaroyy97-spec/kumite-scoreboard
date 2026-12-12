import { useEffect, useRef, useState } from 'react';
import { detectCrossedWarningCues, type WarningCueId } from '../core/audioCues';
import { formatClock, getRemainingMs } from '../core/matchEngine';
import type { MatchState } from '../core/types';

/**
 * Isolates high-frequency clock ticks strictly inside clock-rendering components
 * so the rest of the console and history never re-render every tick.
 */
export function useClockDisplay(
  match: MatchState,
  onExpire?: () => void,
  onWarningCue?: (cue: WarningCueId) => void
): { remainingMs: number; formatted: string; isUrgent: boolean } {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    getRemainingMs(match, Date.now())
  );
  const expiredForMatchRef = useRef<string | null>(null);
  const firedWarningsRef = useRef<Set<WarningCueId>>(new Set());
  const prevRemainingRef = useRef<number>(getRemainingMs(match, Date.now()));
  const onExpireRef = useRef(onExpire);
  const onWarningCueRef = useRef(onWarningCue);
  onExpireRef.current = onExpire;
  onWarningCueRef.current = onWarningCue;

  // Clear fired warning cues when starting a new match, resetting, or changing duration
  useEffect(() => {
    firedWarningsRef.current = new Set();
    prevRemainingRef.current = getRemainingMs(match, Date.now());
  }, [match.matchId, match.durationMs]);

  useEffect(() => {
    expiredForMatchRef.current = null;
  }, [match.matchId, match.deadlineMs]);

  useEffect(() => {
    const syncNow = () => {
      const now = Date.now();
      const rem = getRemainingMs(match, now);
      const prevRem = prevRemainingRef.current;

      if (match.phase === 'running' && match.deadlineMs !== null && onWarningCueRef.current) {
        const crossed = detectCrossedWarningCues(
          prevRem,
          rem,
          match.durationMs,
          firedWarningsRef.current
        );
        for (const cue of crossed) {
          firedWarningsRef.current.add(cue);
          onWarningCueRef.current(cue);
        }
      }

      prevRemainingRef.current = rem;
      setRemainingMs(rem);

      if (
        match.phase === 'running' &&
        match.deadlineMs !== null &&
        now >= match.deadlineMs &&
        expiredForMatchRef.current !== `${match.matchId}:${match.deadlineMs}`
      ) {
        expiredForMatchRef.current = `${match.matchId}:${match.deadlineMs}`;
        onExpireRef.current?.();
      }
    };

    syncNow();

    if (match.phase !== 'running' || match.deadlineMs === null) {
      return;
    }

    const intervalId = window.setInterval(syncNow, 100);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncNow();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', syncNow);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', syncNow);
    };
  }, [match.matchId, match.phase, match.deadlineMs, match.remainingMs, match.durationMs]);

  return {
    remainingMs,
    formatted: formatClock(remainingMs),
    isUrgent: match.phase === 'running' && remainingMs > 0 && remainingMs <= 10_000,
  };
}
