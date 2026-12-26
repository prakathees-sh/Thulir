export const PROFILE_KEY = 'thulir-ar-profile-v1';
export function readProfile(storage = globalThis.localStorage) {
  try { const raw = storage?.getItem(PROFILE_KEY); return raw ? JSON.parse(raw) : {}; }
  catch { return {}; }
}
export function saveDisplayName(value, storage = globalThis.localStorage) {
  const displayName = String(value ?? '').trim();
  if (!displayName) return { ok: false, error: 'empty' };
  if (displayName.length > 40) return { ok: false, error: 'long' };
  const current = readProfile(storage);
  try { storage.setItem(PROFILE_KEY, JSON.stringify({ ...current, displayName })); return { ok: true, profile: { ...current, displayName } }; }
  catch { return { ok: false, error: 'storage' }; }
}
