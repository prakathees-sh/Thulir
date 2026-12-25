import test from 'node:test';
import assert from 'node:assert/strict';
import { getGeolocationErrorKind } from './mapErrors.js';

test('geolocation failure states distinguish denied, timed out and unavailable', () => {
  assert.equal(getGeolocationErrorKind(1), 'denied');
  assert.equal(getGeolocationErrorKind(3), 'timeout');
  assert.equal(getGeolocationErrorKind(2), 'unavailable');
});
