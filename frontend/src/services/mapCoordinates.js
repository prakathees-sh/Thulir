/** Return valid geographic coordinates without coercing missing values to zero. */
export function isValidMapCoordinate(latitude, longitude) {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) return false;
  if (!['number', 'string'].includes(typeof latitude) || !['number', 'string'].includes(typeof longitude)) return false;
  if (typeof latitude === 'string' && !latitude.trim()) return false;
  if (typeof longitude === 'string' && !longitude.trim()) return false;
  const lat = Number(latitude);
  const lng = Number(longitude);
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

export function filterMapCoordinates(items = []) {
  return items.filter((item) => isValidMapCoordinate(item?.latitude, item?.longitude));
}
