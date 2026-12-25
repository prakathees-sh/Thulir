export function getGeolocationErrorKind(code, codes = {}) {
  if (code === codes.PERMISSION_DENIED || code === 1) return 'denied';
  if (code === codes.TIMEOUT || code === 3) return 'timeout';
  return 'unavailable';
}
