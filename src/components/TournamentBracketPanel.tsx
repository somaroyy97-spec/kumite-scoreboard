import React, { useState } from 'react';
import { Award, CheckCircle2, Play, Plus, Trash2, Trophy } from 'lucide-react';
import { getNextReadyBracketMatch, getTournamentProgress } from '../core/tournament';
import type { Side, TournamentMatch, TournamentState } from '../core/types';

interface TournamentBracketPanelProps {
  tournament: TournamentState | null;
  activeBracketMatchId: string | null;
  disabled: boolean;
  onCreateTournament: (name: string, competitors: string[]) => { ok: boolean; error?: string };
  onLoadBracketMatch: (match: TournamentMatch) => void;
  onResolveBracketDraw: (bracketMatchId: string, winnerSide: Side) => void;
  onClearTournament: () => void;
}

const SAMPLE_ROSTERS: Record<4 | 8, string[]> = {
  4: ['Kenji Sato', 'Haruto Mori', 'Sora Takahashi', 'Ren Kobayashi'],
  8: [
    'Kenji Sato',
    'Haruto Mori',
    'Sora Takahashi',
    'Ren Kobayashi',
    'Yuki Tanaka',
    'Daiki Ito',
    'Kaito Watanabe',
    'Riku Nakamura',
  ],
};

export const TournamentBracketPanel: React.FC<TournamentBracketPanelProps> = ({
  tournament,
  activeBracketMatchId,
  disabled,
  onCreateTournament,
  onLoadBracketMatch,
  onResolveBracketDraw,
  onClearTournament,
}) => {
  const [nameInput, setNameInput] = useState('Dojo Kumite Open');
  const [rosterText, setRosterText] = useState(SAMPLE_ROSTERS[4].join('\n'));
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (disabled) return;
    const names = rosterText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    const res = onCreateTournament(nameInput, names);
    if (!res.ok) {
      setError(res.error ?? 'Unable to create bracket.');
    } else {
      setError(null);
      setConfirmClear(false);
    }
  };

  if (!tournament) {
    const parsedCount = rosterText
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean).length;

    return (
      <div className="rounded-lg border border-[#252A34] bg-[#16191F] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232833] pb-3">
          <div>
            <h2 className="text-base font-semibold text-[#F3F5F8]">
              Single-Elimination Bracket Setup
            </h2>
            <p className="mt-0.5 text-xs text-[#9BA6B8]">
              Enter 2–16 athletes (seeded top to bottom). Winners automatically advance when a linked bout finishes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setRosterText(SAMPLE_ROSTERS[4].join('\n'));
                setError(null);
              }}
              className="min-h-[36px] rounded-md border border-[#323A49] bg-[#1D222B] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#262D39] disabled:opacity-45"
            >
              4-Athlete Preset
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setRosterText(SAMPLE_ROSTERS[8].join('\n'));
                setError(null);
              }}
              className="min-h-[36px] rounded-md border border-[#323A49] bg-[#1D222B] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#262D39] disabled:opacity-45"
            >
              8-Athlete Preset
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 grid gap-4 md:grid-cols-[1fr_1.4fr]">
          <div className="flex flex-col gap-3">
            <label className="block">
              <span className="text-xs font-medium text-[#CBD5E1]">Tournament Name</span>
              <input
                type="text"
                value={nameInput}
                maxLength={40}
                disabled={disabled}
                onChange={(e) => setNameInput(e.target.value)}
                className="mt-1.5 w-full rounded-md border border-[#323A49] bg-[#111317] px-3 py-2 text-sm text-[#F3F5F8] focus:border-[#3B82F6]"
                placeholder="Dojo Kumite Open"
              />
            </label>

            <div className="rounded-md border border-[#232833] bg-[#12151B] p-3 text-xs text-[#9BA6B8]">
              <p className="font-medium text-[#E5E9F0]">Bracket Summary</p>
              <p className="mt-1 tabular-nums">
                {parsedCount} athlete{parsedCount === 1 ? '' : 's'} entered ·{' '}
                {parsedCount <= 4 ? '4-slot' : parsedCount <= 8 ? '8-slot' : '16-slot'} bracket
                {parsedCount >= 2 && parsedCount !== 4 && parsedCount !== 8 && parsedCount !== 16
                  ? ' (top seeds receive automatic Round 1 BYEs)'
                  : ''}
              </p>
            </div>

            {error && (
              <p role="alert" className="text-xs font-medium text-[#F87171]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={disabled}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-[#F3F5F8] px-4 py-2 text-sm font-semibold text-[#101216] transition-colors hover:bg-white disabled:opacity-45"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Generate Bracket</span>
            </button>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-[#CBD5E1]">
              Athletes (one per line, Seed 1 first)
            </span>
            <textarea
              rows={7}
              value={rosterText}
              disabled={disabled}
              onChange={(e) => {
                setRosterText(e.target.value);
                if (error) setError(null);
              }}
              className="mt-1.5 w-full rounded-md border border-[#323A49] bg-[#111317] px-3 py-2 font-sans text-sm leading-relaxed text-[#F3F5F8] focus:border-[#3B82F6]"
              placeholder={'Kenji Sato\nHaruto Mori\nSora Takahashi\nRen Kobayashi'}
            />
          </label>
        </form>
      </div>
    );
  }

  const progress = getTournamentProgress(tournament);
  const nextReady = getNextReadyBracketMatch(tournament);
  const totalRounds = Math.log2(tournament.size);
  const rounds = Array.from({ length: totalRounds }, (_, rIdx) => {
    const matches = tournament.matches
      .filter((m) => m.roundIndex === rIdx)
      .sort((a, b) => a.slotIndex - b.slotIndex);
    return {
      roundIndex: rIdx,
      label: matches[0]?.roundLabel ?? `Round ${rIdx + 1}`,
      matches,
    };
  });

  return (
    <div className="rounded-lg border border-[#252A34] bg-[#16191F] p-4 sm:p-5">
      {/* Header & Progress Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232833] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-[#F3F5F8]">{tournament.name}</h2>
            <span className="text-[#4B5565]" aria-hidden="true">
              ·
            </span>
            <span className="text-xs text-[#9BA6B8] tabular-nums">
              {progress.completedPlayableMatches}/{progress.playableMatches} bouts complete (
              {progress.percentComplete}%)
            </span>
          </div>
          {tournament.champion ? (
            <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[#FBBF24]">
              <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Champion: {tournament.champion}</span>
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-[#9BA6B8]">
              Current stage: {progress.currentRoundLabel}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {nextReady && !disabled && (
            <button
              type="button"
              onClick={() => onLoadBracketMatch(nextReady)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#2B7BF0] bg-[#1D5ED1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256EEB]"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Load Next: {nextReady.akaName} vs {nextReady.aoName}
              </span>
            </button>
          )}

          {!confirmClear ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => setConfirmClear(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-[#3A2B2E] bg-[#21171A] px-3 py-1.5 text-xs font-medium text-[#FCA5A5] hover:bg-[#2D1D21] disabled:opacity-45"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Bracket</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearTournament();
                  setConfirmClear(false);
                }}
                className="min-h-[40px] rounded-md bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#DC2626]"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[40px] rounded-md border border-[#323A49] bg-[#1D222B] px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-[#262D39]"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Horizontal Bracket Tree */}
      <div className="mt-4 overflow-x-auto pb-2">
        <div
          className="grid gap-4"
          style={{
            gridTemplateColumns: `repeat(${rounds.length}, minmax(220px, 1fr))`,
          }}
        >
          {rounds.map((round) => (
            <div key={round.roundIndex} className="flex flex-col gap-3">
              <div className="flex items-center justify-between border-b border-[#252A34] pb-1.5 text-xs font-semibold text-[#9BA6B8]">
                <span>{round.label}</span>
                <span className="tabular-nums">{round.matches.length}</span>
              </div>

              <div className="flex flex-1 flex-col justify-around gap-3">
                {round.matches.map((bm) => {
                  const isActiveOnBoard = bm.id === activeBracketMatchId;
                  const isByeMatch = bm.akaIsBye || bm.aoIsBye;
                  const cardBorder = isActiveOnBoard
                    ? 'border-[#3B82F6] bg-[#131C2B]'
                    : bm.status === 'awaiting_decision'
                      ? 'border-[#D97706] bg-[#1F1A12]'
                      : bm.status === 'completed'
                        ? 'border-[#252C38] bg-[#13161C]'
                        : 'border-[#2B3240] bg-[#191D25]';

                  return (
                    <div key={bm.id} className={`rounded-md border p-3 ${cardBorder}`}>
                      <div className="flex items-center justify-between text-[11px] text-[#8C96A8]">
                        <span>Bout {bm.slotIndex + 1}</span>
                        <span className="font-medium">
                          {isActiveOnBoard
                            ? 'On Scoreboard'
                            : isByeMatch
                              ? 'BYE Advance'
                              : bm.status === 'completed'
                                ? 'Final'
                                : bm.status === 'awaiting_decision'
                                  ? 'Tie-Breaker'
                                  : bm.status === 'ready'
                                    ? 'Ready'
                                    : 'Waiting'}
                        </span>
                      </div>

                      <div className="mt-2 space-y-1.5">
                        {/* AKA Slot */}
                        <div
                          className={`flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs ${
                            bm.winner === 'aka'
                              ? 'bg-[#2C1518] font-semibold text-white'
                              : 'bg-[#12151B] text-[#CBD5E1]'
                          }`}
                        >
                          <span className="truncate">
                            <span className="mr-1.5 text-[10px] font-bold text-[#F87171]">
                              AKA
                            </span>
                            {bm.akaName ?? (bm.akaIsBye ? 'BYE' : 'TBD')}
                          </span>
                          <span className="font-scoreboard text-sm font-bold tabular-nums">
                            {bm.akaScore !== null ? bm.akaScore : '—'}
                          </span>
                        </div>

                        {/* AO Slot */}
                        <div
                          className={`flex items-center justify-between gap-2 rounded px-2 py-1.5 text-xs ${
                            bm.winner === 'ao'
                              ? 'bg-[#12203A] font-semibold text-white'
                              : 'bg-[#12151B] text-[#CBD5E1]'
                          }`}
                        >
                          <span className="truncate">
                            <span className="mr-1.5 text-[10px] font-bold text-[#60A5FA]">
                              AO
                            </span>
                            {bm.aoName ?? (bm.aoIsBye ? 'BYE' : 'TBD')}
                          </span>
                          <span className="font-scoreboard text-sm font-bold tabular-nums">
                            {bm.aoScore !== null ? bm.aoScore : '—'}
                          </span>
                        </div>
                      </div>

                      {/* Contextual Action */}
                      {bm.status === 'ready' && !isActiveOnBoard && !disabled && (
                        <button
                          type="button"
                          onClick={() => onLoadBracketMatch(bm)}
                          className="mt-2.5 inline-flex min-h-[36px] w-full items-center justify-center gap-1.5 rounded border border-[#343D4E] bg-[#222834] px-2.5 py-1.5 text-xs font-medium text-[#F3F5F8] hover:bg-[#2C3444]"
                        >
                          <Play className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Load to Scoreboard</span>
                        </button>
                      )}

                      {bm.status === 'awaiting_decision' && !disabled && (
                        <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => onResolveBracketDraw(bm.id, 'aka')}
                            className="min-h-[36px] rounded border border-[#7F1D1D] bg-[#5C171A] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#7A1E22]"
                          >
                            Advance AKA
                          </button>
                          <button
                            type="button"
                            onClick={() => onResolveBracketDraw(bm.id, 'ao')}
                            className="min-h-[36px] rounded border border-[#1E40AF] bg-[#16346E] px-2 py-1 text-[11px] font-semibold text-white hover:bg-[#1D448F]"
                          >
                            Advance AO
                          </button>
                        </div>
                      )}

                      {bm.status === 'completed' && bm.winnerName && !isByeMatch && (
                        <div className="mt-2 flex items-center gap-1 text-[11px] text-[#34D399]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">Advanced: {bm.winnerName}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {tournament.champion && (
        <div className="mt-4 flex items-center justify-between rounded-md border border-[#5C471F] bg-[#211A0E] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-[#FBBF24]" aria-hidden="true" />
            <div>
              <p className="text-xs text-[#FCD34D]">Tournament Champion</p>
              <p className="font-scoreboard text-2xl font-bold text-white">
                {tournament.champion}
              </p>
            </div>
          </div>
          <span className="text-xs text-[#CBD5E1] tabular-nums">
            {progress.completedPlayableMatches} matches played
          </span>
        </div>
      )}
    </div>
  );
};
