import { operationsDayBounds } from '../utils/timePolicy.js';
import { execute, selectAll, selectOne } from '../db/query.js';

export const REWARD_CATEGORY_MAP = new Map([
  ['Plastic Waste', 'Plastic'], ['plastic', 'Plastic'], ['Plastic', 'Plastic'],
  ['Paper and Cardboard', 'Paper and cardboard'], ['Paper and cardboard', 'Paper and cardboard'],
  ['Metal', 'Metal'], ['Glass', 'Glass'], ['Organic Waste', 'Organic waste'], ['Organic waste', 'Organic waste'],
]);
export const normalizeRewardCategory = (value) => REWARD_CATEGORY_MAP.get(String(value || '').trim()) || null;
export const getRewardConfig = async (db) => Object.fromEntries((await selectAll(db, 'SELECT config_key,value_int FROM reward_config')).map((row) => [row.config_key, Number(row.value_int)]));
export const confirmedCountToday = async (db, userId, now = new Date()) => {
  const bounds = operationsDayBounds(now);
  if (!bounds) return 0;
  return Number((await selectOne(db, "SELECT COUNT(*) n FROM reward_events WHERE citizen_id=? AND status='confirmed' AND confirmed_at>=? AND confirmed_at<?", [userId, bounds.start, bounds.end])).n || 0);
};
export const confirmEligibleReward = async (db, { userId, eventId, category, source, reportId = null, assignmentId = null, actorId = null, now = new Date().toISOString() }) => {
  const normalized = normalizeRewardCategory(category);
  if (!normalized) return { eligible: false, created: false, reason: 'category_not_eligible' };
  const existing = assignmentId
    ? await selectOne(db, 'SELECT * FROM reward_events WHERE source_assignment_id=?', [assignmentId])
    : await selectOne(db, 'SELECT * FROM reward_events WHERE citizen_id=? AND client_event_id=?', [userId, eventId]);
  if (existing) return { eligible: true, created: false, duplicate: true, event: existing };
  const config = await getRewardConfig(db), dailyLimit = Math.max(0, config.daily_confirmed_limit ?? 3);
  const withinLimit = await confirmedCountToday(db, userId, new Date(now)) < dailyLimit;
  const status = withinLimit ? 'confirmed' : 'pending';
  const points = withinLimit ? Math.max(0, config.points_per_event ?? 10) : 0;
  const result = await execute(db, `INSERT INTO reward_events(citizen_id,client_event_id,source,source_assignment_id,report_id,category,status,points,review_note,reviewed_by,reviewed_at,created_at,confirmed_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`, [userId, eventId, source, assignmentId, reportId, normalized, status, points, withinLimit ? null : 'Daily reward limit reached; awaiting review.', withinLimit ? actorId : null, withinLimit ? now : null, now, withinLimit ? now : null]);
  return { eligible: true, created: true, status, points, eventId: Number(result.lastInsertRowid) };
};
export const createFacilityReceiptReward = (db, input) =>
  confirmEligibleReward(db, { ...input, source: 'facility_receipt', eventId: `facility-receipt:${input.assignmentId}` });
