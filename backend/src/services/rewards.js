import { operationsDayBounds } from '../utils/timePolicy.js';

export const REWARD_CATEGORY_MAP = new Map([
  ['Plastic Waste', 'Plastic'], ['plastic', 'Plastic'], ['Plastic', 'Plastic'],
  ['Paper and Cardboard', 'Paper and cardboard'], ['Paper and cardboard', 'Paper and cardboard'],
  ['Metal', 'Metal'], ['Glass', 'Glass'], ['Organic Waste', 'Organic waste'], ['Organic waste', 'Organic waste'],
]);
export const normalizeRewardCategory = (value) => REWARD_CATEGORY_MAP.get(String(value || '').trim()) || null;
export const getRewardConfig = (db) => Object.fromEntries(db.prepare('SELECT config_key,value_int FROM reward_config').all().map((row) => [row.config_key, Number(row.value_int)]));
export const confirmedCountToday = (db, userId, now = new Date()) => {
  const bounds = operationsDayBounds(now);
  if (!bounds) return 0;
  return Number(db.prepare("SELECT COUNT(*) n FROM reward_events WHERE citizen_id=? AND status='confirmed' AND confirmed_at>=? AND confirmed_at<?").get(userId, bounds.start, bounds.end).n || 0);
};
export const confirmEligibleReward = (db, { userId, eventId, category, source, reportId = null, assignmentId = null, actorId = null, now = new Date().toISOString() }) => {
  const normalized = normalizeRewardCategory(category);
  if (!normalized) return { eligible: false, created: false, reason: 'category_not_eligible' };
  const existing = assignmentId
    ? db.prepare('SELECT * FROM reward_events WHERE source_assignment_id=?').get(assignmentId)
    : db.prepare('SELECT * FROM reward_events WHERE citizen_id=? AND client_event_id=?').get(userId, eventId);
  if (existing) return { eligible: true, created: false, duplicate: true, event: existing };
  const config = getRewardConfig(db), dailyLimit = Math.max(0, config.daily_confirmed_limit ?? 3);
  const withinLimit = confirmedCountToday(db, userId, new Date(now)) < dailyLimit;
  const status = withinLimit ? 'confirmed' : 'pending';
  const points = withinLimit ? Math.max(0, config.points_per_event ?? 10) : 0;
  const result = db.prepare(`INSERT INTO reward_events(citizen_id,client_event_id,source,source_assignment_id,report_id,category,status,points,review_note,reviewed_by,reviewed_at,created_at,confirmed_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(userId, eventId, source, assignmentId, reportId, normalized, status, points, withinLimit ? null : 'Daily reward limit reached; awaiting review.', withinLimit ? actorId : null, withinLimit ? now : null, now, withinLimit ? now : null);
  return { eligible: true, created: true, status, points, eventId: Number(result.lastInsertRowid) };
};
export const createFacilityReceiptReward = (db, { userId, assignmentId, reportId, category, actorId, now }) =>
  confirmEligibleReward(db, { userId, assignmentId, reportId, category, actorId, now, source: 'facility_receipt', eventId: `facility-receipt:${assignmentId}` });
