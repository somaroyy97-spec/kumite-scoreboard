import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { MAX_NAME_LENGTH, MAX_PENALTIES_PER_CATEGORY } from '../core/matchEngine';
import type { PenaltyCategory, PenaltyCounts, PointValue, Side } from '../core/types';

interface ScoreCardProps {
  side: Side;
  name: string;
  score: number;
  penalties: PenaltyCounts;
  disabled: boolean;
  isWinner: boolean;
  flashSeq: number;
  onNameChange: (value: string) => void;
  onAddScore: (points: PointValue) => void;
  onAddPenalty: (category: PenaltyCategory) => void;
  onRemovePenalty: (category: PenaltyCategory) => void;
}

const POINTS: ReadonlyArray<{ value: PointValue; term: string; akaKey: string; aoKey: string }> = [
  { value: 1, term: 'Yuko', akaKey: '1', aoKey: '7' },
  { value: 2, term: 'Waza-ari', akaKey: '2', aoKey: '8' },
  { value: 3, term: 'Ippon', akaKey: '3', aoKey: '9' },
];

export const ScoreCard: React.FC<ScoreCardProps> = ({
  side,
  name,
  score,
  penalties,
  disabled,
  isWinner,
  flashSeq,
  onNameChange,
  onAddScore,
  onAddPenalty,
  onRemovePenalty,
}) => {
  const isAka = side === 'aka';
  const sideCode = isAka ? 'AKA' : 'AO';
  const colorLabel = isAka ? 'Red' : 'Blue';

  const cardClasses = isAka
    ? `bg-[#211214] border ${isWinner ? 'border-[#E6392E]' : 'border-[#4A1E23]'}`
    : `bg-[#101929] border ${isWinner ? 'border-[#2B7BF0]' : 'border-[#1E3557]'}`;

  const headerTextClass = isAka ? 'text-[#F87171]' : 'text-[#60A5FA]';
  const inputBgClass = isAka
    ? 'bg-[#170C0E] border-[#4A2126] focus:border-[#E6392E] placeholder:text-[#A37B7F]'
    : 'bg-[#0B121F] border-[#1F385C] focus:border-[#2B7BF0] placeholder:text-[#7891B5]';

  const pointButtonBase = isAka
    ? 'bg-[#8F1D22] hover:bg-[#A62127] active:bg-[#7A181C] border-[#B83238] text-white'
    : 'bg-[#174694] hover:bg-[#1D54B0] active:bg-[#13397A] border-[#2C64C4] text-white';

  const penaltyChipBg = isAka
    ? 'bg-[#180D0F] border-[#3D1B20]'
    : 'bg-[#0B121E] border-[#1B2F4D]';

  const penaltyActiveDot = isAka ? 'bg-[#EF4444]' : 'bg-[#3B82F6]';

  return (
    <section
      aria-label={`${sideCode} (${colorLabel}) score and controls`}
      className={`flex h-full flex-col justify-between rounded-lg p-3 sm:p-4 lg:p-5 transition-colors ${cardClasses}`}
    >
      {/* Top Identity Row & Editable Athlete Name */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider">
            <span className={headerTextClass}>{sideCode}</span>
            <span className="text-[#566070]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#B8C0CE]">{colorLabel}</span>
          </div>
          {isWinner && (
            <span className={`text-xs font-semibold ${headerTextClass}`}>Winner</span>
          )}
        </div>

        <label className="block">
          <span className="sr-only">{sideCode} athlete name</span>
          <input
            type="text"
            value={name}
            maxLength={MAX_NAME_LENGTH}
            disabled={disabled}
            onChange={(e) => onNameChange(e.target.value)}
            placeholder={sideCode}
            aria-label={`${sideCode} athlete name`}
            className={`w-full rounded-md border px-2.5 py-2 text-sm font-semibold text-[#F4F6F9] transition-colors disabled:opacity-60 sm:px-3 sm:text-base ${inputBgClass}`}
          />
        </label>
      </div>

      {/* Monumental Tabular Score Readout */}
      <div className="my-3 flex flex-col items-center justify-center py-2 sm:my-5 sm:py-4">
        <div
          key={flashSeq}
          data-testid={`score-${side}`}
          aria-label={`${sideCode} score ${score}`}
          className={`font-scoreboard text-[4.5rem] leading-[0.9] font-bold tracking-tight text-[#F9FAFB] sm:text-[6.25rem] lg:text-[7.75rem] ${
            flashSeq > 0 ? 'animate-score-pop' : ''
          }`}
        >
          {score}
        </div>
      </div>

      {/* Large +1 / +2 / +3 Scoring Buttons — Full-width stacked on narrow/tablet cards, 3-col on desktop */}
      <div className="flex flex-col gap-2.5">
        <div className="grid grid-cols-1 gap-2 lg:grid-cols-3 lg:gap-2.5">
          {POINTS.map((pt) => {
            const shortcut = isAka ? pt.akaKey : pt.aoKey;
            return (
              <button
                key={pt.value}
                type="button"
                disabled={disabled}
                onClick={() => onAddScore(pt.value)}
                aria-label={`Add ${pt.value} ${pt.value === 1 ? 'point' : 'points'} (${pt.term}) to ${sideCode}`}
                className={`group flex min-h-[48px] min-w-[44px] flex-row items-center justify-between rounded-md border px-3 py-2 transition-colors disabled:cursor-not-allowed disabled:opacity-45 lg:min-h-[68px] lg:flex-col lg:justify-center lg:px-2 lg:py-3 ${pointButtonBase}`}
              >
                <span className="font-scoreboard text-2xl leading-none font-bold sm:text-3xl">
                  +{pt.value}
                </span>
                <span className="text-xs font-medium text-white/90 whitespace-nowrap lg:mt-1 lg:text-[11px]">
                  {pt.term}
                  <span className="hidden xl:inline text-white/65"> · {shortcut}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Compact Sparring Penalty Controls (C1 / C2) with >=44x44px touch targets */}
        <div className="mt-1 grid grid-cols-1 gap-1.5 border-t border-white/10 pt-2 xl:grid-cols-2 xl:gap-2">
          {(['C1', 'C2'] as const).map((cat) => {
            const count = penalties[cat];
            return (
              <div
                key={cat}
                className={`flex flex-col gap-1.5 rounded-md border px-2 py-2 sm:flex-row sm:items-center sm:justify-between ${penaltyChipBg}`}
              >
                <div className="flex items-center justify-between sm:block sm:min-w-0">
                  <div className="text-[11px] font-semibold text-[#C9D1DE]">{cat}</div>
                  <div className="flex items-center gap-1 sm:mt-1" aria-hidden="true">
                    {Array.from({ length: MAX_PENALTIES_PER_CATEGORY }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 w-2 rounded-[1px] sm:w-2.5 ${
                          idx < count ? penaltyActiveDot : 'bg-white/15'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:flex sm:items-center sm:gap-1 sm:shrink-0">
                  <button
                    type="button"
                    disabled={disabled || count <= 0}
                    onClick={() => onRemovePenalty(cat)}
                    aria-label={`Remove ${cat} penalty from ${sideCode}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border border-white/10 bg-white/5 text-[#CBD5E1] transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Minus className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={disabled || count >= MAX_PENALTIES_PER_CATEGORY}
                    onClick={() => onAddPenalty(cat)}
                    aria-label={`Add ${cat} penalty to ${sideCode}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
