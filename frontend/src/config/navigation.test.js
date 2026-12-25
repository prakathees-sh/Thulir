import test from 'node:test';
import assert from 'node:assert/strict';
import { getRoleNavigation } from './navigation.js';

test('navigation exposes admin routes only to administrators', () => {
  const adminIds = getRoleNavigation('admin').map(({ id }) => id);
  assert.ok(adminIds.includes('admin-analytics'));
  assert.ok(adminIds.includes('admin-workforce'));
  for (const role of ['citizen', 'collector', 'organization']) {
    assert.equal(getRoleNavigation(role).some(({ id }) => id.startsWith('admin-')), false);
  }
});

test('each supported role retains its own routes and unknown roles get none', () => {
  assert.deepEqual(getRoleNavigation('citizen').map(({ id }) => id), ['home', 'report', 'my-reports', 'rewards', 'companion', 'facilities']);
  assert.ok(getRoleNavigation('collector').some(({ id }) => id === 'collector-assignments'));
  assert.ok(getRoleNavigation('organization').some(({ id }) => id === 'organization-requests'));
  assert.deepEqual(getRoleNavigation('unknown'), []);
});
