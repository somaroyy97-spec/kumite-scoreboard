import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPenalty,
  addScore,
  createInitialMatchState,
  finishMatch,
  formatClock,
  getRemainingMs,
  isFreshMatch,
  needsResetConfirmation,
  reconcileClock,
  removeLastPenalty,
  resetCurrentMatch,
  sanitizeAthleteName,
  shouldShowLaunchSplash,
  startNewMatch,
  startOrToggleClock,
  undoLastScore,
  validateCustomDuration,
} from './matchEngine';
import type { MatchSummary } from './types';

test('clock start, pause, resume, timeout, and reload reconciliation with simulated clock', () => {
  const t0 = 1_700_000_000_000;
  let match = createInitialMatchState({ durationMs: 60_000, now: t0 });
  let history: MatchSummary[] = [];

  assert.equal(match.phase, 'ready');
  assert.equal(getRemainingMs(match, t0), 60_000);
  assert.equal(formatClock(getRemainingMs(match, t0)), '01:00');

  // Start at t0 + 1000
  const started = startOrToggleClock(match, history, t0 + 1_000);
  match = started.match;
  assert.equal(match.phase, 'running');
  assert.equal(match.deadlineMs, t0 + 61_000);
  assert.equal(match.startedAt, t0 + 1_000);

  // Check mid-run remaining time at t0 + 16_500 -> 44_500ms left
  assert.equal(getRemainingMs(match, t0 + 16_500), 44_500);
  assert.equal(formatClock(getRemainingMs(match, t0 + 16_500)), '00:45');

  // Pause at t0 + 21_250 -> exact 39_750ms persisted
  const paused = startOrToggleClock(match, history, t0 + 21_250);
  match = paused.match;
  assert.equal(match.phase, 'paused');
  assert.equal(match.deadlineMs, null);
  assert.equal(match.remainingMs, 39_750);

  // Resume 10 seconds later at t0 + 31_250 -> deadline is now + 39_750
  const resumed = startOrToggleClock(match, history, t0 + 31_250);
  match = resumed.match;
  assert.equal(match.phase, 'running');
  assert.equal(match.deadlineMs, t0 + 71_000);

  // Simulate reload after expiry (t0 + 95_000 > deadline)
  const reconciled = reconcileClock(match, history, t0 + 95_000);
  match = reconciled.match;
  history = reconciled.history;
  assert.equal(reconciled.didFinish, true);
  assert.equal(match.phase, 'finished');
  assert.equal(match.remainingMs, 0);
  assert.equal(match.deadlineMs, null);
  assert.equal(match.finishReason, 'timeout');
  assert.equal(match.finishedAt, t0 + 71_000);
  assert.equal(history.length, 1);
  assert.equal(history[0].result, 'draw');
  assert.equal(history[0].finishReason, 'timeout');
});

test('scoring increments, rapid inputs, and undo leaves clock state and penalties untouched', () => {
  const t0 = 1_700_000_000_000;
  let match = createInitialMatchState({ durationMs: 120_000, now: t0 });
  match = startOrToggleClock(match, [], t0).match;
  const originalDeadline = match.deadlineMs;

  // Rapid scoring inputs
  match = addScore(match, 'aka', 1, t0 + 500);
  match = addScore(match, 'aka', 2, t0 + 520);
  match = addScore(match, 'ao', 3, t0 + 540);
  match = addPenalty(match, 'aka', 'C1', t0 + 600);
  match = addScore(match, 'ao', 1, t0 + 700);

  assert.equal(match.akaScore, 3);
  assert.equal(match.aoScore, 4);
  assert.equal(match.akaPenalties.C1, 1);
  assert.equal(match.events.length, 5);

  // Undo last score -> should undo AO +1, keep AKA C1 penalty and running clock
  const undo1 = undoLastScore(match, t0 + 900);
  match = undo1.match;
  assert.equal(undo1.undone?.side, 'ao');
  assert.equal(undo1.undone?.points, 1);
  assert.equal(match.aoScore, 3);
  assert.equal(match.akaScore, 3);
  assert.equal(match.akaPenalties.C1, 1);
  assert.equal(match.phase, 'running');
  assert.equal(match.deadlineMs, originalDeadline);

  // Undo next score -> should skip C1 penalty and undo AO +3
  const undo2 = undoLastScore(match, t0 + 1000);
  match = undo2.match;
  assert.equal(undo2.undone?.side, 'ao');
  assert.equal(undo2.undone?.points, 3);
  assert.equal(match.aoScore, 0);
  assert.equal(match.akaPenalties.C1, 1);

  // Remove remaining scores and verify empty undo is safe
  match = undoLastScore(match, t0 + 1100).match;
  match = undoLastScore(match, t0 + 1200).match;
  assert.equal(match.akaScore, 0);
  assert.equal(match.aoScore, 0);
  const emptyUndo = undoLastScore(match, t0 + 1300);
  assert.equal(emptyUndo.undone, null);
  assert.equal(emptyUndo.match.akaScore, 0);

  // Remove penalty separately
  match = removeLastPenalty(match, 'aka', 'C1', t0 + 1400);
  assert.equal(match.akaPenalties.C1, 0);
});

test('match finalization is idempotent by matchId and new match clears live state while preserving history', () => {
  const t0 = 1_700_000_000_000;
  let match = createInitialMatchState({
    matchNumber: 1,
    akaName: 'Kenji',
    aoName: 'Haruto',
    durationMs: 180_000,
    now: t0,
  });
  let history: MatchSummary[] = [];

  match = startOrToggleClock(match, history, t0).match;
  match = addScore(match, 'aka', 3, t0 + 10_000);
  match = addScore(match, 'ao', 1, t0 + 25_000);

  // Manual finish
  const f1 = finishMatch(match, history, 'manual', t0 + 40_000);
  match = f1.match;
  history = f1.history;
  assert.equal(f1.didFinish, true);
  assert.equal(history.length, 1);
  assert.equal(history[0].result, 'aka');
  assert.equal(history[0].akaScore, 3);
  assert.equal(history[0].aoScore, 1);
  assert.equal(history[0].elapsedMs, 40_000);

  // Repeated finish call must NOT duplicate history
  const f2 = finishMatch(match, history, 'manual', t0 + 41_000);
  assert.equal(f2.didFinish, false);
  assert.equal(f2.history.length, 1);

  // Timeout reconcile on finished match must NOT duplicate history
  const f3 = reconcileClock(match, history, t0 + 500_000);
  assert.equal(f3.didFinish, false);
  assert.equal(f3.history.length, 1);

  // Scoring on finished match is ignored
  const afterScore = addScore(match, 'ao', 3, t0 + 42_000);
  assert.equal(afterScore.aoScore, 1);

  // Start New Match increments matchNumber, clears live state, preserves history
  const next = startNewMatch(match, { now: t0 + 50_000 });
  assert.notEqual(next.matchId, match.matchId);
  assert.equal(next.matchNumber, 2);
  assert.equal(next.phase, 'ready');
  assert.equal(next.akaScore, 0);
  assert.equal(next.aoScore, 0);
  assert.equal(next.events.length, 0);
  assert.equal(next.remainingMs, 180_000);
  assert.equal(history.length, 1);
});

test('reset confirmation, repeated resets, duration validation, and name sanitization', () => {
  const t0 = 1_700_000_000_000;
  let match = createInitialMatchState({ now: t0 });
  assert.equal(needsResetConfirmation(match), false);

  match = addScore(match, 'aka', 1, t0 + 100);
  assert.equal(needsResetConfirmation(match), true);

  match = resetCurrentMatch(match, t0 + 200);
  assert.equal(needsResetConfirmation(match), false);
  assert.equal(match.akaScore, 0);
  assert.equal(match.events.length, 0);

  // Repeated reset stays clean
  const secondReset = resetCurrentMatch(match, t0 + 300);
  assert.equal(secondReset.phase, 'ready');
  assert.equal(secondReset.remainingMs, secondReset.durationMs);

  // Duration validation
  assert.equal(validateCustomDuration('0', '5').valid, false);
  assert.equal(validateCustomDuration('31', '0').valid, false);
  assert.equal(validateCustomDuration('2', '75').valid, false);
  assert.equal(validateCustomDuration('abc', '0').valid, false);
  const validDur = validateCustomDuration('2', '30');
  assert.equal(validDur.valid, true);
  assert.equal(validDur.valueMs, 150_000);

  // Name sanitization & length cap
  const longName = 'A'.repeat(60) + '\u0007';
  assert.equal(sanitizeAthleteName(longName).length, 40);
});

test('fresh match detection and first-launch splash bypass rules', () => {
  const t0 = 1_700_000_000_000;
  const fresh = createInitialMatchState({ now: t0 });
  assert.equal(isFreshMatch(fresh), true);
  assert.equal(shouldShowLaunchSplash(fresh, false), true);
  assert.equal(shouldShowLaunchSplash(fresh, true), false);

  // Running match bypasses splash even on a fresh session
  const running = startOrToggleClock(fresh, [], t0 + 100).match;
  assert.equal(isFreshMatch(running), false);
  assert.equal(shouldShowLaunchSplash(running, false), false);

  // Paused match bypasses splash even on a fresh session
  const paused = startOrToggleClock(running, [], t0 + 1100).match;
  assert.equal(isFreshMatch(paused), false);
  assert.equal(shouldShowLaunchSplash(paused, false), false);

  // Ready match with recorded points is not fresh and bypasses splash
  const scoredBeforeStart = addScore(fresh, 'aka', 1, t0 + 200);
  assert.equal(isFreshMatch(scoredBeforeStart), false);
  assert.equal(shouldShowLaunchSplash(scoredBeforeStart, false), false);

  // Ready match with recorded penalty is not fresh
  const penalized = addPenalty(fresh, 'ao', 'C1', t0 + 200);
  assert.equal(isFreshMatch(penalized), false);
});

