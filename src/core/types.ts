export type Side = 'aka' | 'ao';

export type MatchPhase = 'ready' | 'running' | 'paused' | 'finished';

export type PointValue = 1 | 2 | 3;

export type PenaltyCategory = 'C1' | 'C2';

export type MatchResult = 'aka' | 'ao' | 'draw';

export type FinishReason = 'manual' | 'timeout';

export type MotionPreference = 'system' | 'reduced' | 'full';

export interface PenaltyCounts {
  C1: number;
  C2: number;
}

export interface ScoreEvent {
  kind: 'score';
  id: string;
  side: Side;
  points: PointValue;
  matchTimeMs: number;
  resultingAka: number;
  resultingAo: number;
  createdAt: number;
}

export interface PenaltyEvent {
  kind: 'penalty';
  id: string;
  side: Side;
  category: PenaltyCategory;
  level: number;
  matchTimeMs: number;
  createdAt: number;
}

export type MatchEvent = ScoreEvent | PenaltyEvent;

export interface BracketLink {
  tournamentId: string;
  bracketMatchId: string;
  roundIndex: number;
  slotIndex: number;
  roundLabel: string;
}

export interface MatchState {
  matchId: string;
  matchNumber: number;
  phase: MatchPhase;
  durationMs: number;
  remainingMs: number;
  deadlineMs: number | null;
  startedAt: number | null;
  finishedAt: number | null;
  akaName: string;
  aoName: string;
  akaScore: number;
  aoScore: number;
  akaPenalties: PenaltyCounts;
  aoPenalties: PenaltyCounts;
  events: MatchEvent[];
  finishReason: FinishReason | null;
  bracketLink: BracketLink | null;
  updatedAt: number;
}

export interface MatchSummary {
  matchId: string;
  matchNumber: number;
  akaName: string;
  aoName: string;
  akaScore: number;
  aoScore: number;
  akaPenalties: PenaltyCounts;
  aoPenalties: PenaltyCounts;
  result: MatchResult;
  finishReason: FinishReason;
  durationMs: number;
  elapsedMs: number;
  remainingMs: number;
  startedAt: number | null;
  finishedAt: number;
  events: MatchEvent[];
  bracketLink: BracketLink | null;
}

export type BracketMatchStatus =
  | 'pending'
  | 'ready'
  | 'active'
  | 'awaiting_decision'
  | 'completed';

export interface TournamentMatch {
  id: string;
  roundIndex: number;
  slotIndex: number;
  roundLabel: string;
  akaName: string | null;
  aoName: string | null;
  akaIsBye: boolean;
  aoIsBye: boolean;
  winner: Side | null;
  winnerName: string | null;
  akaScore: number | null;
  aoScore: number | null;
  linkedMatchId: string | null;
  status: BracketMatchStatus;
  nextMatchId: string | null;
  nextSlotSide: Side | null;
}

export interface TournamentState {
  id: string;
  name: string;
  size: 4 | 8 | 16;
  createdAt: number;
  updatedAt: number;
  matches: TournamentMatch[];
  champion: string | null;
}

export interface SettingsState {
  soundEnabled: boolean;
  soundVolume: number;
  motionPreference: MotionPreference;
}

export interface PersistedState {
  schemaVersion: 1;
  match: MatchState;
  history: MatchSummary[];
  tournament: TournamentState | null;
  settings: SettingsState;
  revision: number;
}

export interface DurationValidation {
  valid: boolean;
  valueMs?: number;
  error?: string;
}
