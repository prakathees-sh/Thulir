import test from 'node:test';
import assert from 'node:assert/strict';
import { filterMapCoordinates, isValidMapCoordinate } from './mapCoordinates.js';

test('coordinate validation rejects missing, blank and out-of-range values', () => {
  for (const [lat, lng] of [[null, 1], [1, undefined], ['', '2'], [' ', '2'], [91, 0], [0, 181], ['nope', 0], [false, 0]]) {
    assert.equal(isValidMapCoordinate(lat, lng), false);
  }
});

test('coordinate validation accepts numeric strings and legitimate zero coordinates', () => {
  assert.equal(isValidMapCoordinate('0', '0'), true);
  assert.equal(isValidMapCoordinate('11.2', '78.3'), true);
});

test('map coordinate filtering excludes invalid reports without moving their coordinates', () => {
  const valid = { id: 1, latitude: '11.2', longitude: '78.3' };
  assert.deepEqual(filterMapCoordinates([valid, { id: 2, latitude: null, longitude: null }]), [valid]);
});
