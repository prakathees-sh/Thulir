export const REPORT_DRAFT_VERSION = 1;

export const reportDraftKey = (userId) => `thulir-report-draft-v${REPORT_DRAFT_VERSION}:${String(userId)}`;

export function createReportSubmissionId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `report-${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function readReportDraft(userId, storage) {
  if (userId === null || userId === undefined) return null;
  try {
    const target = storage ?? globalThis.localStorage;
    const value = target?.getItem(reportDraftKey(userId));
    if (!value) return null;
    const draft = JSON.parse(value);
    return draft?.version === REPORT_DRAFT_VERSION ? draft : null;
  } catch {
    return null;
  }
}

export function saveReportDraft(userId, draft, storage) {
  if (userId === null || userId === undefined) return false;
  try {
    const target = storage ?? globalThis.localStorage;
    if (!target) return false;
    target.setItem(reportDraftKey(userId), JSON.stringify({
      version: REPORT_DRAFT_VERSION,
      category: draft.category || '',
      issueCategory: draft.issueCategory || '',
      reportedSeverity: draft.reportedSeverity || 'unassessed',
      estimatedWeightKg: draft.estimatedWeightKg || '',
      description: draft.description || '',
      district: draft.district || '',
      ward: draft.ward || '',
      latitude: draft.latitude ?? null,
      longitude: draft.longitude ?? null,
      aiAnalysisConsent: Boolean(draft.aiAnalysisConsent),
      hasPhoto: Boolean(draft.hasPhoto),
      submissionId: draft.submissionId || '',
      updatedAt: new Date().toISOString(),
    }));
    return true;
  } catch {
    return false;
  }
}

export function discardReportDraft(userId, storage) {
  if (userId === null || userId === undefined) return false;
  try {
    const target = storage ?? globalThis.localStorage;
    if (!target) return false;
    target.removeItem(reportDraftKey(userId));
    return true;
  } catch {
    return false;
  }
}

export function parseManualCoordinates(latitude, longitude) {
  const latText = String(latitude ?? '').trim();
  const lngText = String(longitude ?? '').trim();
  if (!latText || !lngText) return null;
  const lat = Number(latText);
  const lng = Number(lngText);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { latitude: Number(lat.toFixed(6)), longitude: Number(lng.toFixed(6)) };
}
