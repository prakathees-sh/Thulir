import test from 'node:test';
import assert from 'node:assert/strict';
import { markEntranceSeen, readEntranceSeen, shouldShowEntrance } from './entranceGate.js';

test('welcome is shown once per session and can be marked seen', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.equal(readEntranceSeen(storage), false);
  assert.equal(markEntranceSeen(storage), true);
  assert.equal(readEntranceSeen(storage), true);
});

test('unavailable storage fails open and does not block the landing experience', () => {
  const storage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(readEntranceSeen(storage), true);
  assert.equal(markEntranceSeen(storage), false);
});

test('welcome gate waits for auth and only appears on the public home route', () => {
  const base = { authResolved: true, user: null, page: 'home', seen: false };
  assert.equal(shouldShowEntrance({ ...base, authResolved: false }), false);
  assert.equal(shouldShowEntrance({ ...base, user: { role: 'citizen' } }), false);
  assert.equal(shouldShowEntrance({ ...base, page: 'report-details' }), false);
  assert.equal(shouldShowEntrance({ ...base, page: 'login' }), false);
  assert.equal(shouldShowEntrance(base), true);
});
