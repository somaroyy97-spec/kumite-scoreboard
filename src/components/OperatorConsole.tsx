import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  ListOrdered,
  Play,
  RefreshCw,
  ShieldAlert,
  Trophy,
  WifiOff,
} from 'lucide-react';
import { determineResult, shouldShowLaunchSplash } from '../core/matchEngine';
import { getNextReadyBracketMatch, getTournamentProgress } from '../core/tournament';
import { usePWA } from '../hooks/usePWA';
import { useScoreboardStore } from '../hooks/useScoreboardStore';
import { playWarningAlert } from '../utils/audio';
import { ClockCenterPanel } from './ClockCenterPanel';
import { EventHistoryPanel } from './EventHistoryPanel';
import { LaunchSplash } from './KumiteLogo';
import { OperatorDrawer, type DrawerSection } from './OperatorDrawer';
import { OperatorNavbar } from './OperatorNavbar';
import { ScoreCard } from './ScoreCard';

const TournamentBracketPanel = lazy(() =>
  import('./TournamentBracketPanel').then((m) => ({ default: m.TournamentBracketPanel }))
);
const MatchAnalyticsPanel = lazy(() =>
  import('./MatchAnalyticsPanel').then((m) => ({ default: m.MatchAnalyticsPanel }))
);

type WorkspaceTab = 'events' | 'bracket' | 'analytics';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function isInteractiveControlForSpace(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || tag === 'INPUT' || tag === 'SELECT') {
    return true;
  }
  const role = target.getAttribute('role');
  return role === 'button' || role === 'switch' || role === 'tab' || role === 'link';
}

export const OperatorConsole: React.FC = () => {
  const store = useScoreboardStore('operator');
  const pwa = usePWA();
  const { state } = store;
  const { match, history, tournament, settings } = state;

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSection, setDrawerSection] = useState<DrawerSection>('setup');
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('events');
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [dismissCorruptionNotice, setDismissCorruptionNotice] = useState(false);
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );
  const [splashOpen, setSplashOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return shouldShowLaunchSplash(match, false);
  });

  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const displayWindowRef = useRef<Window | null>(null);

  const controlsDisabled = store.isReadOnlyOperator;
  const isReducedMotion =
    settings.motionPreference === 'reduced' ||
    (settings.motionPreference === 'system' && systemReducedMotion);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setSystemReducedMotion(mq.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  const handleDismissSplash = useCallback(() => {
    setSplashOpen(false);
  }, []);

  const handleOpenDrawerSection = useCallback((section: DrawerSection) => {
    setDrawerSection(section);
    setDrawerOpen(true);
  }, []);

  const handleReplayIntro = useCallback(() => {
    setDrawerOpen(false);
    setSplashOpen(true);
  }, []);

  const handleOpenDisplay = useCallback(() => {
    try {
      const existing = displayWindowRef.current;
      if (existing && !existing.closed) {
        existing.focus();
        setPopupBlocked(false);
        return;
      }
      // Open named window for projector/second-monitor reuse
      const win = window.open(
        '/display',
        'kumite-spectator-display',
        'noopener=no,width=1280,height=720'
      );
      if (!win) {
        setPopupBlocked(true);
      } else {
        displayWindowRef.current = win;
        win.focus();
        setPopupBlocked(false);
      }
    } catch {
      setPopupBlocked(true);
    }
  }, []);

  // Global keyboard shortcuts with strict safety guards
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (splashOpen || drawerOpen || store.isReadOnlyOperator) return;
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isEditableTarget(e.target)) return;

      const key = e.key;
      if (key === ' ' || e.code === 'Space') {
        if (isInteractiveControlForSpace(e.target)) return;
        e.preventDefault();
        store.toggleClock();
        return;
      }

      if (match.phase === 'finished') return;

      if (key === '1') {
        e.preventDefault();
        store.recordScore('aka', 1);
      } else if (key === '2') {
        e.preventDefault();
        store.recordScore('aka', 2);
      } else if (key === '3') {
        e.preventDefault();
        store.recordScore('aka', 3);
      } else if (key === '7') {
        e.preventDefault();
        store.recordScore('ao', 1);
      } else if (key === '8') {
        e.preventDefault();
        store.recordScore('ao', 2);
      } else if (key === '9') {
        e.preventDefault();
        store.recordScore('ao', 3);
      } else if (key === 'u' || key === 'U') {
        e.preventDefault();
        store.undoScore();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [splashOpen, drawerOpen, store, match.phase]);

  const result = match.phase === 'finished' ? determineResult(match.akaScore, match.aoScore) : null;

  const tournamentProgress = useMemo(
    () => (tournament ? getTournamentProgress(tournament) : null),
    [tournament]
  );

  const nextReadyBracketMatch = useMemo(
    () => (tournament ? getNextReadyBracketMatch(tournament) : null),
    [tournament]
  );

  const awaitingDrawBracketMatch = useMemo(() => {
    if (!tournament || !match.bracketLink) return null;
    const linked = tournament.matches.find(
      (m) => m.id === match.bracketLink?.bracketMatchId
    );
    return linked && linked.status === 'awaiting_decision' ? linked : null;
  }, [tournament, match.bracketLink]);

  return (
    <div className="flex min-h-dvh flex-col bg-[#111317] text-[#F3F5F8]">
      {/* Accessible Live Region for Scoring & Phase Announcements (never announces clock ticks) */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {store.announcement}
      </div>

      {/* Floating Liquid-Glass Operator Capsule Navbar */}
      <OperatorNavbar
        matchNumber={match.matchNumber}
        bracketRoundLabel={match.bracketLink?.roundLabel ?? null}
        pwa={pwa}
        popupBlocked={popupBlocked}
        isDrawerOpen={drawerOpen}
        menuButtonRef={menuButtonRef}
        onOpenDisplay={handleOpenDisplay}
        onOpenDrawer={() => {
          setDrawerSection('setup');
          setDrawerOpen(true);
        }}
      />

      {/* Contextual System Banners (Only rendered when actually triggered) */}
      <div className="mx-auto w-full max-w-[1440px] px-safe sm:px-5">
        {!pwa.isOnline && (
          <div
            role="status"
            data-testid="offline-banner"
            className="mt-2 flex items-center gap-2 rounded-md border border-[#5B451B] bg-[#211A0E] px-4 py-2 text-xs text-[#FDE68A]"
          >
            <WifiOff className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
            <span>
              Offline Mode — Running from cached local app. Scores, timers, and match history continue saving on this device.
            </span>
          </div>
        )}
        {store.isReadOnlyOperator && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#5B451B] bg-[#211A0E] px-4 py-2.5 text-xs text-[#FDE68A] sm:text-sm"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
              <span>
                Another operator console tab is currently active. Viewing in read-only mode to prevent competing writes.
              </span>
            </div>
            <button
              type="button"
              onClick={store.takeOverControl}
              className="min-h-[38px] rounded-md bg-[#FBBF24] px-3.5 py-1.5 text-xs font-semibold text-[#111317] hover:bg-[#FCD34D]"
            >
              Take Over Control
            </button>
          </div>
        )}

        {!store.storageAvailable && (
          <div
            role="status"
            className="mt-3 flex items-center gap-2 rounded-md border border-[#47341B] bg-[#1E170F] px-4 py-2.5 text-xs text-[#FCD34D]"
          >
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Browser storage is unavailable. Live scoring continues normally, but refresh recovery and saved history cannot be persisted.
            </span>
          </div>
        )}

        {store.recoveredFromCorruption && !dismissCorruptionNotice && (
          <div
            role="status"
            className="mt-3 flex items-center justify-between gap-2 rounded-md border border-[#323A49] bg-[#181C24] px-4 py-2 text-xs text-[#CBD5E1]"
          >
            <span>Saved state was reset cleanly after detecting incompatible local data.</span>
            <button
              type="button"
              onClick={() => setDismissCorruptionNotice(true)}
              className="text-xs font-semibold text-[#93C5FD] hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {pwa.needRefresh && (
          <div
            role="status"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#24437A] bg-[#101B2E] px-4 py-2.5 text-xs text-[#DBEAFE] sm:text-sm"
          >
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
              <span>
                A new version of KUMITE Scoreboard is ready. Current timer and score will be preserved.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  void pwa.applyUpdate();
                }}
                className="min-h-[36px] rounded-md bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#3B82F6]"
              >
                Update Now
              </button>
              <button
                type="button"
                onClick={pwa.dismissUpdate}
                className="min-h-[36px] rounded-md border border-[#32466B] px-3 py-1.5 text-xs text-[#CBD5E1] hover:bg-white/5"
              >
                Later
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Operator Workspace */}
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-safe py-4 sm:px-5 sm:py-5">
        {/*
          Responsive Scoreboard Layout:
          - Phone portrait (<640px): Clock & Start/Pause at top (col-span-2), AKA & AO side-by-side below (grid-cols-2).
          - Phone landscape (>=640px), Tablet & Desktop: Balanced 3-column grid (AKA | Clock | AO).
        */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 md:gap-4 lg:gap-5">
          {/* AKA Left (order-2 on phone portrait, order-1 on sm+) */}
          <div className="order-2 sm:order-1">
            <ScoreCard
              side="aka"
              name={match.akaName}
              score={match.akaScore}
              penalties={match.akaPenalties}
              disabled={controlsDisabled || match.phase === 'finished'}
              isWinner={result === 'aka'}
              flashSeq={store.scoreFlash?.side === 'aka' ? store.scoreFlash.seq : 0}
              onNameChange={(val) => store.setName('aka', val)}
              onAddScore={(pts) => store.recordScore('aka', pts)}
              onAddPenalty={(cat) => store.recordPenalty('aka', cat)}
              onRemovePenalty={(cat) => store.decrementPenalty('aka', cat)}
            />
          </div>

          {/* Central Clock (order-1 full-width on phone portrait, order-2 center on sm+) */}
          <div className="order-1 col-span-2 sm:order-2 sm:col-span-1">
            <ClockCenterPanel
              match={match}
              disabled={controlsDisabled}
              nextReadyBracketMatch={nextReadyBracketMatch}
              awaitingDrawBracketMatch={awaitingDrawBracketMatch}
              onToggleClock={store.toggleClock}
              onExpire={store.reconcileExpiredClock}
              onWarningCue={(cue) => {
                if (!controlsDisabled) {
                  playWarningAlert(settings.soundEnabled, cue, settings.soundVolume);
                }
              }}
              onUndoLastScore={store.undoScore}
              onFinishMatch={store.completeMatchManually}
              onNewMatch={() => store.newMatch()}
              onLoadNextBracketMatch={store.loadBracketMatch}
              onResolveBracketDraw={store.resolveDrawInBracket}
              onOpenMatchSetup={() => handleOpenDrawerSection('setup')}
              onOpenHowToUse={() => handleOpenDrawerSection('howto')}
            />
          </div>

          {/* AO Right (order-3 always) */}
          <div className="order-3">
            <ScoreCard
              side="ao"
              name={match.aoName}
              score={match.aoScore}
              penalties={match.aoPenalties}
              disabled={controlsDisabled || match.phase === 'finished'}
              isWinner={result === 'ao'}
              flashSeq={store.scoreFlash?.side === 'ao' ? store.scoreFlash.seq : 0}
              onNameChange={(val) => store.setName('ao', val)}
              onAddScore={(pts) => store.recordScore('ao', pts)}
              onAddPenalty={(cat) => store.recordPenalty('ao', cat)}
              onRemovePenalty={(cat) => store.decrementPenalty('ao', cat)}
            />
          </div>
        </div>

        {/* Active Tournament Progress Strip alongside the live scoreboard */}
        {tournament && tournamentProgress && (
          <section
            aria-label="Active tournament progress"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#24324A] bg-[#131924] px-4 py-3"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Trophy className="h-4 w-4 shrink-0 text-[#60A5FA]" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
                  <span className="font-semibold text-[#F3F5F8] truncate">
                    {tournament.name}
                  </span>
                  <span className="text-[#4B5565]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#93C5FD]">
                    {tournament.champion
                      ? `Champion: ${tournament.champion}`
                      : tournamentProgress.currentRoundLabel}
                  </span>
                  <span className="text-[#4B5565]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-[#9BA6B8] tabular-nums">
                    {tournamentProgress.completedPlayableMatches}/{tournamentProgress.playableMatches}{' '}
                    bouts ({tournamentProgress.percentComplete}%)
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full max-w-md overflow-hidden rounded-sm bg-[#1F293B]">
                  <div
                    className="h-full bg-[#2563EB] transition-all"
                    style={{ width: `${tournamentProgress.percentComplete}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {nextReadyBracketMatch && !controlsDisabled && (
                <button
                  type="button"
                  onClick={() => store.loadBracketMatch(nextReadyBracketMatch)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-md border border-[#2B7BF0] bg-[#1D5ED1] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#256EEB]"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Next: {nextReadyBracketMatch.akaName} vs {nextReadyBracketMatch.aoName}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('bracket')}
                className="min-h-[38px] rounded-md border border-[#323C4F] bg-[#1B2230] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:bg-[#242D40]"
              >
                View Bracket
              </button>
            </div>
          </section>
        )}

        {/* Secondary Console Workspace: Event History | Tournament Bracket | Match Analytics */}
        <section aria-label="Match log, tournament bracket, and analytics" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="tablist"
              aria-label="Console workspace views"
              className="inline-flex rounded-md border border-[#262C38] bg-[#16191F] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'events'}
                onClick={() => setActiveTab('events')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                  activeTab === 'events'
                    ? 'bg-[#262D3B] text-white'
                    : 'text-[#9BA6B8] hover:text-[#E5E9F0]'
                }`}
              >
                <ListOrdered className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Event History</span>
                <span className="text-[11px] text-[#8C96A8] tabular-nums">
                  ({match.events.length})
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'bracket'}
                onClick={() => setActiveTab('bracket')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                  activeTab === 'bracket'
                    ? 'bg-[#262D3B] text-white'
                    : 'text-[#9BA6B8] hover:text-[#E5E9F0]'
                }`}
              >
                <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Tournament Bracket</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'analytics'}
                onClick={() => setActiveTab('analytics')}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                  activeTab === 'analytics'
                    ? 'bg-[#262D3B] text-white'
                    : 'text-[#9BA6B8] hover:text-[#E5E9F0]'
                }`}
              >
                <BarChart3 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Match Analytics</span>
              </button>
            </div>

            <p className="hidden text-xs text-[#7E889B] lg:block">
              Display syncs across tabs on this device · Drag display window to a second screen or projector
            </p>
          </div>

          {activeTab === 'events' && (
            <div className="max-w-4xl">
              <EventHistoryPanel match={match} />
            </div>
          )}

          {activeTab === 'bracket' && (
            <Suspense
              fallback={
                <div className="rounded-lg border border-[#252A34] bg-[#16191F] p-6 text-sm text-[#9BA6B8]">
                  Loading tournament bracket...
                </div>
              }
            >
              <TournamentBracketPanel
                tournament={tournament}
                activeBracketMatchId={
                  match.phase !== 'finished' ? (match.bracketLink?.bracketMatchId ?? null) : null
                }
                disabled={controlsDisabled}
                onCreateTournament={store.createTournament}
                onLoadBracketMatch={store.loadBracketMatch}
                onResolveBracketDraw={store.resolveDrawInBracket}
                onClearTournament={store.clearTournament}
              />
            </Suspense>
          )}

          {activeTab === 'analytics' && (
            <Suspense
              fallback={
                <div className="rounded-lg border border-[#252A34] bg-[#16191F] p-6 text-sm text-[#9BA6B8]">
                  Loading match analytics...
                </div>
              }
            >
              <MatchAnalyticsPanel history={history} currentMatch={match} />
            </Suspense>
          )}
        </section>
      </main>

      {/* Quiet Operator Footer in Normal Page Flow */}
      <footer className="mt-auto border-t border-[#1E222B] py-4 pb-safe text-center text-xs text-[#7E889B]">
        <p>Made with love By soma roy</p>
      </footer>

      {/* Accessible Slide-Over Drawer */}
      <OperatorDrawer
        isOpen={drawerOpen}
        initialSection={drawerSection}
        match={match}
        history={history}
        settings={settings}
        pwa={pwa}
        readOnly={controlsDisabled}
        triggerRef={menuButtonRef}
        onClose={() => setDrawerOpen(false)}
        onNameChange={store.setName}
        onDurationChange={store.setDuration}
        onResetMatch={store.resetMatch}
        onNewMatch={() => store.newMatch()}
        onSetSoundEnabled={store.setSoundEnabled}
        onSetSoundVolume={store.setSoundVolume}
        onSetMotionPreference={store.setMotionPreference}
        onReplayIntro={handleReplayIntro}
        onClearHistory={store.clearHistory}
      />

      {/* Visible First-Launch Splash (bypassed on /display and when restoring an active match) */}
      <LaunchSplash
        visible={splashOpen}
        reducedMotion={isReducedMotion}
        onDismiss={handleDismissSplash}
      />
    </div>
  );
};
