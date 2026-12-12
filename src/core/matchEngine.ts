import type {
  BracketLink,
  DurationValidation,
  FinishReason,
  MatchResult,
  MatchState,
  MatchSummary,
  PenaltyCategory,
  PointValue,
  ScoreEvent,
  Side,
} from './types';

export const DEFAULT_DURATION_MS = 180_000; // 3:00 standard sparring bout
export const MIN_DURATION_SEC = 10;
export const MAX_DURATION_SEC = 1800; // 30:00
export const MAX_NAME_LENGTH = 40;
export const MAX_PENALTIES_PER_CATEGORY = 4;

export const DURATION_PRESETS: ReadonlyArray<{ label: string; seconds: number }> = [
  { label: '1:00', seconds: 60 },
  { label: '1:30', seconds: 90 },
  { label: '2:00', seconds: 120 },
  { label: '3:00', seconds: 180 },
];

let idSequence = 0;

export function generateId(prefix: string, now: number = Date.now()): string {
  idSequence = (idSequence + 1) % 100_000;
  const rand = Math.floor(Math.random() * 0xffff)
    .toString(16)
    .padStart(4, '0');
  return `${prefix}_${now.toString(36)}_${idSequence.toString(36)}_${rand}`;
}

export function sanitizeAthleteName(raw: string): string {
  // Strip control characters and collapse runs of spaces while keeping normal typing natural
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '');
  return cleaned.slice(0, MAX_NAME_LENGTH);
}

export function getDisplayName(name: string, side: Side): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return side === 'aka' ? 'AKA' : 'AO';
  }
  return trimmed;
}

export function validateCustomDuration(minutesRaw: string, secondsRaw: string): DurationValidation {
  const minText = minutesRaw.trim();
  const secText = secondsRaw.trim();
  if (minText === '' && secText === '') {
    return { valid: false, error: 'Enter minutes or seconds.' };
  }
  if (!/^\d+$/.test(minText || '0') || !/^\d+$/.test(secText || '0')) {
    return { valid: false, error: 'Duration must use whole numbers.' };
  }
  const minutes = minText === '' ? 0 : Number.parseInt(minText, 10);
  const seconds = secText === '' ? 0 : Number.parseInt(secText, 10);
  if (seconds > 59 && minText !== '') {
    return { valid: false, error: 'Seconds must be between 0 and 59.' };
  }
  const totalSeconds = minutes * 60 + seconds;
  if (totalSeconds < MIN_DURATION_SEC) {
    return { valid: false, error: `Minimum duration is ${MIN_DURATION_SEC} seconds.` };
  }
  if (totalSeconds > MAX_DURATION_SEC) {
    return { valid: false, error: 'Maximum duration is 30 minutes (30:00).' };
  }
  return { valid: true, valueMs: totalSeconds * 1000 };
}

export function createInitialMatchState(
  options: {
    matchNumber?: number;
    durationMs?: number;
    akaName?: string;
    aoName?: string;
    bracketLink?: BracketLink | null;
    now?: number;
  } = {}
): MatchState {
  const now = options.now ?? Date.now();
  const durationMs = clampDurationMs(options.durationMs ?? DEFAULT_DURATION_MS);
  return {
    matchId: generateId('match', now),
    matchNumber: options.matchNumber ?? 1,
    phase: 'ready',
    durationMs,
    remainingMs: durationMs,
    deadlineMs: null,
    startedAt: null,
    finishedAt: null,
    akaName: sanitizeAthleteName(options.akaName ?? 'AKA'),
    aoName: sanitizeAthleteName(options.aoName ?? 'AO'),
    akaScore: 0,
    aoScore: 0,
    akaPenalties: { C1: 0, C2: 0 },
    aoPenalties: { C1: 0, C2: 0 },
    events: [],
    finishReason: null,
    bracketLink: options.bracketLink ?? null,
    updatedAt: now,
  };
}

export function clampDurationMs(ms: number): number {
  if (!Number.isFinite(ms)) return DEFAULT_DURATION_MS;
  const rounded = Math.round(ms);
  return Math.max(MIN_DURATION_SEC * 1000, Math.min(MAX_DURATION_SEC * 1000, rounded));
}

export function getRemainingMs(match: MatchState, now: number): number {
  if (match.phase === 'running' && match.deadlineMs !== null) {
    return Math.max(0, match.deadlineMs - now);
  }
  return Math.max(0, Math.min(match.durationMs, match.remainingMs));
}

export function getElapsedMs(match: MatchState, now: number): number {
  const remaining = getRemainingMs(match, now);
  return Math.max(0, match.durationMs - remaining);
}

export function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.ceil(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatElapsedClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function determineResult(akaScore: number, aoScore: number): MatchResult {
  if (akaScore > aoScore) return 'aka';
  if (aoScore > akaScore) return 'ao';
  return 'draw';
}

export function buildMatchSummary(match: MatchState, reason: FinishReason, now: number): MatchSummary {
  const remainingMs = reason === 'timeout' ? 0 : getRemainingMs(match, now);
  const elapsedMs = Math.max(0, match.durationMs - remainingMs);
  const finishedAt = match.finishedAt ?? now;
  return {
    matchId: match.matchId,
    matchNumber: match.matchNumber,
    akaName: getDisplayName(match.akaName, 'aka'),
    aoName: getDisplayName(match.aoName, 'ao'),
    akaScore: match.akaScore,
    aoScore: match.aoScore,
    akaPenalties: { ...match.akaPenalties },
    aoPenalties: { ...match.aoPenalties },
    result: determineResult(match.akaScore, match.aoScore),
    finishReason: reason,
    durationMs: match.durationMs,
    elapsedMs,
    remainingMs,
    startedAt: match.startedAt,
    finishedAt,
    events: [...match.events],
    bracketLink: match.bracketLink ? { ...match.bracketLink } : null,
  };
}

export function archiveSummaryIdempotent(
  history: MatchSummary[],
  summary: MatchSummary
): { history: MatchSummary[]; archived: boolean } {
  if (history.some((item) => item.matchId === summary.matchId)) {
    return { history, archived: false };
  }
  return { history: [summary, ...history], archived: true };
}

export function startOrToggleClock(
  match: MatchState,
  history: MatchSummary[],
  now: number
): { match: MatchState; history: MatchSummary[]; didFinish: boolean } {
  if (match.phase === 'finished') {
    return { match, history, didFinish: false };
  }

  if (match.phase === 'ready') {
    const rem = Math.max(0, match.remainingMs);
    if (rem === 0) {
      return finishMatch(match, history, 'timeout', now);
    }
    return {
      match: {
        ...match,
        phase: 'running',
        deadlineMs: now + rem,
        startedAt: match.startedAt ?? now,
        updatedAt: now,
      },
      history,
      didFinish: false,
    };
  }

  if (match.phase === 'running') {
    const rem = getRemainingMs(match, now);
    if (rem <= 0) {
      return finishMatch(match, history, 'timeout', now);
    }
    return {
      match: {
        ...match,
        phase: 'paused',
        remainingMs: rem,
        deadlineMs: null,
        updatedAt: now,
      },
      history,
      didFinish: false,
    };
  }

  // paused -> resume
  const rem = Math.max(0, match.remainingMs);
  if (rem <= 0) {
    return finishMatch(match, history, 'timeout', now);
  }
  return {
    match: {
      ...match,
      phase: 'running',
      deadlineMs: now + rem,
      updatedAt: now,
    },
    history,
    didFinish: false,
  };
}

export function reconcileClock(
  match: MatchState,
  history: MatchSummary[],
  now: number
): { match: MatchState; history: MatchSummary[]; didFinish: boolean } {
  if (match.phase !== 'running' || match.deadlineMs === null) {
    return { match, history, didFinish: false };
  }
  if (now < match.deadlineMs) {
    return { match, history, didFinish: false };
  }
  return finishMatch(match, history, 'timeout', match.deadlineMs);
}

export function finishMatch(
  match: MatchState,
  history: MatchSummary[],
  reason: FinishReason,
  now: number
): { match: MatchState; history: MatchSummary[]; didFinish: boolean } {
  if (match.phase === 'finished') {
    const existing = history.some((h) => h.matchId === match.matchId);
    if (existing) {
      return { match, history, didFinish: false };
    }
    const summary = buildMatchSummary(match, match.finishReason ?? reason, now);
    const archived = archiveSummaryIdempotent(history, summary);
    return { match, history: archived.history, didFinish: false };
  }

  const remainingMs = reason === 'timeout' ? 0 : getRemainingMs(match, now);
  const finishedMatch: MatchState = {
    ...match,
    phase: 'finished',
    remainingMs,
    deadlineMs: null,
    finishedAt: now,
    finishReason: reason,
    updatedAt: now,
  };
  const summary = buildMatchSummary(finishedMatch, reason, now);
  const archived = archiveSummaryIdempotent(history, summary);
  return {
    match: finishedMatch,
    history: archived.history,
    didFinish: true,
  };
}

export function addScore(
  match: MatchState,
  side: Side,
  points: PointValue,
  now: number
): MatchState {
  if (match.phase === 'finished') {
    return match;
  }
  const nextAka = side === 'aka' ? match.akaScore + points : match.akaScore;
  const nextAo = side === 'ao' ? match.aoScore + points : match.aoScore;
  const event: ScoreEvent = {
    kind: 'score',
    id: generateId('evt', now),
    side,
    points,
    matchTimeMs: getRemainingMs(match, now),
    resultingAka: nextAka,
    resultingAo: nextAo,
    createdAt: now,
  };
  return {
    ...match,
    akaScore: nextAka,
    aoScore: nextAo,
    events: [...match.events, event],
    updatedAt: now,
  };
}

export function undoLastScore(match: MatchState, now: number): { match: MatchState; undone: ScoreEvent | null } {
  if (match.phase === 'finished') {
    return { match, undone: null };
  }
  let targetIndex = -1;
  for (let i = match.events.length - 1; i >= 0; i--) {
    if (match.events[i].kind === 'score') {
      targetIndex = i;
      break;
    }
  }
  if (targetIndex === -1) {
    return { match, undone: null };
  }
  const removed = match.events[targetIndex] as ScoreEvent;
  const nextEvents = [
    ...match.events.slice(0, targetIndex),
    ...match.events.slice(targetIndex + 1),
  ];

  // Recompute scores deterministically from remaining score events so state stays consistent
  let akaScore = 0;
  let aoScore = 0;
  for (const ev of nextEvents) {
    if (ev.kind === 'score') {
      if (ev.side === 'aka') akaScore += ev.points;
      else aoScore += ev.points;
    }
  }

  return {
    match: {
      ...match,
      akaScore,
      aoScore,
      events: nextEvents,
      updatedAt: now,
      // Explicitly preserve phase, deadlineMs, and remainingMs untouched
    },
    undone: removed,
  };
}

export function addPenalty(
  match: MatchState,
  side: Side,
  category: PenaltyCategory,
  now: number
): MatchState {
  if (match.phase === 'finished') {
    return match;
  }
  const currentPenalties = side === 'aka' ? match.akaPenalties : match.aoPenalties;
  if (currentPenalties[category] >= MAX_PENALTIES_PER_CATEGORY) {
    return match;
  }
  const nextLevel = currentPenalties[category] + 1;
  const nextPenalties = { ...currentPenalties, [category]: nextLevel };
  const event = {
    kind: 'penalty' as const,
    id: generateId('pen', now),
    side,
    category,
    level: nextLevel,
    matchTimeMs: getRemainingMs(match, now),
    createdAt: now,
  };
  return {
    ...match,
    akaPenalties: side === 'aka' ? nextPenalties : match.akaPenalties,
    aoPenalties: side === 'ao' ? nextPenalties : match.aoPenalties,
    events: [...match.events, event],
    updatedAt: now,
  };
}

export function removeLastPenalty(
  match: MatchState,
  side: Side,
  category: PenaltyCategory,
  now: number
): MatchState {
  if (match.phase === 'finished') {
    return match;
  }
  const currentPenalties = side === 'aka' ? match.akaPenalties : match.aoPenalties;
  if (currentPenalties[category] <= 0) {
    return match;
  }
  let targetIndex = -1;
  for (let i = match.events.length - 1; i >= 0; i--) {
    const ev = match.events[i];
    if (ev.kind === 'penalty' && ev.side === side && ev.category === category) {
      targetIndex = i;
      break;
    }
  }
  const nextEvents =
    targetIndex === -1
      ? match.events
      : [...match.events.slice(0, targetIndex), ...match.events.slice(targetIndex + 1)];
  const nextPenalties = { ...currentPenalties, [category]: currentPenalties[category] - 1 };
  return {
    ...match,
    akaPenalties: side === 'aka' ? nextPenalties : match.akaPenalties,
    aoPenalties: side === 'ao' ? nextPenalties : match.aoPenalties,
    events: nextEvents,
    updatedAt: now,
  };
}

export function updateAthleteName(
  match: MatchState,
  side: Side,
  rawName: string,
  now: number
): MatchState {
  const sanitized = sanitizeAthleteName(rawName);
  return {
    ...match,
    akaName: side === 'aka' ? sanitized : match.akaName,
    aoName: side === 'ao' ? sanitized : match.aoName,
    updatedAt: now,
  };
}

export function setMatchDuration(
  match: MatchState,
  durationMs: number,
  now: number
): MatchState {
  const clamped = clampDurationMs(durationMs);
  if (match.phase === 'ready') {
    return {
      ...match,
      durationMs: clamped,
      remainingMs: clamped,
      updatedAt: now,
    };
  }
  // If paused or finished, update durationMs and clamp remainingMs
  const nextRemaining = Math.min(clamped, getRemainingMs(match, now));
  return {
    ...match,
    durationMs: clamped,
    remainingMs: nextRemaining,
    deadlineMs: match.phase === 'running' ? now + nextRemaining : null,
    updatedAt: now,
  };
}

export function needsResetConfirmation(match: MatchState): boolean {
  return (
    match.phase !== 'ready' ||
    match.startedAt !== null ||
    match.akaScore > 0 ||
    match.aoScore > 0 ||
    match.events.length > 0
  );
}

export function resetCurrentMatch(match: MatchState, now: number): MatchState {
  return {
    ...match,
    matchId: generateId('match', now),
    phase: 'ready',
    remainingMs: match.durationMs,
    deadlineMs: null,
    startedAt: null,
    finishedAt: null,
    akaScore: 0,
    aoScore: 0,
    akaPenalties: { C1: 0, C2: 0 },
    aoPenalties: { C1: 0, C2: 0 },
    events: [],
    finishReason: null,
    updatedAt: now,
  };
}

export function startNewMatch(
  currentMatch: MatchState,
  options: {
    akaName?: string;
    aoName?: string;
    durationMs?: number;
    bracketLink?: BracketLink | null;
    now?: number;
  } = {}
): MatchState {
  const now = options.now ?? Date.now();
  return createInitialMatchState({
    matchNumber: currentMatch.matchNumber + 1,
    durationMs: options.durationMs ?? currentMatch.durationMs,
    akaName: options.akaName ?? 'AKA',
    aoName: options.aoName ?? 'AO',
    bracketLink: options.bracketLink ?? null,
    now,
  });
}

export function hasScoreEvents(match: MatchState): boolean {
  return match.events.some((ev) => ev.kind === 'score');
}

export function isFreshMatch(match: MatchState): boolean {
  return (
    match.phase === 'ready' &&
    match.startedAt === null &&
    match.akaScore === 0 &&
    match.aoScore === 0 &&
    match.events.length === 0 &&
    match.akaPenalties.C1 === 0 &&
    match.akaPenalties.C2 === 0 &&
    match.aoPenalties.C1 === 0 &&
    match.aoPenalties.C2 === 0
  );
}

export function shouldShowLaunchSplash(
  match: MatchState,
  hasSeenSessionIntro: boolean
): boolean {
  if (hasSeenSessionIntro) return false;
  // Bypass splash when restoring an active match (running, paused, or in-progress scoring)
  if (
    match.phase === 'running' ||
    match.phase === 'paused' ||
    (match.phase !== 'finished' && (match.startedAt !== null || match.events.length > 0))
  ) {
    return false;
  }
  return true;
}

