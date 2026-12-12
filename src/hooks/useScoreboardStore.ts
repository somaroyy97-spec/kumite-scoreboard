import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addPenalty,
  addScore,
  finishMatch,
  generateId,
  getDisplayName,
  reconcileClock,
  removeLastPenalty,
  resetCurrentMatch,
  setMatchDuration,
  startNewMatch,
  startOrToggleClock,
  undoLastScore,
  updateAthleteName,
} from '../core/matchEngine';
import {
  clearOperatorLockIfOwned,
  getBrowserStorage,
  isLockActiveByOther,
  loadPersistedState,
  OPERATOR_LOCK_KEY,
  parsePersistedState,
  readOperatorLock,
  savePersistedState,
  STORAGE_KEY,
  SYNC_CHANNEL_NAME,
  writeOperatorLock,
  type SyncMessage,
} from '../core/storage';
import {
  createSingleEliminationBracket,
  markBracketMatchActive,
  recordBracketMatchResult,
  resolveBracketDraw,
} from '../core/tournament';
import type {
  MotionPreference,
  PenaltyCategory,
  PersistedState,
  PointValue,
  Side,
  TournamentMatch,
} from '../core/types';
import {
  playFinalBuzzer,
  playMatchResumeChime,
  playMatchStartChime,
  unlockAudioOnGesture,
} from '../utils/audio';

export type StoreRole = 'operator' | 'spectator';

export interface ScoreFlash {
  side: Side;
  points: PointValue;
  seq: number;
}

export interface ScoreboardStore {
  state: PersistedState;
  storageAvailable: boolean;
  recoveredFromCorruption: boolean;
  isReadOnlyOperator: boolean;
  announcement: string;
  scoreFlash: ScoreFlash | null;
  takeOverControl: () => void;
  toggleClock: () => void;
  reconcileExpiredClock: () => void;
  recordScore: (side: Side, points: PointValue) => void;
  undoScore: () => void;
  recordPenalty: (side: Side, category: PenaltyCategory) => void;
  decrementPenalty: (side: Side, category: PenaltyCategory) => void;
  setName: (side: Side, name: string) => void;
  setDuration: (durationMs: number) => void;
  completeMatchManually: () => void;
  resetMatch: () => void;
  newMatch: (opts?: { akaName?: string; aoName?: string; durationMs?: number }) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setSoundVolume: (volume: number) => void;
  setMotionPreference: (pref: MotionPreference) => void;
  createTournament: (name: string, competitors: string[]) => { ok: boolean; error?: string };
  loadBracketMatch: (bracketMatch: TournamentMatch) => void;
  resolveDrawInBracket: (bracketMatchId: string, winnerSide: Side) => void;
  clearTournament: () => void;
  clearHistory: () => void;
}

export function useScoreboardStore(role: StoreRole): ScoreboardStore {
  const tabIdRef = useRef<string>(generateId(role));
  const channelRef = useRef<BroadcastChannel | null>(null);

  const initialLoadRef = useRef<ReturnType<typeof loadPersistedState> | null>(null);
  if (!initialLoadRef.current) {
    const loaded = loadPersistedState();
    // Reconcile any expired running clock immediately on load
    const now = Date.now();
    const reconciled = reconcileClock(loaded.state.match, loaded.state.history, now);
    let nextTournament = loaded.state.tournament;
    if (
      reconciled.didFinish &&
      nextTournament &&
      reconciled.match.bracketLink &&
      reconciled.match.bracketLink.tournamentId === nextTournament.id
    ) {
      nextTournament = recordBracketMatchResult(
        nextTournament,
        reconciled.match.bracketLink.bracketMatchId,
        reconciled.match.akaScore,
        reconciled.match.aoScore,
        reconciled.match.matchId,
        now
      );
    }
    loaded.state = {
      ...loaded.state,
      match: reconciled.match,
      history: reconciled.history,
      tournament: nextTournament,
    };
    initialLoadRef.current = loaded;
  }

  const [state, setState] = useState<PersistedState>(initialLoadRef.current.state);
  const [storageAvailable, setStorageAvailable] = useState<boolean>(
    initialLoadRef.current.storageAvailable
  );
  const [recoveredFromCorruption] = useState<boolean>(
    initialLoadRef.current.recoveredFromCorruption
  );
  const [isReadOnlyOperator, setIsReadOnlyOperator] = useState<boolean>(() => {
    if (role !== 'operator') return true;
    const lock = readOperatorLock();
    return isLockActiveByOther(lock, tabIdRef.current, Date.now());
  });
  const [announcement, setAnnouncement] = useState<string>('');
  const [scoreFlash, setScoreFlash] = useState<ScoreFlash | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const isReadOnlyRef = useRef(isReadOnlyOperator);
  isReadOnlyRef.current = isReadOnlyOperator;
  const flashSeqRef = useRef(0);

  const announce = useCallback((text: string) => {
    setAnnouncement('');
    window.requestAnimationFrame(() => {
      setAnnouncement(text);
    });
  }, []);

  const broadcastMessage = useCallback((msg: SyncMessage) => {
    try {
      channelRef.current?.postMessage(msg);
    } catch {
      // BroadcastChannel unavailable or closed
    }
  }, []);

  const commitOperatorState = useCallback(
    (updater: (prev: PersistedState) => PersistedState | null) => {
      if (role !== 'operator' || isReadOnlyRef.current) return;
      const prev = stateRef.current;
      const nextBase = updater(prev);
      if (!nextBase) return;
      const next: PersistedState = {
        ...nextBase,
        revision: prev.revision + 1,
      };
      stateRef.current = next;
      setState(next);

      const saved = savePersistedState(next);
      if (!saved && getBrowserStorage() === null) {
        setStorageAvailable(false);
      }
      broadcastMessage({
        type: 'STATE_UPDATE',
        senderId: tabIdRef.current,
        state: next,
      });
    },
    [role, broadcastMessage]
  );

  // Sync BroadcastChannel, storage fallback, and single-operator heartbeat lock
  useEffect(() => {
    const myId = tabIdRef.current;

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channelRef.current = new BroadcastChannel(SYNC_CHANNEL_NAME);
      } catch {
        channelRef.current = null;
      }
    }

    const applyRemoteState = (incoming: PersistedState) => {
      // Spectators and read-only operators accept remote updates without echoing
      if (role === 'spectator' || isReadOnlyRef.current) {
        const now = Date.now();
        const reconciled = reconcileClock(incoming.match, incoming.history, now);
        const merged: PersistedState = {
          ...incoming,
          match: reconciled.match,
          history: reconciled.history,
        };
        stateRef.current = merged;
        setState(merged);
      }
    };

    const handleChannelMessage = (event: MessageEvent<SyncMessage>) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.senderId === myId) return;

      if (msg.type === 'STATE_UPDATE') {
        applyRemoteState(msg.state);
        return;
      }

      if (msg.type === 'REQUEST_SNAPSHOT') {
        if (role === 'operator' && !isReadOnlyRef.current) {
          broadcastMessage({
            type: 'STATE_UPDATE',
            senderId: myId,
            state: stateRef.current,
          });
        }
        return;
      }

      if (msg.type === 'OPERATOR_PING') {
        if (role === 'operator' && !isReadOnlyRef.current) {
          broadcastMessage({ type: 'OPERATOR_PONG', senderId: myId });
        }
        return;
      }

      if (msg.type === 'OPERATOR_PONG') {
        if (role === 'operator' && !isReadOnlyRef.current) {
          // Another active operator already owns control -> step into read-only
          isReadOnlyRef.current = true;
          setIsReadOnlyOperator(true);
        }
        return;
      }

      if (msg.type === 'OPERATOR_TAKEOVER') {
        if (role === 'operator' && !isReadOnlyRef.current) {
          isReadOnlyRef.current = true;
          setIsReadOnlyOperator(true);
          announce('Control transferred to another operator tab. This window is now read-only.');
        }
      }
    };

    channelRef.current?.addEventListener('message', handleChannelMessage);

    const handleStorageEvent = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) {
        const { state: parsed, corrupted } = parsePersistedState(e.newValue, Date.now());
        if (!corrupted) {
          applyRemoteState(parsed);
        }
      } else if (e.key === OPERATOR_LOCK_KEY && role === 'operator' && !isReadOnlyRef.current) {
        const lock = readOperatorLock();
        if (isLockActiveByOther(lock, myId, Date.now())) {
          isReadOnlyRef.current = true;
          setIsReadOnlyOperator(true);
        }
      }
    };

    window.addEventListener('storage', handleStorageEvent);

    // Role-specific initialization
    let heartbeatId: number | null = null;
    if (role === 'spectator') {
      // Request latest snapshot immediately for zero-lag join even when storage is blocked
      broadcastMessage({ type: 'REQUEST_SNAPSHOT', senderId: myId });
    } else {
      // Operator: ping existing active operators & acquire lock if free
      const existingLock = readOperatorLock();
      if (isLockActiveByOther(existingLock, myId, Date.now())) {
        isReadOnlyRef.current = true;
        setIsReadOnlyOperator(true);
        broadcastMessage({ type: 'REQUEST_SNAPSHOT', senderId: myId });
      } else {
        writeOperatorLock(myId, Date.now());
        broadcastMessage({ type: 'OPERATOR_PING', senderId: myId });
        // Persist and broadcast reconciled state if initial load finished an expired match
        savePersistedState(stateRef.current);
        broadcastMessage({
          type: 'STATE_UPDATE',
          senderId: myId,
          state: stateRef.current,
        });
      }

      heartbeatId = window.setInterval(() => {
        if (!isReadOnlyRef.current) {
          writeOperatorLock(myId, Date.now());
        }
      }, 1500);
    }

    const handleUnload = () => {
      if (role === 'operator') {
        clearOperatorLockIfOwned(myId);
      }
    };
    window.addEventListener('beforeunload', handleUnload);
    window.addEventListener('pagehide', handleUnload);

    return () => {
      if (heartbeatId !== null) window.clearInterval(heartbeatId);
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('beforeunload', handleUnload);
      window.removeEventListener('pagehide', handleUnload);
      channelRef.current?.removeEventListener('message', handleChannelMessage);
      channelRef.current?.close();
      channelRef.current = null;
      if (role === 'operator') {
        clearOperatorLockIfOwned(myId);
      }
    };
  }, [role, broadcastMessage, announce]);

  // Apply motion preference class to document root
  useEffect(() => {
    const pref = state.settings.motionPreference;
    const root = document.documentElement;
    if (pref === 'reduced') {
      root.classList.add('reduce-motion');
    } else {
      root.classList.remove('reduce-motion');
    }
  }, [state.settings.motionPreference]);

  const takeOverControl = useCallback(() => {
    if (role !== 'operator') return;
    unlockAudioOnGesture();
    const myId = tabIdRef.current;
    writeOperatorLock(myId, Date.now());
    isReadOnlyRef.current = false;
    setIsReadOnlyOperator(false);
    broadcastMessage({ type: 'OPERATOR_TAKEOVER', senderId: myId });
    // Pull latest snapshot from storage before broadcasting our ownership
    const latest = loadPersistedState();
    stateRef.current = latest.state;
    setState(latest.state);
    broadcastMessage({ type: 'STATE_UPDATE', senderId: myId, state: latest.state });
    announce('This operator console now has active control.');
  }, [role, broadcastMessage, announce]);

  const applyTournamentAdvanceIfLinked = (
    prev: PersistedState,
    finishedMatch: PersistedState['match'],
    now: number
  ) => {
    if (
      prev.tournament &&
      finishedMatch.bracketLink &&
      finishedMatch.bracketLink.tournamentId === prev.tournament.id
    ) {
      return recordBracketMatchResult(
        prev.tournament,
        finishedMatch.bracketLink.bracketMatchId,
        finishedMatch.akaScore,
        finishedMatch.aoScore,
        finishedMatch.matchId,
        now
      );
    }
    return prev.tournament;
  };

  const toggleClock = useCallback(() => {
    unlockAudioOnGesture();
    const now = Date.now();
    let nextPhaseLabel = '';
    let finishedNow = false;
    let startedFresh = false;
    let resumedNow = false;
    commitOperatorState((prev) => {
      const res = startOrToggleClock(prev.match, prev.history, now);
      if (res.match === prev.match) return null;
      finishedNow = res.didFinish;
      if (prev.match.phase === 'ready' && res.match.phase === 'running') {
        startedFresh = true;
      } else if (prev.match.phase === 'paused' && res.match.phase === 'running') {
        resumedNow = true;
      }
      nextPhaseLabel =
        res.match.phase === 'running'
          ? 'Match clock running.'
          : res.match.phase === 'paused'
            ? 'Match clock paused.'
            : 'Match finished.';
      const tournament = res.didFinish
        ? applyTournamentAdvanceIfLinked(prev, res.match, now)
        : prev.tournament;
      return { ...prev, match: res.match, history: res.history, tournament };
    });
    if (finishedNow) {
      playFinalBuzzer(
        stateRef.current.settings.soundEnabled,
        stateRef.current.settings.soundVolume
      );
    } else if (startedFresh) {
      playMatchStartChime(
        stateRef.current.settings.soundEnabled,
        stateRef.current.settings.soundVolume
      );
    } else if (resumedNow) {
      playMatchResumeChime(
        stateRef.current.settings.soundEnabled,
        stateRef.current.settings.soundVolume
      );
    }
    if (nextPhaseLabel) announce(nextPhaseLabel);
  }, [commitOperatorState, announce]);

  const reconcileExpiredClock = useCallback(() => {
    const now = Date.now();
    let finishedNow = false;
    let summaryAnnouncement = '';
    commitOperatorState((prev) => {
      const res = reconcileClock(prev.match, prev.history, now);
      if (!res.didFinish) return null;
      finishedNow = true;
      const aka = getDisplayName(res.match.akaName, 'aka');
      const ao = getDisplayName(res.match.aoName, 'ao');
      const winnerText =
        res.match.akaScore > res.match.aoScore
          ? `${aka} wins`
          : res.match.aoScore > res.match.akaScore
            ? `${ao} wins`
            : 'Match ended in a draw';
      summaryAnnouncement = `Time expired. Final score ${aka} ${res.match.akaScore}, ${ao} ${res.match.aoScore}. ${winnerText}.`;
      const tournament = applyTournamentAdvanceIfLinked(prev, res.match, now);
      return { ...prev, match: res.match, history: res.history, tournament };
    });
    if (finishedNow) {
      playFinalBuzzer(
        stateRef.current.settings.soundEnabled,
        stateRef.current.settings.soundVolume
      );
      if (summaryAnnouncement) announce(summaryAnnouncement);
    }
  }, [commitOperatorState, announce]);

  const recordScore = useCallback(
    (side: Side, points: PointValue) => {
      unlockAudioOnGesture();
      const now = Date.now();
      let announcementText = '';
      commitOperatorState((prev) => {
        const nextMatch = addScore(prev.match, side, points, now);
        if (nextMatch === prev.match) return null;
        const sideName = getDisplayName(
          side === 'aka' ? nextMatch.akaName : nextMatch.aoName,
          side
        );
        announcementText = `${sideName} plus ${points}. Score ${nextMatch.akaScore} to ${nextMatch.aoScore}.`;
        return { ...prev, match: nextMatch };
      });
      if (announcementText) {
        flashSeqRef.current += 1;
        setScoreFlash({ side, points, seq: flashSeqRef.current });
        announce(announcementText);
      }
    },
    [commitOperatorState, announce]
  );

  const undoScore = useCallback(() => {
    unlockAudioOnGesture();
    const now = Date.now();
    let announcementText = '';
    commitOperatorState((prev) => {
      const { match: nextMatch, undone } = undoLastScore(prev.match, now);
      if (!undone) return null;
      const sideName = getDisplayName(
        undone.side === 'aka' ? nextMatch.akaName : nextMatch.aoName,
        undone.side
      );
      announcementText = `Undid ${sideName} plus ${undone.points}. Score ${nextMatch.akaScore} to ${nextMatch.aoScore}.`;
      return { ...prev, match: nextMatch };
    });
    if (announcementText) announce(announcementText);
  }, [commitOperatorState, announce]);

  const recordPenalty = useCallback(
    (side: Side, category: PenaltyCategory) => {
      unlockAudioOnGesture();
      const now = Date.now();
      let announcementText = '';
      commitOperatorState((prev) => {
        const nextMatch = addPenalty(prev.match, side, category, now);
        if (nextMatch === prev.match) return null;
        const sideName = getDisplayName(
          side === 'aka' ? nextMatch.akaName : nextMatch.aoName,
          side
        );
        const count =
          side === 'aka' ? nextMatch.akaPenalties[category] : nextMatch.aoPenalties[category];
        announcementText = `${sideName} ${category} penalty ${count}.`;
        return { ...prev, match: nextMatch };
      });
      if (announcementText) announce(announcementText);
    },
    [commitOperatorState, announce]
  );

  const decrementPenalty = useCallback(
    (side: Side, category: PenaltyCategory) => {
      unlockAudioOnGesture();
      const now = Date.now();
      commitOperatorState((prev) => {
        const nextMatch = removeLastPenalty(prev.match, side, category, now);
        if (nextMatch === prev.match) return null;
        return { ...prev, match: nextMatch };
      });
    },
    [commitOperatorState]
  );

  const setName = useCallback(
    (side: Side, name: string) => {
      const now = Date.now();
      commitOperatorState((prev) => {
        const nextMatch = updateAthleteName(prev.match, side, name, now);
        return { ...prev, match: nextMatch };
      });
    },
    [commitOperatorState]
  );

  const setDuration = useCallback(
    (durationMs: number) => {
      const now = Date.now();
      commitOperatorState((prev) => {
        const nextMatch = setMatchDuration(prev.match, durationMs, now);
        return { ...prev, match: nextMatch };
      });
    },
    [commitOperatorState]
  );

  const completeMatchManually = useCallback(() => {
    unlockAudioOnGesture();
    const now = Date.now();
    let announcementText = '';
    let didFinish = false;
    commitOperatorState((prev) => {
      const res = finishMatch(prev.match, prev.history, 'manual', now);
      if (!res.didFinish) return null;
      didFinish = true;
      const aka = getDisplayName(res.match.akaName, 'aka');
      const ao = getDisplayName(res.match.aoName, 'ao');
      const winnerText =
        res.match.akaScore > res.match.aoScore
          ? `${aka} wins`
          : res.match.aoScore > res.match.akaScore
            ? `${ao} wins`
            : 'Draw';
      announcementText = `Match finished. Final score ${aka} ${res.match.akaScore}, ${ao} ${res.match.aoScore}. ${winnerText}.`;
      const tournament = applyTournamentAdvanceIfLinked(prev, res.match, now);
      return { ...prev, match: res.match, history: res.history, tournament };
    });
    if (didFinish) {
      playFinalBuzzer(
        stateRef.current.settings.soundEnabled,
        stateRef.current.settings.soundVolume
      );
      if (announcementText) announce(announcementText);
    }
  }, [commitOperatorState, announce]);

  const resetMatch = useCallback(() => {
    const now = Date.now();
    commitOperatorState((prev) => {
      const nextMatch = resetCurrentMatch(prev.match, now);
      return { ...prev, match: nextMatch };
    });
    announce('Match reset to ready state.');
  }, [commitOperatorState, announce]);

  const newMatch = useCallback(
    (opts?: { akaName?: string; aoName?: string; durationMs?: number }) => {
      const now = Date.now();
      commitOperatorState((prev) => {
        const nextMatch = startNewMatch(prev.match, {
          akaName: opts?.akaName ?? 'AKA',
          aoName: opts?.aoName ?? 'AO',
          durationMs: opts?.durationMs ?? prev.match.durationMs,
          bracketLink: null,
          now,
        });
        return { ...prev, match: nextMatch };
      });
      announce('Started new match.');
    },
    [commitOperatorState, announce]
  );

  const setSoundEnabled = useCallback(
    (enabled: boolean) => {
      unlockAudioOnGesture();
      commitOperatorState((prev) => ({
        ...prev,
        settings: { ...prev.settings, soundEnabled: enabled },
      }));
    },
    [commitOperatorState]
  );

  const setSoundVolume = useCallback(
    (volume: number) => {
      unlockAudioOnGesture();
      const clamped = Math.max(0, Math.min(1, Number.isFinite(volume) ? volume : 0.85));
      commitOperatorState((prev) => ({
        ...prev,
        settings: { ...prev.settings, soundVolume: clamped },
      }));
    },
    [commitOperatorState]
  );

  const setMotionPreference = useCallback(
    (pref: MotionPreference) => {
      commitOperatorState((prev) => ({
        ...prev,
        settings: { ...prev.settings, motionPreference: pref },
      }));
    },
    [commitOperatorState]
  );

  const createTournament = useCallback(
    (name: string, competitors: string[]) => {
      const now = Date.now();
      const result = createSingleEliminationBracket(name, competitors, now);
      if (result.error || !result.tournament) {
        return { ok: false, error: result.error ?? 'Unable to create bracket.' };
      }
      const created = result.tournament;
      commitOperatorState((prev) => ({
        ...prev,
        tournament: created,
      }));
      announce(`Tournament bracket ${created.name} created.`);
      return { ok: true };
    },
    [commitOperatorState, announce]
  );

  const loadBracketMatch = useCallback(
    (bracketMatch: TournamentMatch) => {
      const now = Date.now();
      if (!bracketMatch.akaName || !bracketMatch.aoName) return;
      commitOperatorState((prev) => {
        if (!prev.tournament) return null;
        const nextTournament = markBracketMatchActive(prev.tournament, bracketMatch.id, now);
        const nextMatch = startNewMatch(prev.match, {
          akaName: bracketMatch.akaName ?? 'AKA',
          aoName: bracketMatch.aoName ?? 'AO',
          durationMs: prev.match.durationMs,
          bracketLink: {
            tournamentId: prev.tournament.id,
            bracketMatchId: bracketMatch.id,
            roundIndex: bracketMatch.roundIndex,
            slotIndex: bracketMatch.slotIndex,
            roundLabel: bracketMatch.roundLabel,
          },
          now,
        });
        return { ...prev, match: nextMatch, tournament: nextTournament };
      });
      announce(
        `Loaded ${bracketMatch.roundLabel}: ${bracketMatch.akaName} versus ${bracketMatch.aoName}.`
      );
    },
    [commitOperatorState, announce]
  );

  const resolveDrawInBracket = useCallback(
    (bracketMatchId: string, winnerSide: Side) => {
      const now = Date.now();
      commitOperatorState((prev) => {
        if (!prev.tournament) return null;
        const nextTournament = resolveBracketDraw(prev.tournament, bracketMatchId, winnerSide, now);
        return { ...prev, tournament: nextTournament };
      });
      announce(`Advanced ${winnerSide.toUpperCase()} winner in tournament bracket.`);
    },
    [commitOperatorState, announce]
  );

  const clearTournament = useCallback(() => {
    commitOperatorState((prev) => ({
      ...prev,
      tournament: null,
      match: prev.match.bracketLink ? { ...prev.match, bracketLink: null } : prev.match,
    }));
    announce('Cleared tournament bracket.');
  }, [commitOperatorState, announce]);

  const clearHistory = useCallback(() => {
    commitOperatorState((prev) => ({
      ...prev,
      history: [],
    }));
    announce('Cleared saved match history.');
  }, [commitOperatorState, announce]);

  return {
    state,
    storageAvailable,
    recoveredFromCorruption,
    isReadOnlyOperator,
    announcement,
    scoreFlash,
    takeOverControl,
    toggleClock,
    reconcileExpiredClock,
    recordScore,
    undoScore,
    recordPenalty,
    decrementPenalty,
    setName,
    setDuration,
    completeMatchManually,
    resetMatch,
    newMatch,
    setSoundEnabled,
    setSoundVolume,
    setMotionPreference,
    createTournament,
    loadBracketMatch,
    resolveDrawInBracket,
    clearTournament,
    clearHistory,
  };
}
