import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultPersistedState,
  isLockActiveByOther,
  loadPersistedState,
  parsePersistedState,
  readOperatorLock,
  savePersistedState,
  STORAGE_KEY,
  writeOperatorLock,
  type StorageLike,
} from './storage';
import { addScore, startOrToggleClock } from './matchEngine';

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
}

class ThrowingStorage implements StorageLike {
  getItem(): string | null {
    throw new Error('SecurityError');
  }
  setItem(): void {
    throw new Error('QuotaExceededError');
  }
  removeItem(): void {
    throw new Error('SecurityError');
  }
}

test('corrupt or stale persisted state falls back safely without throwing', () => {
  const badJson = parsePersistedState('{broken json');
  assert.equal(badJson.corrupted, true);
  assert.equal(badJson.state.match.phase, 'ready');

  const wrongVersion = parsePersistedState(JSON.stringify({ schemaVersion: 99, match: {} }));
  assert.equal(wrongVersion.corrupted, true);

  const negativeScore = parsePersistedState(
    JSON.stringify({
      schemaVersion: 1,
      match: {
        matchId: 'm1',
        matchNumber: 1,
        phase: 'ready',
        durationMs: 180000,
        remainingMs: 180000,
        akaScore: -5,
        aoScore: 0,
      },
    })
  );
  assert.equal(negativeScore.corrupted, true);
});

test('unavailable storage keeps app usable and reports storageAvailable: false', () => {
  const res = loadPersistedState(new ThrowingStorage());
  assert.equal(res.storageAvailable, false);
  assert.equal(res.state.match.phase, 'ready');

  const nullRes = loadPersistedState(null);
  assert.equal(nullRes.storageAvailable, false);
  assert.equal(savePersistedState(nullRes.state, new ThrowingStorage()), false);
});

test('spectator initial-state recovery restores latest persisted match snapshot accurately', () => {
  const storage = new MemoryStorage();
  const t0 = 1_700_000_000_000;
  const initial = createDefaultPersistedState(t0);
  let match = startOrToggleClock(initial.match, [], t0).match;
  match = addScore(match, 'aka', 2, t0 + 3_000);
  match = addScore(match, 'ao', 3, t0 + 8_000);

  const saved = {
    ...initial,
    match,
    revision: 4,
  };
  assert.equal(savePersistedState(saved, storage), true);
  assert.ok(storage.getItem(STORAGE_KEY));

  // Late-joining spectator loads from persisted snapshot
  const recovered = loadPersistedState(storage, t0 + 10_000);
  assert.equal(recovered.storageAvailable, true);
  assert.equal(recovered.recoveredFromCorruption, false);
  assert.equal(recovered.state.match.matchId, match.matchId);
  assert.equal(recovered.state.match.phase, 'running');
  assert.equal(recovered.state.match.akaScore, 2);
  assert.equal(recovered.state.match.aoScore, 3);
  assert.equal(recovered.state.match.deadlineMs, match.deadlineMs);
});

test('single active operator lock detects live competing tab and expires stale locks', () => {
  const storage = new MemoryStorage();
  const t0 = 1_700_000_000_000;

  writeOperatorLock('tab_alpha', t0, storage);
  const lock = readOperatorLock(storage);
  assert.equal(isLockActiveByOther(lock, 'tab_alpha', t0 + 1000), false);
  assert.equal(isLockActiveByOther(lock, 'tab_beta', t0 + 1000), true);
  assert.equal(isLockActiveByOther(lock, 'tab_beta', t0 + 10_000), false);
});
