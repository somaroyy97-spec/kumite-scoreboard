import {
  clampDurationMs,
  createInitialMatchState,
  MAX_PENALTIES_PER_CATEGORY,
  sanitizeAthleteName,
} from './matchEngine';
import type {
  BracketLink,
  MatchEvent,
  MatchPhase,
  MatchState,
  MatchSummary,
  PenaltyCounts,
  PersistedState,
  SettingsState,
  TournamentMatch,
  TournamentState,
} from './types';

export const STORAGE_KEY = 'kumite_scoreboard_state_v1';
export const OPERATOR_LOCK_KEY = 'kumite_operator_lock_v1';
export const SYNC_CHANNEL_NAME = 'kumite_scoreboard_sync_v1';
export const SCHEMA_VERSION = 1 as const;
export const LOCK_TTL_MS = 4500;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface LoadResult {
  state: PersistedState;
  storageAvailable: boolean;
  recoveredFromCorruption: boolean;
}

export function createDefaultSettings(): SettingsState {
  return {
    soundEnabled: true,
    soundVolume: 0.85,
    motionPreference: 'system',
  };
}

export function createDefaultPersistedState(now: number = Date.now()): PersistedState {
  return {
    schemaVersion: SCHEMA_VERSION,
    match: createInitialMatchState({ now }),
    history: [],
    tournament: null,
    settings: createDefaultSettings(),
    revision: 0,
  };
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonNegInt(value: unknown): value is number {
  return isFiniteNumber(value) && Number.isInteger(value) && value >= 0;
}

function validatePenaltyCounts(raw: unknown): PenaltyCounts {
  if (!isObject(raw)) return { C1: 0, C2: 0 };
  const c1 = isNonNegInt(raw.C1) ? Math.min(MAX_PENALTIES_PER_CATEGORY, raw.C1) : 0;
  const c2 = isNonNegInt(raw.C2) ? Math.min(MAX_PENALTIES_PER_CATEGORY, raw.C2) : 0;
  return { C1: c1, C2: c2 };
}

function validateBracketLink(raw: unknown): BracketLink | null {
  if (!isObject(raw)) return null;
  if (
    typeof raw.tournamentId !== 'string' ||
    typeof raw.bracketMatchId !== 'string' ||
    !isNonNegInt(raw.roundIndex) ||
    !isNonNegInt(raw.slotIndex) ||
    typeof raw.roundLabel !== 'string'
  ) {
    return null;
  }
  return {
    tournamentId: raw.tournamentId,
    bracketMatchId: raw.bracketMatchId,
    roundIndex: raw.roundIndex,
    slotIndex: raw.slotIndex,
    roundLabel: raw.roundLabel.slice(0, 40),
  };
}

function validateEvents(raw: unknown): MatchEvent[] {
  if (!Array.isArray(raw)) return [];
  const valid: MatchEvent[] = [];
  for (const item of raw) {
    if (!isObject(item) || typeof item.id !== 'string') continue;
    const side = item.side === 'aka' || item.side === 'ao' ? item.side : null;
    if (!side || !isFiniteNumber(item.matchTimeMs) || !isFiniteNumber(item.createdAt)) continue;

    if (item.kind === 'score') {
      const points = item.points === 1 || item.points === 2 || item.points === 3 ? item.points : null;
      if (!points || !isNonNegInt(item.resultingAka) || !isNonNegInt(item.resultingAo)) continue;
      valid.push({
        kind: 'score',
        id: item.id,
        side,
        points,
        matchTimeMs: Math.max(0, item.matchTimeMs),
        resultingAka: item.resultingAka,
        resultingAo: item.resultingAo,
        createdAt: item.createdAt,
      });
    } else if (item.kind === 'penalty') {
      const category = item.category === 'C1' || item.category === 'C2' ? item.category : null;
      if (!category || !isNonNegInt(item.level)) continue;
      valid.push({
        kind: 'penalty',
        id: item.id,
        side,
        category,
        level: Math.min(MAX_PENALTIES_PER_CATEGORY, Math.max(1, item.level)),
        matchTimeMs: Math.max(0, item.matchTimeMs),
        createdAt: item.createdAt,
      });
    }
  }
  return valid;
}

function validateMatchState(raw: unknown, now: number): MatchState | null {
  if (!isObject(raw)) return null;
  if (typeof raw.matchId !== 'string' || raw.matchId.trim().length === 0) return null;
  const phases: MatchPhase[] = ['ready', 'running', 'paused', 'finished'];
  if (typeof raw.phase !== 'string' || !phases.includes(raw.phase as MatchPhase)) return null;
  if (!isNonNegInt(raw.matchNumber) || raw.matchNumber < 1) return null;
  if (!isFiniteNumber(raw.durationMs) || !isFiniteNumber(raw.remainingMs)) return null;
  if (!isNonNegInt(raw.akaScore) || !isNonNegInt(raw.aoScore)) return null;

  const durationMs = clampDurationMs(raw.durationMs);
  const remainingMs = Math.max(0, Math.min(durationMs, raw.remainingMs));
  const phase = raw.phase as MatchPhase;
  const deadlineMs =
    phase === 'running' && isFiniteNumber(raw.deadlineMs) ? raw.deadlineMs : null;

  // If marked running without a valid deadline, safely fall back to paused
  const safePhase: MatchPhase = phase === 'running' && deadlineMs === null ? 'paused' : phase;

  return {
    matchId: raw.matchId,
    matchNumber: raw.matchNumber,
    phase: safePhase,
    durationMs,
    remainingMs,
    deadlineMs,
    startedAt: isFiniteNumber(raw.startedAt) ? raw.startedAt : null,
    finishedAt: isFiniteNumber(raw.finishedAt) ? raw.finishedAt : null,
    akaName: sanitizeAthleteName(typeof raw.akaName === 'string' ? raw.akaName : 'AKA'),
    aoName: sanitizeAthleteName(typeof raw.aoName === 'string' ? raw.aoName : 'AO'),
    akaScore: raw.akaScore,
    aoScore: raw.aoScore,
    akaPenalties: validatePenaltyCounts(raw.akaPenalties),
    aoPenalties: validatePenaltyCounts(raw.aoPenalties),
    events: validateEvents(raw.events),
    finishReason:
      raw.finishReason === 'manual' || raw.finishReason === 'timeout' ? raw.finishReason : null,
    bracketLink: validateBracketLink(raw.bracketLink),
    updatedAt: isFiniteNumber(raw.updatedAt) ? raw.updatedAt : now,
  };
}

function validateHistory(raw: unknown): MatchSummary[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const valid: MatchSummary[] = [];
  for (const item of raw) {
    if (!isObject(item)) continue;
    if (typeof item.matchId !== 'string' || seen.has(item.matchId)) continue;
    if (!isNonNegInt(item.matchNumber) || item.matchNumber < 1) continue;
    if (!isNonNegInt(item.akaScore) || !isNonNegInt(item.aoScore)) continue;
    if (!isFiniteNumber(item.durationMs) || !isFiniteNumber(item.finishedAt)) continue;
    const result =
      item.result === 'aka' || item.result === 'ao' || item.result === 'draw'
        ? item.result
        : null;
    const finishReason =
      item.finishReason === 'manual' || item.finishReason === 'timeout'
        ? item.finishReason
        : 'manual';
    if (!result) continue;
    seen.add(item.matchId);
    const durationMs = clampDurationMs(item.durationMs);
    const remainingMs = isFiniteNumber(item.remainingMs)
      ? Math.max(0, Math.min(durationMs, item.remainingMs))
      : 0;
    const elapsedMs = isFiniteNumber(item.elapsedMs)
      ? Math.max(0, Math.min(durationMs, item.elapsedMs))
      : Math.max(0, durationMs - remainingMs);

    valid.push({
      matchId: item.matchId,
      matchNumber: item.matchNumber,
      akaName: sanitizeAthleteName(typeof item.akaName === 'string' ? item.akaName : 'AKA'),
      aoName: sanitizeAthleteName(typeof item.aoName === 'string' ? item.aoName : 'AO'),
      akaScore: item.akaScore,
      aoScore: item.aoScore,
      akaPenalties: validatePenaltyCounts(item.akaPenalties),
      aoPenalties: validatePenaltyCounts(item.aoPenalties),
      result,
      finishReason,
      durationMs,
      elapsedMs,
      remainingMs,
      startedAt: isFiniteNumber(item.startedAt) ? item.startedAt : null,
      finishedAt: item.finishedAt,
      events: validateEvents(item.events),
      bracketLink: validateBracketLink(item.bracketLink),
    });
  }
  return valid;
}

function validateTournament(raw: unknown): TournamentState | null {
  if (!isObject(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return null;
  if (raw.size !== 4 && raw.size !== 8 && raw.size !== 16) return null;
  if (!Array.isArray(raw.matches) || raw.matches.length === 0) return null;

  const validStatuses = new Set(['pending', 'ready', 'active', 'awaiting_decision', 'completed']);
  const matches: TournamentMatch[] = [];
  for (const m of raw.matches) {
    if (!isObject(m) || typeof m.id !== 'string') return null;
    if (!isNonNegInt(m.roundIndex) || !isNonNegInt(m.slotIndex)) return null;
    if (typeof m.roundLabel !== 'string' || !validStatuses.has(String(m.status))) return null;
    matches.push({
      id: m.id,
      roundIndex: m.roundIndex,
      slotIndex: m.slotIndex,
      roundLabel: m.roundLabel.slice(0, 40),
      akaName: typeof m.akaName === 'string' ? sanitizeAthleteName(m.akaName) : null,
      aoName: typeof m.aoName === 'string' ? sanitizeAthleteName(m.aoName) : null,
      akaIsBye: Boolean(m.akaIsBye),
      aoIsBye: Boolean(m.aoIsBye),
      winner: m.winner === 'aka' || m.winner === 'ao' ? m.winner : null,
      winnerName: typeof m.winnerName === 'string' ? sanitizeAthleteName(m.winnerName) : null,
      akaScore: isNonNegInt(m.akaScore) ? m.akaScore : null,
      aoScore: isNonNegInt(m.aoScore) ? m.aoScore : null,
      linkedMatchId: typeof m.linkedMatchId === 'string' ? m.linkedMatchId : null,
      status: m.status as TournamentMatch['status'],
      nextMatchId: typeof m.nextMatchId === 'string' ? m.nextMatchId : null,
      nextSlotSide: m.nextSlotSide === 'aka' || m.nextSlotSide === 'ao' ? m.nextSlotSide : null,
    });
  }

  return {
    id: raw.id,
    name: sanitizeAthleteName(raw.name),
    size: raw.size,
    createdAt: isFiniteNumber(raw.createdAt) ? raw.createdAt : Date.now(),
    updatedAt: isFiniteNumber(raw.updatedAt) ? raw.updatedAt : Date.now(),
    matches,
    champion: typeof raw.champion === 'string' ? sanitizeAthleteName(raw.champion) : null,
  };
}

function validateSettings(raw: unknown): SettingsState {
  const defaults = createDefaultSettings();
  if (!isObject(raw)) return defaults;
  const motion =
    raw.motionPreference === 'system' ||
    raw.motionPreference === 'reduced' ||
    raw.motionPreference === 'full'
      ? raw.motionPreference
      : 'system';
  const soundVolume = isFiniteNumber(raw.soundVolume)
    ? Math.max(0, Math.min(1, raw.soundVolume))
    : defaults.soundVolume;
  return {
    soundEnabled: typeof raw.soundEnabled === 'boolean' ? raw.soundEnabled : defaults.soundEnabled,
    soundVolume,
    motionPreference: motion,
  };
}

export function parsePersistedState(
  rawJson: string | null,
  now: number = Date.now()
): { state: PersistedState; corrupted: boolean } {
  if (!rawJson) {
    return { state: createDefaultPersistedState(now), corrupted: false };
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!isObject(parsed) || parsed.schemaVersion !== SCHEMA_VERSION) {
      return { state: createDefaultPersistedState(now), corrupted: true };
    }
    const match = validateMatchState(parsed.match, now);
    if (!match) {
      return { state: createDefaultPersistedState(now), corrupted: true };
    }
    return {
      state: {
        schemaVersion: SCHEMA_VERSION,
        match,
        history: validateHistory(parsed.history),
        tournament: validateTournament(parsed.tournament),
        settings: validateSettings(parsed.settings),
        revision: isNonNegInt(parsed.revision) ? parsed.revision : 0,
      },
      corrupted: false,
    };
  } catch {
    return { state: createDefaultPersistedState(now), corrupted: true };
  }
}

export function getBrowserStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const testKey = '__kumite_storage_probe__';
    window.localStorage.setItem(testKey, '1');
    window.localStorage.removeItem(testKey);
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadPersistedState(
  storage: StorageLike | null = getBrowserStorage(),
  now: number = Date.now()
): LoadResult {
  if (!storage) {
    return {
      state: createDefaultPersistedState(now),
      storageAvailable: false,
      recoveredFromCorruption: false,
    };
  }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    const { state, corrupted } = parsePersistedState(raw, now);
    return {
      state,
      storageAvailable: true,
      recoveredFromCorruption: corrupted,
    };
  } catch {
    return {
      state: createDefaultPersistedState(now),
      storageAvailable: false,
      recoveredFromCorruption: false,
    };
  }
}

export function savePersistedState(
  state: PersistedState,
  storage: StorageLike | null = getBrowserStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export interface OperatorLockRecord {
  tabId: string;
  heartbeatAt: number;
}

export function readOperatorLock(
  storage: StorageLike | null = getBrowserStorage()
): OperatorLockRecord | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(OPERATOR_LOCK_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      isObject(parsed) &&
      typeof parsed.tabId === 'string' &&
      isFiniteNumber(parsed.heartbeatAt)
    ) {
      return { tabId: parsed.tabId, heartbeatAt: parsed.heartbeatAt };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeOperatorLock(
  tabId: string,
  now: number = Date.now(),
  storage: StorageLike | null = getBrowserStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(OPERATOR_LOCK_KEY, JSON.stringify({ tabId, heartbeatAt: now }));
    return true;
  } catch {
    return false;
  }
}

export function clearOperatorLockIfOwned(
  tabId: string,
  storage: StorageLike | null = getBrowserStorage()
): void {
  if (!storage) return;
  const current = readOperatorLock(storage);
  if (current && current.tabId === tabId) {
    try {
      storage.removeItem(OPERATOR_LOCK_KEY);
    } catch {
      // ignore storage errors on unload
    }
  }
}

export function isLockActiveByOther(
  lock: OperatorLockRecord | null,
  myTabId: string,
  now: number = Date.now()
): boolean {
  if (!lock) return false;
  if (lock.tabId === myTabId) return false;
  return now - lock.heartbeatAt < LOCK_TTL_MS;
}

export type SyncMessage =
  | { type: 'STATE_UPDATE'; senderId: string; state: PersistedState }
  | { type: 'REQUEST_SNAPSHOT'; senderId: string }
  | { type: 'OPERATOR_PING'; senderId: string }
  | { type: 'OPERATOR_PONG'; senderId: string }
  | { type: 'OPERATOR_TAKEOVER'; senderId: string };
