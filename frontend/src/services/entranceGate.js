export const ENTRANCE_SEEN_KEY = 'thulir-entrance-seen';

const browserSessionStorage = () => {
  try { return globalThis.sessionStorage; } catch { return undefined; }
};

export function readEntranceSeen(storage) {
  try {
    return (storage === undefined ? browserSessionStorage() : storage)?.getItem(ENTRANCE_SEEN_KEY) === 'true';
  } catch {
    // If storage is unavailable, avoid trapping visitors behind a repeatable gate.
    return true;
  }
}

export function markEntranceSeen(storage) {
  try {
    (storage === undefined ? browserSessionStorage() : storage)?.setItem(ENTRANCE_SEEN_KEY, 'true');
    return true;
  } catch {
    return false;
  }
}

export function shouldShowEntrance({ authResolved, user, page, seen }) {
  return Boolean(authResolved && !user && page === 'home' && !seen);
}
