export type WarningCueId =
  | 'warning_15s'
  | 'warning_10s'
  | 'countdown_3s'
  | 'countdown_2s'
  | 'countdown_1s';

export const WARNING_15S_MS = 15_000;
export const WARNING_10S_MS = 10_000;
export const COUNTDOWN_3S_MS = 3_000;
export const COUNTDOWN_2S_MS = 2_000;
export const COUNTDOWN_1S_MS = 1_000;

/**
 * Pure detector for clock warning and final countdown thresholds crossed while running.
 * - 'warning_15s' (Atoshi Baraku): fires once at <= 15s (only if durationMs > 15s).
 * - 'warning_10s' (Urgent warning): fires once at <= 10s (only if durationMs > 10s).
 * - 'countdown_3s' / '2s' / '1s': precision final countdown pips leading into 00:00.
 * - Never fires if remaining time has hit 0 (final buzzer owns 00:00).
 * - Suppresses duplicate triggers via firedCues and picks the most urgent cue on lag jumps.
 */
export function detectCrossedWarningCues(
  prevRemainingMs: number,
  nextRemainingMs: number,
  durationMs: number,
  firedCues: ReadonlySet<WarningCueId>
): WarningCueId[] {
  if (nextRemainingMs <= 0 || nextRemainingMs >= prevRemainingMs) {
    return [];
  }

  // Final 3-2-1 countdown ticks (ordered most-urgent first so a lag jump plays only the latest tick)
  if (
    durationMs > COUNTDOWN_1S_MS &&
    prevRemainingMs > COUNTDOWN_1S_MS &&
    nextRemainingMs <= COUNTDOWN_1S_MS &&
    !firedCues.has('countdown_1s')
  ) {
    return ['countdown_1s'];
  }

  if (
    durationMs > COUNTDOWN_2S_MS &&
    prevRemainingMs > COUNTDOWN_2S_MS &&
    nextRemainingMs <= COUNTDOWN_2S_MS &&
    !firedCues.has('countdown_2s')
  ) {
    return ['countdown_2s'];
  }

  if (
    durationMs > COUNTDOWN_3S_MS &&
    prevRemainingMs > COUNTDOWN_3S_MS &&
    nextRemainingMs <= COUNTDOWN_3S_MS &&
    !firedCues.has('countdown_3s')
  ) {
    return ['countdown_3s'];
  }

  if (
    durationMs > WARNING_10S_MS &&
    prevRemainingMs > WARNING_10S_MS &&
    nextRemainingMs <= WARNING_10S_MS &&
    !firedCues.has('warning_10s')
  ) {
    return ['warning_10s'];
  }

  if (
    durationMs > WARNING_15S_MS &&
    prevRemainingMs > WARNING_15S_MS &&
    nextRemainingMs <= WARNING_15S_MS &&
    !firedCues.has('warning_15s')
  ) {
    return ['warning_15s'];
  }

  return [];
}
