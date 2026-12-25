export const OPERATIONS_TIME_ZONE = 'Asia/Kolkata';

const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: OPERATIONS_TIME_ZONE,
  year: 'numeric', month: '2-digit', day: '2-digit',
});

export function operationsDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = Object.fromEntries(dateFormatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function operationsDayBounds(value = new Date()) {
  const key = operationsDateKey(value);
  if (!key) return null;
  const [year, month, day] = key.split('-').map(Number);
  // Asia/Kolkata is UTC+05:30 and has no daylight-saving transitions.
  const start = new Date(Date.UTC(year, month - 1, day) - 330 * 60_000);
  const end = new Date(start.getTime() + 24 * 60 * 60_000);
  return { start: start.toISOString(), end: end.toISOString(), key };
}

export function operationsWeekBounds(value = new Date()) {
  const key = operationsDateKey(value);
  if (!key) return null;
  const [year, month, day] = key.split('-').map(Number);
  const localDate = new Date(Date.UTC(year, month - 1, day));
  const daysSinceMonday = (localDate.getUTCDay() + 6) % 7;
  localDate.setUTCDate(localDate.getUTCDate() - daysSinceMonday);
  const monday = localDate.toISOString().slice(0, 10);
  const [weekYear, weekMonth, weekDay] = monday.split('-').map(Number);
  const start = new Date(Date.UTC(weekYear, weekMonth - 1, weekDay) - 330 * 60_000);
  return { start: start.toISOString(), end: new Date(start.getTime() + 7 * 24 * 60 * 60_000).toISOString(), key: monday };
}
