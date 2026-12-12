import React from 'react';
import { Flag, HelpCircle, Pause, Play, PlusCircle, RotateCcw, SlidersHorizontal, Trophy } from 'lucide-react';
import {
  determineResult,
  formatElapsedClock,
  getDisplayName,
  hasScoreEvents,
  isFreshMatch,
} from '../core/matchEngine';
import type { WarningCueId } from '../core/audioCues';
import type { MatchState, Side, TournamentMatch } from '../core/types';
import { useClockDisplay } from '../hooks/useClockDisplay';

interface ClockCenterPanelProps {
  match: MatchState;
  disabled: boolean;
  nextReadyBracketMatch: TournamentMatch | null;
  awaitingDrawBracketMatch: TournamentMatch | null;
  onToggleClock: () => void;
  onExpire: () => void;
  onWarningCue?: (cue: WarningCueId) => void;
  onUndoLastScore: () => void;
  onFinishMatch: () => void;
  onNewMatch: () => void;
  onLoadNextBracketMatch: (match: TournamentMatch) => void;
  onResolveBracketDraw: (bracketMatchId: string, side: Side) => void;
  onOpenMatchSetup: () => void;
  onOpenHowToUse: () => void;
}

export const ClockCenterPanel: React.FC<ClockCenterPanelProps> = ({
  match,
  disabled,
  nextReadyBracketMatch,
  awaitingDrawBracketMatch,
  onToggleClock,
  onExpire,
  onWarningCue,
  onUndoLastScore,
  onFinishMatch,
  onNewMatch,
  onLoadNextBracketMatch,
  onResolveBracketDraw,
  onOpenMatchSetup,
  onOpenHowToUse,
}) => {
  const { formatted, isUrgent } = useClockDisplay(match, onExpire, onWarningCue);
  const canUndo = !disabled && match.phase !== 'finished' && hasScoreEvents(match);
  const canFinish = !disabled && match.phase !== 'finished';
  const freshMatch = isFreshMatch(match);

  const primaryLabel =
    match.phase === 'running'
      ? 'Pause'
      : match.phase === 'paused'
        ? 'Resume'
        : 'Start';

  const statusLabel =
    match.phase === 'running'
      ? 'Running'
      : match.phase === 'paused'
        ? 'Paused'
        : match.phase === 'finished'
          ? 'Final'
          : 'Ready';

  const statusTextClass =
    match.phase === 'running'
      ? 'text-[#34D399]'
      : match.phase === 'paused'
        ? 'text-[#FBBF24]'
        : match.phase === 'finished'
          ? 'text-[#F87171]'
          : 'text-[#9BA6B8]';

  const result = determineResult(match.akaScore, match.aoScore);
  const akaLabel = getDisplayName(match.akaName, 'aka');
  const aoLabel = getDisplayName(match.aoName, 'ao');
  const winnerLine =
    result === 'aka'
      ? `${akaLabel} Wins (AKA)`
      : result === 'ao'
        ? `${aoLabel} Wins (AO)`
        : 'Draw';

  const elapsedFormatted = formatElapsedClock(Math.max(0, match.durationMs - match.remainingMs));

  return (
    <section
      aria-label="Match clock and live controls"
      className="flex h-full flex-col justify-between rounded-lg border border-[#2A303C] bg-[#181B21] p-4 sm:p-5"
    >
      {/* Quiet Status Header — Zero Pill Badges */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#9BA6B8]">
        <span>Sparring Scoreboard · Manual Scoring</span>
        <span data-testid="match-phase" className={`font-semibold tracking-wide ${statusTextClass}`}>
          {statusLabel}
        </span>
      </div>

      {/* Central High-Contrast Tabular Clock */}
      <div className="my-4 flex flex-col items-center justify-center py-2 sm:my-6">
        <p
          data-testid="mobile-match-number"
          className="mb-1 text-xs font-semibold tracking-wide text-[#B8C0CE] tabular-nums sm:hidden"
        >
          Match #{match.matchNumber}
          {match.bracketLink ? ` · ${match.bracketLink.roundLabel}` : ''}
        </p>
        <div
          data-testid="match-clock"
          aria-label={`Match clock ${formatted}`}
          className={`font-scoreboard text-[clamp(4.25rem,8vw,7rem)] leading-[0.88] font-bold tracking-tight sm:text-[clamp(3.75rem,7.2vw,7rem)] ${
            isUrgent ? 'text-[#F87171]' : 'text-[#F9FAFB]'
          }`}
        >
          {formatted}
        </div>
        {match.bracketLink && (
          <p className="mt-2 hidden text-xs font-medium text-[#93C5FD] sm:block">
            Tournament · {match.bracketLink.roundLabel}
          </p>
        )}
      </div>

      {/* Finished Match Summary OR Primary Clock Controls */}
      {match.phase === 'finished' ? (
        <div className="animate-finish-reveal flex flex-col gap-3 border-t border-[#282E3A] pt-4">
          <div className="text-center">
            <p className="text-xs font-medium text-[#9BA6B8]">
              {match.finishReason === 'timeout' ? 'Time Expired' : 'Match Finished'} · Elapsed{' '}
              <span className="tabular-nums text-[#E5E9F0]">{elapsedFormatted}</span>
            </p>
            <p
              data-testid="match-result"
              className="mt-1 font-scoreboard text-3xl font-bold tracking-wide text-white"
            >
              {winnerLine}
            </p>
            <p className="mt-0.5 text-sm text-[#CBD5E1] tabular-nums">
              {akaLabel} {match.akaScore} – {match.aoScore} {aoLabel}
            </p>
          </div>

          {/* Bracket Tie-Breaker Prompt if an elimination bout ended in a Draw */}
          {awaitingDrawBracketMatch && !disabled && (
            <div className="rounded-md border border-[#47371D] bg-[#211A10] p-3">
              <p className="text-xs font-medium text-[#FCD34D]">
                Elimination draw — choose advancing athlete (Hantei / Senshu):
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onResolveBracketDraw(awaitingDrawBracketMatch.id, 'aka')}
                  className="min-h-[44px] rounded-md border border-[#7F1D1D] bg-[#5C171A] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#7A1E22]"
                >
                  Advance {awaitingDrawBracketMatch.akaName}
                </button>
                <button
                  type="button"
                  onClick={() => onResolveBracketDraw(awaitingDrawBracketMatch.id, 'ao')}
                  className="min-h-[44px] rounded-md border border-[#1E40AF] bg-[#16346E] px-2.5 py-2 text-xs font-semibold text-white hover:bg-[#1D448F]"
                >
                  Advance {awaitingDrawBracketMatch.aoName}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {nextReadyBracketMatch && !disabled && (
              <button
                type="button"
                onClick={() => onLoadNextBracketMatch(nextReadyBracketMatch)}
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md border border-[#2B7BF0] bg-[#1D5ED1] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#256EEB]"
              >
                <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Next Bout: {nextReadyBracketMatch.akaName} vs {nextReadyBracketMatch.aoName}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={disabled}
              onClick={onNewMatch}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-md bg-[#F3F5F8] px-4 py-2.5 text-sm font-semibold text-[#101216] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <PlusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>New Match</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {/* Single Primary Start / Pause / Resume Action */}
          <button
            type="button"
            disabled={disabled}
            onClick={onToggleClock}
            className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-md px-5 py-3 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              match.phase === 'running'
                ? 'border border-[#B45309] bg-[#D97706] text-[#111317] hover:bg-[#F59E0B]'
                : 'bg-[#F3F5F8] text-[#101216] hover:bg-white'
            }`}
          >
            {match.phase === 'running' ? (
              <Pause className="h-5 w-5 shrink-0" aria-hidden="true" />
            ) : (
              <Play className="h-5 w-5 shrink-0" aria-hidden="true" />
            )}
            <span>{primaryLabel}</span>
            <span className="hidden text-xs font-medium opacity-65 lg:inline">· Space</span>
          </button>

          {/* Secondary Live Controls: Undo Last Score + Finish Match — stack on narrow 320px & 768px columns so labels never truncate */}
          <div className="grid grid-cols-1 gap-2 min-[370px]:grid-cols-2 sm:grid-cols-1 xl:grid-cols-2">
            <button
              type="button"
              disabled={!canUndo}
              onClick={onUndoLastScore}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-[#323A49] bg-[#1F242E] px-3 py-2 text-xs font-medium text-[#E5E9F0] transition-colors hover:border-[#495469] hover:bg-[#272E3B] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Undo Last Score</span>
            </button>

            <button
              type="button"
              disabled={!canFinish}
              onClick={onFinishMatch}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-md border border-[#3E3236] bg-[#251C1F] px-3 py-2 text-xs font-medium text-[#FCA5A5] transition-colors hover:border-[#6B2D32] hover:bg-[#332024] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm whitespace-nowrap"
            >
              <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Finish Match</span>
            </button>
          </div>

          {/* Fresh Match Quick Links: Match Setup + How to Use */}
          {freshMatch && (
            <div
              data-testid="fresh-match-helper"
              className="mt-1 flex items-center justify-center gap-1.5 border-t border-[#252B36] pt-1.5 text-xs text-[#9BA6B8]"
            >
              <button
                type="button"
                onClick={onOpenMatchSetup}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded px-2 font-medium text-[#CBD5E1] transition-colors hover:text-white hover:underline underline-offset-4"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#8C96A8]" aria-hidden="true" />
                <span>Match Setup</span>
              </button>
              <span className="text-[#4B5565]" aria-hidden="true">
                ·
              </span>
              <button
                type="button"
                data-testid="fresh-match-howto-link"
                onClick={onOpenHowToUse}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded px-2 font-medium text-[#93C5FD] transition-colors hover:text-[#BFDBFE] hover:underline underline-offset-4"
              >
                <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>How to Use</span>
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
