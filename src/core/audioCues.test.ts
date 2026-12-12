import test from 'node:test';
import assert from 'node:assert/strict';
import { detectCrossedWarningCues, type WarningCueId } from './audioCues';

test('detectCrossedWarningCues fires 15s, 10s, and 3-2-1 countdown cues once per match and skips 00:00', () => {
  const fired = new Set<WarningCueId>();

  // Normal 3-minute match crossing 15s
  const at15 = detectCrossedWarningCues(15_200, 14_950, 180_000, fired);
  assert.deepEqual(at15, ['warning_15s']);
  at15.forEach((c) => fired.add(c));

  // Duplicate tick below 15s does not refire
  assert.deepEqual(detectCrossedWarningCues(14_950, 14_800, 180_000, fired), []);

  // Crossing 10s fires urgent warning
  const at10 = detectCrossedWarningCues(10_100, 9_900, 180_000, fired);
  assert.deepEqual(at10, ['warning_10s']);
  at10.forEach((c) => fired.add(c));

  // Final 3-2-1 countdown pips
  const at3 = detectCrossedWarningCues(3_100, 2_950, 180_000, fired);
  assert.deepEqual(at3, ['countdown_3s']);
  at3.forEach((c) => fired.add(c));

  const at2 = detectCrossedWarningCues(2_100, 1_950, 180_000, fired);
  assert.deepEqual(at2, ['countdown_2s']);
  at2.forEach((c) => fired.add(c));

  const at1 = detectCrossedWarningCues(1_100, 950, 180_000, fired);
  assert.deepEqual(at1, ['countdown_1s']);
  at1.forEach((c) => fired.add(c));

  // Duplicate tick below 1s does not refire
  assert.deepEqual(detectCrossedWarningCues(950, 500, 180_000, fired), []);

  // Reaching zero should not trigger a warning (final buzzer handles expiry)
  assert.deepEqual(detectCrossedWarningCues(900, 0, 180_000, new Set()), []);

  // Short 10-second match skips 15s and 10s warnings at start, but still fires 3-2-1 countdown
  assert.deepEqual(detectCrossedWarningCues(10_000, 9_900, 10_000, new Set()), []);
  assert.deepEqual(detectCrossedWarningCues(3_050, 2_900, 10_000, new Set()), ['countdown_3s']);

  // Tab background jump from 20s straight to 2.5s plays only the most relevant cue (countdown_3s)
  assert.deepEqual(detectCrossedWarningCues(20_000, 2_500, 180_000, new Set()), ['countdown_3s']);
});
