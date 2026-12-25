import test from 'node:test';
import assert from 'node:assert/strict';
import { getNewlyConfirmedReward, REWARD_CONFIRMATION_SEEN_KEY } from './rewardCelebration.js';

const confirmed = (id) => ({ id, status: 'confirmed', confirmed_at: '2026-12-25T00:00:00.000Z', points: 10 });

test('first observed confirmation establishes a baseline without celebrating old rewards', () => {
  const values = new Map();
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  assert.equal(getNewlyConfirmedReward({ events: [confirmed(4)] }, storage), null);
  assert.equal(values.get(REWARD_CONFIRMATION_SEEN_KEY), '4');
});

test('a new confirmed event is returned once and refresh does not repeat it', () => {
  const values = new Map([[REWARD_CONFIRMATION_SEEN_KEY, '4']]);
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(getNewlyConfirmedReward({ events: [confirmed(5), confirmed(4)] }, storage).id, 5);
  assert.equal(getNewlyConfirmedReward({ events: [confirmed(5), confirmed(4)] }, storage), null);
});

test('pending, corrected and rejected events never celebrate', () => {
  const values = new Map([[REWARD_CONFIRMATION_SEEN_KEY, '4']]);
  const storage = { getItem: (key) => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(getNewlyConfirmedReward({ events: [{ id: 5, status: 'pending', points: 0 }] }, storage), null);
  assert.equal(getNewlyConfirmedReward({ events: [{ id: 5, status: 'corrected', points: 0, confirmed_at: 'x' }] }, storage), null);
  assert.equal(getNewlyConfirmedReward({ events: [{ id: 5, status: 'rejected', points: 0 }] }, storage), null);
});
