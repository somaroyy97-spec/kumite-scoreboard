import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  HelpCircle,
  History,
  Keyboard,
  Play,
  PlusCircle,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { computeMatchAnalytics, exportMatchesToCsv } from '../core/analytics';
import {
  DURATION_PRESETS,
  formatClock,
  formatElapsedClock,
  MAX_NAME_LENGTH,
  needsResetConfirmation,
  validateCustomDuration,
} from '../core/matchEngine';
import type {
  MatchState,
  MatchSummary,
  MotionPreference,
  SettingsState,
  Side,
} from '../core/types';
import type { PWAState } from '../hooks/usePWA';
import {
  playFinalBuzzer,
  playMatchStartChime,
  playWarningAlert,
} from '../utils/audio';
import { PWAInstallButton } from './PWAInstallButton';

export type DrawerSection = 'setup' | 'history' | 'howto' | 'shortcuts' | 'settings';

interface OperatorDrawerProps {
  isOpen: boolean;
  initialSection?: DrawerSection;
  match: MatchState;
  history: MatchSummary[];
  settings: SettingsState;
  pwa: PWAState;
  readOnly: boolean;
  triggerRef: React.RefObject<HTMLButtonElement | null>;
  onClose: () => void;
  onNameChange: (side: Side, name: string) => void;
  onDurationChange: (durationMs: number) => void;
  onResetMatch: () => void;
  onNewMatch: () => void;
  onSetSoundEnabled: (enabled: boolean) => void;
  onSetSoundVolume: (volume: number) => void;
  onSetMotionPreference: (pref: MotionPreference) => void;
  onReplayIntro: () => void;
  onClearHistory: () => void;
}

const SECTIONS: ReadonlyArray<{
  id: DrawerSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'setup', label: 'Match Setup', icon: SlidersHorizontal },
  { id: 'history', label: 'Match History', icon: History },
  { id: 'howto', label: 'How to Use', icon: HelpCircle },
  { id: 'shortcuts', label: 'Keyboard Shortcuts', icon: Keyboard },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const OperatorDrawer: React.FC<OperatorDrawerProps> = ({
  isOpen,
  initialSection = 'setup',
  match,
  history,
  settings,
  pwa,
  readOnly,
  triggerRef,
  onClose,
  onNameChange,
  onDurationChange,
  onResetMatch,
  onNewMatch,
  onSetSoundEnabled,
  onSetSoundVolume,
  onSetMotionPreference,
  onReplayIntro,
  onClearHistory,
}) => {
  const [section, setSection] = useState<DrawerSection>(initialSection);
  const [customMin, setCustomMin] = useState<string>(String(Math.floor(match.durationMs / 60_000)));
  const [customSec, setCustomSec] = useState<string>(
    String(Math.floor((match.durationMs % 60_000) / 1000)).padStart(2, '0')
  );
  const [durationError, setDurationError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);

  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const tabButtonRefs = useRef<Partial<Record<DrawerSection, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
      setConfirmReset(false);
      setConfirmClearHistory(false);
      setDurationError(null);
      setCustomMin(String(Math.floor(match.durationMs / 60_000)));
      setCustomSec(String(Math.floor((match.durationMs % 60_000) / 1000)).padStart(2, '0'));
    }
  }, [isOpen, initialSection, match.durationMs]);

  useEffect(() => {
    if (!isOpen) return;
    tabButtonRefs.current[section]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [isOpen, section]);

  // Focus containment, Escape key, and focus restoration
  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Focus close button immediately on open
    window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !drawerRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (
          document.activeElement === last ||
          !drawerRef.current.contains(document.activeElement)
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown, true);
      // Restore focus back to the element that opened the drawer (or hamburger fallback)
      window.requestAnimationFrame(() => {
        const opener = previousFocusRef.current;
        if (opener && opener.isConnected) {
          opener.focus();
        } else {
          triggerRef.current?.focus();
        }
      });
    };
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const requiresResetConfirm = needsResetConfirmation(match);

  const handleApplyCustomDuration = (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    const result = validateCustomDuration(customMin, customSec);
    if (!result.valid || !result.valueMs) {
      setDurationError(result.error ?? 'Invalid duration.');
      return;
    }
    setDurationError(null);
    onDurationChange(result.valueMs);
  };

  const handleResetClick = () => {
    if (readOnly) return;
    if (requiresResetConfirm && !confirmReset) {
      setConfirmReset(true);
      return;
    }
    onResetMatch();
    setConfirmReset(false);
    onClose();
  };

  const handleExportCsv = () => {
    const report = computeMatchAnalytics(history);
    const csv = exportMatchesToCsv(history, report);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kumite-match-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-start sm:justify-center sm:px-5 lg:px-6">
      {/* Backdrop */}
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 bg-black/55 sm:bg-black/30"
      />

      {/* Alignment Wrapper: bottom sheet on mobile, right-aligned glass popover under 1120px capsule on sm+ */}
      <div className="relative z-10 flex w-full justify-center sm:max-w-[1120px] sm:justify-end sm:pt-[80px]">
        <div
          ref={drawerRef}
          id="kumite-operator-drawer"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kumite-drawer-title"
          className="glass-panel flex max-h-[86dvh] w-full flex-col overflow-hidden rounded-t-2xl pb-safe sm:max-h-[calc(100dvh-96px)] sm:w-[440px] sm:rounded-2xl sm:pb-0"
        >
          {/* Mobile Sheet Handle */}
          <div
            aria-hidden="true"
            className="mx-auto mt-2.5 mb-0.5 h-1 w-10 shrink-0 rounded-full bg-white/20 sm:hidden"
          />

          {/* Drawer / Popover Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-2.5 sm:px-5 sm:py-3">
            <h2 id="kumite-drawer-title" className="text-base font-semibold text-[#F4F6F9]">
              Console Menu
            </h2>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close menu"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-[#F3F5F8] transition-colors hover:border-white/25 hover:bg-white/[0.13]"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Section Tabs — Single compact scrollable row so short screens keep maximum body height */}
          <nav
            aria-label="Console sections"
            className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/10 bg-black/20 px-2 py-1.5"
          >
            {SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    tabButtonRefs.current[item.id] = el;
                  }}
                  type="button"
                  data-testid={`drawer-tab-${item.id}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setSection(item.id)}
                  className={`flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white/[0.16] text-white'
                      : 'text-[#B8C0CE] hover:bg-white/[0.07] hover:text-[#F4F6F9]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Scrollable Body */}
          <div
            data-testid="drawer-scroll-body"
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 sm:py-5"
          >
          {/* 1. MATCH SETUP */}
          {section === 'setup' && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-[#F3F5F8]">Athlete Names</h3>
                <div className="mt-3 space-y-3">
                  <label className="block">
                    <span className="text-xs font-medium text-[#FCA5A5]">AKA (Red)</span>
                    <input
                      type="text"
                      value={match.akaName}
                      maxLength={MAX_NAME_LENGTH}
                      disabled={readOnly}
                      onChange={(e) => onNameChange('aka', e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#4A2126] bg-[#1A1012] px-3 py-2 text-sm text-white disabled:opacity-50"
                      placeholder="AKA"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[#93C5FD]">AO (Blue)</span>
                    <input
                      type="text"
                      value={match.aoName}
                      maxLength={MAX_NAME_LENGTH}
                      disabled={readOnly}
                      onChange={(e) => onNameChange('ao', e.target.value)}
                      className="mt-1 w-full rounded-md border border-[#1F385C] bg-[#0E1524] px-3 py-2 text-sm text-white disabled:opacity-50"
                      placeholder="AO"
                    />
                  </label>
                </div>
              </div>

              <div className="border-t border-[#252B36] pt-5">
                <h3 className="text-sm font-semibold text-[#F3F5F8]">Duration Presets</h3>
                <p className="mt-0.5 text-xs text-[#8C96A8]">
                  Current duration: <span className="tabular-nums text-[#E5E9F0]">{formatClock(match.durationMs)}</span>
                </p>
                <div className="mt-3 grid grid-cols-4 gap-2">
                  {DURATION_PRESETS.map((preset) => {
                    const isSelected = match.durationMs === preset.seconds * 1000;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={readOnly}
                        onClick={() => {
                          setDurationError(null);
                          onDurationChange(preset.seconds * 1000);
                        }}
                        className={`min-h-[44px] rounded-md border font-scoreboard text-lg font-bold tabular-nums transition-colors disabled:opacity-45 ${
                          isSelected
                            ? 'border-[#F3F5F8] bg-[#F3F5F8] text-[#101216]'
                            : 'border-[#323A49] bg-[#1B2029] text-[#E5E9F0] hover:bg-[#252B38]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>

                <form onSubmit={handleApplyCustomDuration} className="mt-4">
                  <span className="text-xs font-medium text-[#CBD5E1]">
                    Custom Duration (0:10 – 30:00)
                  </span>
                  <div className="mt-1.5 flex items-center gap-2">
                    <label className="flex-1">
                      <span className="sr-only">Minutes</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customMin}
                        disabled={readOnly}
                        onChange={(e) => setCustomMin(e.target.value)}
                        aria-label="Custom minutes"
                        className="w-full rounded-md border border-[#323A49] bg-[#111317] px-3 py-2 text-center text-sm text-white tabular-nums"
                        placeholder="Min"
                      />
                    </label>
                    <span className="font-bold text-[#8C96A8]">:</span>
                    <label className="flex-1">
                      <span className="sr-only">Seconds</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={customSec}
                        disabled={readOnly}
                        onChange={(e) => setCustomSec(e.target.value)}
                        aria-label="Custom seconds"
                        className="w-full rounded-md border border-[#323A49] bg-[#111317] px-3 py-2 text-center text-sm text-white tabular-nums"
                        placeholder="Sec"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={readOnly}
                      className="min-h-[40px] rounded-md border border-[#3B4454] bg-[#222834] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2C3444] disabled:opacity-45"
                    >
                      Apply
                    </button>
                  </div>
                  {durationError && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-[#F87171]">
                      {durationError}
                    </p>
                  )}
                </form>
              </div>

              <div className="border-t border-[#252B36] pt-5">
                <h3 className="text-sm font-semibold text-[#F3F5F8]">Reset Current Match</h3>
                <p className="mt-1 text-xs text-[#8C96A8]">
                  Clears scores, penalties, event log, and resets the clock for Match #{match.matchNumber}. Saved history is preserved.
                </p>

                {confirmReset ? (
                  <div className="mt-3 rounded-md border border-[#6E272C] bg-[#241315] p-3">
                    <p className="text-xs font-medium text-[#FCA5A5]">
                      This match has already started or recorded scoring. Confirm reset?
                    </p>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={handleResetClick}
                        className="min-h-[44px] flex-1 rounded-md bg-[#DC2626] px-3 py-2 text-xs font-semibold text-white hover:bg-[#EF4444]"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="min-h-[44px] flex-1 rounded-md border border-[#3A4354] bg-[#1C212A] px-3 py-2 text-xs font-medium text-[#E5E9F0] hover:bg-[#262D39]"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={handleResetClick}
                    className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[#5B2529] bg-[#261416] px-4 py-2 text-sm font-semibold text-[#FCA5A5] transition-colors hover:bg-[#361B1E] disabled:opacity-45"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Reset Match</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* 2. MATCH HISTORY */}
          {section === 'history' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#9BA6B8] tabular-nums">
                  {history.length} saved {history.length === 1 ? 'match' : 'matches'}
                </p>
                <div className="flex items-center gap-2">
                  {history.length > 0 && (
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#323A49] bg-[#1D222B] px-3 py-1.5 text-xs font-medium text-[#E5E9F0] hover:bg-[#272F3C]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Export CSV</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={readOnly}
                    onClick={() => {
                      onNewMatch();
                      onClose();
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md bg-[#F3F5F8] px-3 py-1.5 text-xs font-semibold text-[#101216] hover:bg-white disabled:opacity-45"
                  >
                    <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>New Match</span>
                  </button>
                </div>
              </div>

              {history.length === 0 ? (
                <div className="rounded-md border border-[#252B36] bg-[#12151B] p-6 text-center">
                  <p className="text-sm font-medium text-[#E5E9F0]">No archived matches yet.</p>
                  <p className="mt-1 text-xs text-[#8C96A8]">
                    Finish a match manually or let the clock reach 00:00 to save its summary here.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {history.map((item) => {
                    const isExpanded = expandedMatchId === item.matchId;
                    const winnerText =
                      item.result === 'aka'
                        ? `${item.akaName} (AKA)`
                        : item.result === 'ao'
                          ? `${item.aoName} (AO)`
                          : 'Draw';
                    const timeText = new Date(item.finishedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    });

                    return (
                      <div
                        key={item.matchId}
                        className="rounded-md border border-[#262C38] bg-[#13161C]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedMatchId(isExpanded ? null : item.matchId)
                          }
                          aria-expanded={isExpanded}
                          className="flex w-full items-center justify-between gap-2 p-3 text-left hover:bg-white/[0.02]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs text-[#8C96A8] tabular-nums">
                              <span>Match #{item.matchNumber}</span>
                              {item.bracketLink && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-[#93C5FD]">
                                    {item.bracketLink.roundLabel}
                                  </span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>{timeText}</span>
                            </div>
                            <p className="mt-1 truncate text-sm font-semibold text-[#F3F5F8]">
                              {item.akaName} vs {item.aoName}
                            </p>
                            <p className="mt-0.5 text-xs text-[#9BA6B8]">
                              Result: <span className="text-[#E5E9F0]">{winnerText}</span> · Elapsed{' '}
                              <span className="tabular-nums">
                                {formatElapsedClock(item.elapsedMs)}
                              </span>
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-scoreboard text-2xl font-bold tabular-nums text-white">
                              <span className="text-[#FCA5A5]">{item.akaScore}</span>
                              <span className="mx-1 text-[#566070]">–</span>
                              <span className="text-[#93C5FD]">{item.aoScore}</span>
                            </span>
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4 text-[#8C96A8]" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-4 w-4 text-[#8C96A8]" aria-hidden="true" />
                            )}
                          </div>
                        </button>

                        {isExpanded && (
                          <div className="border-t border-[#202631] px-3 py-2.5 text-xs text-[#9BA6B8]">
                            <div className="flex flex-wrap justify-between gap-2">
                              <span>
                                Penalties — AKA C1:{item.akaPenalties.C1} C2:{item.akaPenalties.C2} ·
                                AO C1:{item.aoPenalties.C1} C2:{item.aoPenalties.C2}
                              </span>
                              <span>
                                Ended by {item.finishReason === 'timeout' ? 'time expiry' : 'operator'}
                              </span>
                            </div>
                            {item.events.length > 0 && (
                              <ul className="mt-2 space-y-1 border-t border-[#1D222C] pt-2">
                                {item.events.map((ev) => (
                                  <li
                                    key={ev.id}
                                    className="flex items-center justify-between tabular-nums"
                                  >
                                    <span>
                                      <span
                                        className={
                                          ev.side === 'aka' ? 'text-[#FCA5A5]' : 'text-[#93C5FD]'
                                        }
                                      >
                                        {ev.side.toUpperCase()}
                                      </span>{' '}
                                      {ev.kind === 'score'
                                        ? `+${ev.points}`
                                        : `${ev.category} Pen #${ev.level}`}
                                    </span>
                                    <span>
                                      {formatClock(ev.matchTimeMs)}
                                      {ev.kind === 'score'
                                        ? ` (${ev.resultingAka}–${ev.resultingAo})`
                                        : ''}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!readOnly && (
                    <div className="pt-2">
                      {!confirmClearHistory ? (
                        <button
                          type="button"
                          onClick={() => setConfirmClearHistory(true)}
                          className="text-xs font-medium text-[#9BA6B8] underline underline-offset-4 hover:text-[#FCA5A5]"
                        >
                          Clear all saved history
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClearHistory();
                              setConfirmClearHistory(false);
                            }}
                            className="min-h-[36px] rounded bg-[#B91C1C] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Confirm Clear History
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearHistory(false)}
                            className="min-h-[36px] rounded border border-[#323A49] px-3 py-1 text-xs text-[#CBD5E1]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3. HOW TO USE */}
          {section === 'howto' && (
            <section
              aria-labelledby="kumite-howto-heading"
              data-testid="howto-panel"
              className="space-y-4"
            >
              <div className="rounded-md border border-[#252B36] bg-[#12151B] p-4">
                <h3 id="kumite-howto-heading" className="text-sm font-semibold text-[#F3F5F8]">
                  How to Use
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#CBD5E1]">
                  KUMITE is a scoreboard for live karate sparring. Set up the two athletes, start the clock, and record the points awarded to AKA (red) or AO (blue). Open Display to show the clock and scores on a second monitor or projector. When time expires, the result is saved to Match History.
                </p>
              </div>
            </section>
          )}

          {/* 4. KEYBOARD SHORTCUTS */}
          {section === 'shortcuts' && (
            <div className="space-y-4">
              <p className="text-xs leading-relaxed text-[#9BA6B8]">
                Live keyboard shortcuts operate directly on the active operator console. Auto-repeat is ignored. Shortcuts are automatically suspended while typing in text fields, while this menu drawer is open, in read-only console mode, or when Space conflicts with a focused button.
              </p>

              <div className="overflow-hidden rounded-md border border-[#252B36] bg-[#12151B]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#252B36] text-[#8C96A8]">
                      <th scope="col" className="px-3.5 py-2.5">
                        Key
                      </th>
                      <th scope="col" className="px-3.5 py-2.5">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1E232D] text-[#E5E9F0]">
                    <tr>
                      <td className="px-3.5 py-2.5 font-mono font-semibold">Space</td>
                      <td className="px-3.5 py-2.5">Start / Pause / Resume clock</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-[#FCA5A5]">
                        1 / 2 / 3
                      </td>
                      <td className="px-3.5 py-2.5">AKA +1 (Yuko), +2 (Waza-ari), +3 (Ippon)</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-[#93C5FD]">
                        7 / 8 / 9
                      </td>
                      <td className="px-3.5 py-2.5">AO +1 (Yuko), +2 (Waza-ari), +3 (Ippon)</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-mono font-semibold">U</td>
                      <td className="px-3.5 py-2.5">
                        Undo last scoring action (keeps clock running/paused)
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-mono font-semibold">Escape</td>
                      <td className="px-3.5 py-2.5">Close drawer and restore focus</td>
                    </tr>
                    <tr>
                      <td className="px-3.5 py-2.5 font-mono font-semibold">F (Display)</td>
                      <td className="px-3.5 py-2.5">Toggle Fullscreen on Spectator Display</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. SETTINGS */}
          {section === 'settings' && (
            <div className="space-y-6">
              {/* Match Audio & Web Audio Synthesizer */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F3F5F8]">Match Audio Synthesizer</h3>
                  <p className="mt-0.5 text-xs text-[#8C96A8]">
                    Arena-grade Web Audio chimes for match start, 15s / 10s warnings, 3-2-1 final countdown, and the final buzzer at 00:00.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.soundEnabled}
                  disabled={readOnly}
                  onClick={() => onSetSoundEnabled(!settings.soundEnabled)}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-45 ${
                    settings.soundEnabled
                      ? 'border-[#2B7BF0] bg-[#1D5ED1] text-white'
                      : 'border-[#323A49] bg-[#1C212A] text-[#9BA6B8]'
                  }`}
                >
                  {settings.soundEnabled ? (
                    <>
                      <Volume2 className="h-4 w-4" aria-hidden="true" />
                      <span>On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-4 w-4" aria-hidden="true" />
                      <span>Off</span>
                    </>
                  )}
                </button>
              </div>
              {settings.soundEnabled && (
                <div className="space-y-3">
                  <label className="block">
                    <div className="flex items-center justify-between text-xs text-[#9BA6B8]">
                      <span className="font-medium text-[#CBD5E1]">Output Volume</span>
                      <span className="tabular-nums font-semibold text-[#F3F5F8]">
                        {Math.round(settings.soundVolume * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={readOnly}
                      aria-label="Audio synthesizer volume"
                      data-testid="sound-volume-slider"
                      value={Math.round(settings.soundVolume * 100)}
                      onChange={(e) => onSetSoundVolume(Number(e.target.value) / 100)}
                      className="mt-2 h-2 w-full cursor-pointer accent-[#2B7BF0] disabled:cursor-not-allowed disabled:opacity-45"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="test-start-chime"
                      onClick={() => playMatchStartChime(true, settings.soundVolume)}
                      className="min-h-[44px] rounded-md border border-[#323A49] bg-[#1B2029] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-[#252B37] hover:text-white"
                    >
                      Start Chime
                    </button>
                    <button
                      type="button"
                      data-testid="test-warning-chime"
                      onClick={() => playWarningAlert(true, 'warning_15s', settings.soundVolume)}
                      className="min-h-[44px] rounded-md border border-[#323A49] bg-[#1B2029] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-[#252B37] hover:text-white"
                    >
                      15s Warning
                    </button>
                    <button
                      type="button"
                      data-testid="test-urgent-warning"
                      onClick={() => playWarningAlert(true, 'warning_10s', settings.soundVolume)}
                      className="min-h-[44px] rounded-md border border-[#323A49] bg-[#1B2029] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-[#252B37] hover:text-white"
                    >
                      10s Alert
                    </button>
                    <button
                      type="button"
                      data-testid="test-final-buzzer"
                      onClick={() => playFinalBuzzer(true, settings.soundVolume)}
                      className="min-h-[44px] rounded-md border border-[#323A49] bg-[#1B2029] px-2.5 py-1.5 text-xs font-medium text-[#CBD5E1] transition-colors hover:bg-[#252B37] hover:text-white"
                    >
                      Final Buzzer
                    </button>
                  </div>
                </div>
              )}

              {/* Motion Preference */}
              <div className="border-t border-[#252B36] pt-5">
                <h3 className="text-sm font-semibold text-[#F3F5F8]">Motion Preference</h3>
                <p className="mt-0.5 text-xs text-[#8C96A8]">
                  Respects your operating system reduced-motion setting by default.
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(['system', 'reduced', 'full'] as const).map((pref) => {
                    const active = settings.motionPreference === pref;
                    return (
                      <button
                        key={pref}
                        type="button"
                        disabled={readOnly}
                        onClick={() => onSetMotionPreference(pref)}
                        className={`min-h-[44px] rounded-md border text-xs font-semibold capitalize transition-colors disabled:opacity-45 ${
                          active
                            ? 'border-[#F3F5F8] bg-[#F3F5F8] text-[#101216]'
                            : 'border-[#323A49] bg-[#1B2029] text-[#CBD5E1] hover:bg-[#252B37]'
                        }`}
                      >
                        {pref}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Replay Launch Intro */}
              <div className="border-t border-[#252B36] pt-5">
                <h3 className="text-sm font-semibold text-[#F3F5F8]">Launch Intro</h3>
                <p className="mt-0.5 text-xs text-[#8C96A8]">
                  Preview the KUMITE first-launch reveal again. Reduced motion uses a static mark.
                </p>
                <button
                  type="button"
                  data-testid="replay-intro-btn"
                  onClick={onReplayIntro}
                  className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md border border-[#323A49] bg-[#1B2029] px-4 py-2 text-sm font-medium text-[#E5E9F0] transition-colors hover:border-[#495469] hover:bg-[#252B37]"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Replay Intro</span>
                </button>
              </div>

              {/* PWA Installation — Hidden when already running standalone */}
              <PWAInstallButton pwa={pwa} variant="settings" />

              {/* Same-device Sync Note */}
              <div className="border-t border-[#252B36] pt-5 text-xs leading-relaxed text-[#8C96A8]">
                <p className="font-medium text-[#CBD5E1]">Projector &amp; Sync Scope</p>
                <p className="mt-1">
                  Spectator Display synchronizes live across same-origin tabs on this browser and device. Move the display window to an extended monitor or projector for ring-side viewing.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
      </div>
    </div>
  );
};
