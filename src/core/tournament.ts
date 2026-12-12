import { generateId, sanitizeAthleteName } from './matchEngine';
import type { Side, TournamentMatch, TournamentState } from './types';

function getRoundLabel(roundIndex: number, totalRounds: number): string {
  const roundsFromEnd = totalRounds - 1 - roundIndex;
  if (roundsFromEnd === 0) return 'Final';
  if (roundsFromEnd === 1) return 'Semifinals';
  if (roundsFromEnd === 2) return 'Quarterfinals';
  return `Round of ${Math.pow(2, roundsFromEnd + 1)}`;
}

/**
 * Generates standard tournament seed pairings so top seeds meet as late as possible.
 * Example size 4: [[1, 4], [2, 3]]
 * Example size 8: [[1, 8], [4, 5], [2, 7], [3, 6]]
 */
function buildSeedPairings(size: 4 | 8 | 16): Array<[number, number]> {
  let order = [1, 2];
  while (order.length < size) {
    const nextSize = order.length * 2;
    const next: number[] = [];
    for (const seed of order) {
      next.push(seed, nextSize + 1 - seed);
    }
    order = next;
  }
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < order.length; i += 2) {
    pairs.push([order[i], order[i + 1]]);
  }
  return pairs;
}

export function pickBracketSize(competitorCount: number): 4 | 8 | 16 {
  if (competitorCount <= 4) return 4;
  if (competitorCount <= 8) return 8;
  return 16;
}

export function createSingleEliminationBracket(
  rawName: string,
  rawCompetitors: string[],
  now: number = Date.now()
): { tournament?: TournamentState; error?: string } {
  const cleaned = rawCompetitors
    .map((c) => sanitizeAthleteName(c).trim())
    .filter((c) => c.length > 0);

  if (cleaned.length < 2) {
    return { error: 'Enter at least 2 athletes to generate a bracket.' };
  }
  if (cleaned.length > 16) {
    return { error: 'Single-elimination brackets support up to 16 athletes.' };
  }

  const size = pickBracketSize(cleaned.length);
  const totalRounds = Math.log2(size);
  const tournamentId = generateId('tourn', now);
  const name = sanitizeAthleteName(rawName).trim() || 'Club Kumite Open';

  // Create matches round by round
  const roundMatches: TournamentMatch[][] = [];
  for (let r = 0; r < totalRounds; r++) {
    const matchCount = size / Math.pow(2, r + 1);
    const label = getRoundLabel(r, totalRounds);
    const list: TournamentMatch[] = [];
    for (let s = 0; s < matchCount; s++) {
      list.push({
        id: `${tournamentId}_r${r}_m${s}`,
        roundIndex: r,
        slotIndex: s,
        roundLabel: label,
        akaName: null,
        aoName: null,
        akaIsBye: false,
        aoIsBye: false,
        winner: null,
        winnerName: null,
        akaScore: null,
        aoScore: null,
        linkedMatchId: null,
        status: 'pending',
        nextMatchId: null,
        nextSlotSide: null,
      });
    }
    roundMatches.push(list);
  }

  // Link rounds forward
  for (let r = 0; r < totalRounds - 1; r++) {
    for (let s = 0; s < roundMatches[r].length; s++) {
      const nextSlot = Math.floor(s / 2);
      const nextSide: Side = s % 2 === 0 ? 'aka' : 'ao';
      roundMatches[r][s].nextMatchId = roundMatches[r + 1][nextSlot].id;
      roundMatches[r][s].nextSlotSide = nextSide;
    }
  }

  // Seed Round 0
  const pairs = buildSeedPairings(size);
  for (let s = 0; s < pairs.length; s++) {
    const [seedA, seedB] = pairs[s];
    const match = roundMatches[0][s];
    const nameA = cleaned[seedA - 1] ?? null;
    const nameB = cleaned[seedB - 1] ?? null;
    match.akaName = nameA;
    match.aoName = nameB;
    match.akaIsBye = nameA === null;
    match.aoIsBye = nameB === null;
  }

  const allMatches = roundMatches.flat();
  const baseTournament: TournamentState = {
    id: tournamentId,
    name,
    size,
    createdAt: now,
    updatedAt: now,
    matches: allMatches,
    champion: null,
  };

  return { tournament: settleByesAndStatuses(baseTournament, now) };
}

function settleByesAndStatuses(tournament: TournamentState, now: number): TournamentState {
  const matches = tournament.matches.map((m) => ({ ...m }));
  const byId = new Map<string, TournamentMatch>(matches.map((m) => [m.id, m]));
  let champion = tournament.champion;

  // Iterate in round order so auto-advanced BYE winners flow into subsequent rounds
  matches.sort((a, b) => a.roundIndex - b.roundIndex || a.slotIndex - b.slotIndex);

  for (const match of matches) {
    if (match.status === 'completed') {
      continue;
    }

    // Auto-advance when one side is a BYE and the other is populated
    if (match.roundIndex === 0 && (match.akaIsBye || match.aoIsBye)) {
      if (match.akaName && match.aoIsBye) {
        match.winner = 'aka';
        match.winnerName = match.akaName;
        match.status = 'completed';
      } else if (match.aoName && match.akaIsBye) {
        match.winner = 'ao';
        match.winnerName = match.aoName;
        match.status = 'completed';
      } else if (match.akaIsBye && match.aoIsBye) {
        match.status = 'completed';
      }

      if (match.winnerName && match.nextMatchId && match.nextSlotSide) {
        const nextMatch = byId.get(match.nextMatchId);
        if (nextMatch) {
          if (match.nextSlotSide === 'aka') nextMatch.akaName = match.winnerName;
          else nextMatch.aoName = match.winnerName;
        }
      } else if (match.winnerName && !match.nextMatchId) {
        champion = match.winnerName;
      }
      continue;
    }

    if (match.status !== 'active' && match.status !== 'awaiting_decision') {
      if (match.akaName && match.aoName) {
        match.status = 'ready';
      } else {
        match.status = 'pending';
      }
    }
  }

  return {
    ...tournament,
    matches,
    champion,
    updatedAt: now,
  };
}

export function markBracketMatchActive(
  tournament: TournamentState,
  bracketMatchId: string,
  now: number = Date.now()
): TournamentState {
  const matches = tournament.matches.map((m) => {
    if (m.id === bracketMatchId && m.status !== 'completed') {
      return { ...m, status: 'active' as const };
    }
    if (m.status === 'active' && m.id !== bracketMatchId) {
      return {
        ...m,
        status: m.akaName && m.aoName ? ('ready' as const) : ('pending' as const),
      };
    }
    return m;
  });
  return { ...tournament, matches, updatedAt: now };
}

export function recordBracketMatchResult(
  tournament: TournamentState,
  bracketMatchId: string,
  akaScore: number,
  aoScore: number,
  linkedMatchId: string,
  now: number = Date.now()
): TournamentState {
  const matches = tournament.matches.map((m) => ({ ...m }));
  const byId = new Map<string, TournamentMatch>(matches.map((m) => [m.id, m]));
  const target = byId.get(bracketMatchId);
  if (!target) return tournament;

  target.akaScore = akaScore;
  target.aoScore = aoScore;
  target.linkedMatchId = linkedMatchId;

  if (akaScore === aoScore) {
    target.status = 'awaiting_decision';
    target.winner = null;
    target.winnerName = null;
    return { ...tournament, matches, updatedAt: now };
  }

  const winnerSide: Side = akaScore > aoScore ? 'aka' : 'ao';
  const winnerName = winnerSide === 'aka' ? target.akaName : target.aoName;
  target.winner = winnerSide;
  target.winnerName = winnerName;
  target.status = 'completed';

  let champion = tournament.champion;
  if (target.nextMatchId && target.nextSlotSide && winnerName) {
    const nextMatch = byId.get(target.nextMatchId);
    if (nextMatch) {
      if (target.nextSlotSide === 'aka') nextMatch.akaName = winnerName;
      else nextMatch.aoName = winnerName;
      if (nextMatch.akaName && nextMatch.aoName && nextMatch.status === 'pending') {
        nextMatch.status = 'ready';
      }
    }
  } else if (!target.nextMatchId && winnerName) {
    champion = winnerName;
  }

  return {
    ...tournament,
    matches,
    champion,
    updatedAt: now,
  };
}

export function resolveBracketDraw(
  tournament: TournamentState,
  bracketMatchId: string,
  winnerSide: Side,
  now: number = Date.now()
): TournamentState {
  const matches = tournament.matches.map((m) => ({ ...m }));
  const byId = new Map<string, TournamentMatch>(matches.map((m) => [m.id, m]));
  const target = byId.get(bracketMatchId);
  if (!target || target.status !== 'awaiting_decision') return tournament;

  const winnerName = winnerSide === 'aka' ? target.akaName : target.aoName;
  if (!winnerName) return tournament;

  target.winner = winnerSide;
  target.winnerName = winnerName;
  target.status = 'completed';

  let champion = tournament.champion;
  if (target.nextMatchId && target.nextSlotSide) {
    const nextMatch = byId.get(target.nextMatchId);
    if (nextMatch) {
      if (target.nextSlotSide === 'aka') nextMatch.akaName = winnerName;
      else nextMatch.aoName = winnerName;
      if (nextMatch.akaName && nextMatch.aoName && nextMatch.status === 'pending') {
        nextMatch.status = 'ready';
      }
    }
  } else {
    champion = winnerName;
  }

  return {
    ...tournament,
    matches,
    champion,
    updatedAt: now,
  };
}

export function getNextReadyBracketMatch(tournament: TournamentState): TournamentMatch | null {
  const sorted = [...tournament.matches].sort(
    (a, b) => a.roundIndex - b.roundIndex || a.slotIndex - b.slotIndex
  );
  return sorted.find((m) => m.status === 'ready') ?? null;
}

export interface TournamentProgressSummary {
  playableMatches: number;
  completedPlayableMatches: number;
  remainingPlayableMatches: number;
  awaitingDecisionCount: number;
  percentComplete: number;
  currentRoundLabel: string;
}

export function getTournamentProgress(tournament: TournamentState): TournamentProgressSummary {
  const playable = tournament.matches.filter((m) => !(m.akaIsBye || m.aoIsBye));
  const completed = playable.filter((m) => m.status === 'completed');
  const awaiting = playable.filter((m) => m.status === 'awaiting_decision');
  const nextOpen = playable.find((m) => m.status !== 'completed');
  const playableCount = playable.length;
  const completedCount = completed.length;
  return {
    playableMatches: playableCount,
    completedPlayableMatches: completedCount,
    remainingPlayableMatches: Math.max(0, playableCount - completedCount),
    awaitingDecisionCount: awaiting.length,
    percentComplete:
      playableCount === 0 ? 100 : Math.round((completedCount / playableCount) * 100),
    currentRoundLabel: tournament.champion
      ? 'Completed'
      : nextOpen?.roundLabel ?? 'Final',
  };
}
