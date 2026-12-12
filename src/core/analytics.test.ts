import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMatchAnalytics, exportMatchesToCsv } from './analytics';
import {
  addPenalty,
  addScore,
  createInitialMatchState,
  finishMatch,
  startOrToggleClock,
} from './matchEngine';
import type { MatchSummary } from './types';

test('match analytics tracks scoring frequency, penalty breakdowns, duration metrics, and CSV export', () => {
  const t0 = 1_700_000_000_000;
  let history: MatchSummary[] = [];

  // Match 1: 120s scheduled, finishes manually at 60s elapsed
  let m1 = createInitialMatchState({
    matchNumber: 1,
    akaName: 'Kenji, Jr.',
    aoName: '=FormulaTest',
    durationMs: 120_000,
    now: t0,
  });
  m1 = startOrToggleClock(m1, history, t0).match;
  m1 = addScore(m1, 'aka', 1, t0 + 10_000);
  m1 = addScore(m1, 'aka', 3, t0 + 45_000);
  m1 = addScore(m1, 'ao', 2, t0 + 50_000);
  m1 = addPenalty(m1, 'ao', 'C1', t0 + 52_000);
  m1 = addPenalty(m1, 'ao', 'C2', t0 + 55_000);
  const f1 = finishMatch(m1, history, 'manual', t0 + 60_000);
  history = f1.history;

  // Match 2: 60s scheduled, runs to timeout with 0 penalties
  let m2 = createInitialMatchState({
    matchNumber: 2,
    akaName: 'Sora',
    aoName: 'Ren',
    durationMs: 60_000,
    now: t0 + 100_000,
  });
  m2 = startOrToggleClock(m2, history, t0 + 100_000).match;
  m2 = addScore(m2, 'ao', 2, t0 + 150_000);
  const f2 = finishMatch(m2, history, 'timeout', t0 + 160_000);
  history = f2.history;

  const report = computeMatchAnalytics(history);
  assert.equal(report.totalMatches, 2);
  assert.equal(report.akaWins, 1);
  assert.equal(report.aoWins, 1);
  assert.equal(report.draws, 0);

  // Total points: 1+3+2 + 2 = 8 over 120s (2.0 min) -> 4.0 points/min
  assert.equal(report.scoring.totalPoints, 8);
  assert.equal(report.scoring.pointsPerMinute, 4);
  assert.equal(report.scoring.byPointValue[1].total, 1);
  assert.equal(report.scoring.byPointValue[2].total, 2);
  assert.equal(report.scoring.byPointValue[3].total, 1);

  // Penalties: 1 C1 + 1 C2, 1 clean match out of 2 -> 50%
  assert.equal(report.penalties.totalPenalties, 2);
  assert.equal(report.penalties.totalC1, 1);
  assert.equal(report.penalties.totalC2, 1);
  assert.equal(report.penalties.cleanMatchRate, 50);

  // Duration: both elapsed 60s
  assert.equal(report.duration.avgElapsedMs, 60_000);
  assert.equal(report.duration.timeoutFinishes, 1);
  assert.equal(report.duration.manualFinishes, 1);

  // CSV export escapes commas and guards formula injection
  const csv = exportMatchesToCsv(history, report);
  assert.ok(csv.includes('"Kenji, Jr."'));
  assert.ok(csv.includes("'=FormulaTest"));
  assert.ok(csv.includes('Summary Analytics,Value'));
  assert.ok(csv.includes('Points Per Minute,4'));
});
