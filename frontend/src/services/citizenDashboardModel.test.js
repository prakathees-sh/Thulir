import test from 'node:test';
import assert from 'node:assert/strict';
import { getRewardPresentation, summarizeCitizenReports } from './citizenDashboardModel.js';

test('citizen summary counts report lifecycle statuses and keeps recent order', () => {
  const reports = [
    { id: 4, status: 'reopened' },
    { id: 3, status: 'resolved' },
    { id: 2, status: 'rejected' },
    { id: 1, status: 'assigned' },
  ];
  assert.deepEqual(summarizeCitizenReports(reports), {
    total: 4,
    awaitingResolution: 2,
    resolved: 1,
    recent: reports.slice(0, 3),
  });
  assert.deepEqual(summarizeCitizenReports(null), { total: 0, awaitingResolution: 0, resolved: 0, recent: [] });
});

test('reward presentation uses server-confirmed points, thresholds and achievements only', () => {
  const data = {
    mode: 'server_confirmed',
    summary: { confirmedPoints: 50, confirmedEvents: 5, activeDays: 2, pendingRewards: 1 },
    plant: { index: 2, stage: 'young_plant', progress: .5, currentThreshold: 5, nextThreshold: 15, eventsToNext: 5 },
    achievements: [{ key: 'green_start', unlocked: true, progress: 5, threshold: 5 }],
    events: [{ id: 5, status: 'pending', points: 0 }],
    displayName: 'Fern',
    leaderboardOptOut: true,
  };
  assert.deepEqual(getRewardPresentation(data), {
    stage: 'young_plant', stageIndex: 2, progress: .5, currentThreshold: 5, nextThreshold: 15,
    eventsToNext: 5, confirmedPoints: 50, confirmedEvents: 5, activeDays: 2, pendingRewards: 1,
    achievements: data.achievements, events: data.events, displayName: 'Fern', leaderboardOptOut: true,
  });
  assert.equal(getRewardPresentation({ ...data, mode: 'local_demo' }), null);
  assert.equal(getRewardPresentation({ ...data, plant: { index: 9, stage: 'invented' } }), null);
});

test('plant presentation covers zero points through the server configured maximum stage', () => {
  const stages = [
    ['seed', 0, 0], ['sprout', 1, 10], ['young_plant', 2, 50], ['mature_plant', 3, 100], ['bloom', 4, 100],
  ];
  for (const [stage, index, progress] of stages) {
    const view = getRewardPresentation({ mode: 'server_confirmed', summary: { confirmedPoints: 0, confirmedEvents: 0, activeDays: 0, pendingRewards: 0 }, plant: { stage, index, progress, eventsToNext: index === 4 ? 0 : 1, nextThreshold: index === 4 ? null : index + 1 }, achievements: [] });
    assert.equal(view.stage, stage);
    assert.equal(view.stageIndex, index);
    assert.equal(view.confirmedPoints, 0);
    assert.equal(view.nextThreshold, index === 4 ? null : index + 1);
  }
});

test('pending claims and corrected events remain visible without adding points', () => {
  const data = { mode: 'server_confirmed', summary: { confirmedPoints: 0, confirmedEvents: 0, activeDays: 0, pendingRewards: 2 }, plant: { stage: 'seed', index: 0, progress: 0, eventsToNext: 1 }, events: [{ id: 2, status: 'pending', points: 0 }, { id: 1, status: 'corrected', points: 0 }] };
  const view = getRewardPresentation(data);
  assert.equal(view.confirmedPoints, 0);
  assert.equal(view.pendingRewards, 2);
  assert.deepEqual(view.events, data.events);
  assert.equal(getRewardPresentation({ ...data, mode: 'camera_estimate' }), null);
});
