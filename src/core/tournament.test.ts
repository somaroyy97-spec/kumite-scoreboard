import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSingleEliminationBracket,
  getNextReadyBracketMatch,
  getTournamentProgress,
  recordBracketMatchResult,
  resolveBracketDraw,
} from './tournament';

test('single-elimination bracket creates standard 4-player seeding and auto-advances winners to champion', () => {
  const t0 = 1_700_000_000_000;
  const created = createSingleEliminationBracket(
    'Spring Dojo Cup',
    ['Kenji', 'Haruto', 'Sora', 'Ren'],
    t0
  );
  assert.ok(created.tournament);
  let t = created.tournament;
  assert.equal(t.size, 4);
  assert.equal(t.matches.length, 3); // 2 semis + 1 final

  const semi1 = t.matches.find((m) => m.roundIndex === 0 && m.slotIndex === 0)!;
  const semi2 = t.matches.find((m) => m.roundIndex === 0 && m.slotIndex === 1)!;
  const final = t.matches.find((m) => m.roundIndex === 1 && m.slotIndex === 0)!;

  assert.equal(semi1.akaName, 'Kenji');
  assert.equal(semi1.aoName, 'Ren');
  assert.equal(semi1.status, 'ready');
  assert.equal(semi2.akaName, 'Haruto');
  assert.equal(semi2.aoName, 'Sora');
  assert.equal(final.status, 'pending');

  // Semi 1: Kenji wins 4-2 -> advances to Final AKA
  t = recordBracketMatchResult(t, semi1.id, 4, 2, 'match_1', t0 + 1000);
  const updatedFinal1 = t.matches.find((m) => m.id === final.id)!;
  assert.equal(updatedFinal1.akaName, 'Kenji');
  assert.equal(updatedFinal1.status, 'pending');

  // Semi 2 ends in a 3-3 draw -> awaits operator tie-breaker decision
  t = recordBracketMatchResult(t, semi2.id, 3, 3, 'match_2', t0 + 2000);
  const tiedSemi2 = t.matches.find((m) => m.id === semi2.id)!;
  assert.equal(tiedSemi2.status, 'awaiting_decision');

  // Operator resolves draw in favor of AO (Sora)
  t = resolveBracketDraw(t, semi2.id, 'ao', t0 + 2500);
  const readyFinal = t.matches.find((m) => m.id === final.id)!;
  assert.equal(readyFinal.aoName, 'Sora');
  assert.equal(readyFinal.status, 'ready');
  assert.equal(getNextReadyBracketMatch(t)?.id, final.id);

  // Final: Sora wins 5-3 -> crowned champion
  t = recordBracketMatchResult(t, final.id, 3, 5, 'match_3', t0 + 3000);
  assert.equal(t.champion, 'Sora');
  const progress = getTournamentProgress(t);
  assert.equal(progress.completedPlayableMatches, 3);
  assert.equal(progress.percentComplete, 100);
});

test('non-power-of-2 competitor count auto-advances BYE seeds cleanly', () => {
  const created = createSingleEliminationBracket('5-Fighter Bracket', [
    'Seed 1',
    'Seed 2',
    'Seed 3',
    'Seed 4',
    'Seed 5',
  ]);
  assert.ok(created.tournament);
  const t = created.tournament;
  assert.equal(t.size, 8);

  // Top 3 seeds receive BYEs and should already appear in Semifinals (roundIndex 1)
  const semis = t.matches.filter((m) => m.roundIndex === 1);
  const semiNames = semis.flatMap((m) => [m.akaName, m.aoName]).filter(Boolean);
  assert.ok(semiNames.includes('Seed 1'));
  assert.ok(semiNames.includes('Seed 2'));
  assert.ok(semiNames.includes('Seed 3'));

  // Only Seed 4 vs Seed 5 is playable in Round 0
  const round0Playable = t.matches.filter((m) => m.roundIndex === 0 && m.status === 'ready');
  assert.equal(round0Playable.length, 1);
  assert.equal(round0Playable[0].akaName, 'Seed 4');
  assert.equal(round0Playable[0].aoName, 'Seed 5');
});
