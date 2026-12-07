// Local date/time helpers (DECISIONS.md D-20, D-21; docs/API.md "Dates and times").
// Nothing here reads the system clock: callers pass in clock.now() (AGENTS.md §5).

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' (local) */
export function ymd(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 'YYYY-MM-DDTHH:MM' (local) — booking, hold and block times */
export function localDateTime(date) {
  return `${ymd(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 'YYYY-MM-DDTHH:MM:SS' (local) — audit timestamps */
export function localTimestamp(date) {
  return `${localDateTime(date)}:${pad(date.getSeconds())}`;
}

/** Parse 'YYYY-MM-DD'. Returns a local Date at 00:00, or null if malformed or not a real date. */
export function parseDate(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return ymd(d) === value ? d : null;
}

/** Parse 'YYYY-MM-DDTHH:MM'. Returns a local Date, or null if malformed or not a real time. */
export function parseLocalDateTime(value) {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return localDateTime(d) === value ? d : null;
}

/** Calendar days from date string a to date string b (b − a). DST-safe. */
export function daysBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
}

/** 'YYYY-MM-DD' plus n calendar days. */
export function addDays(dateStr, n) {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + n);
  return ymd(d);
}

/** The calendar date part of a 'YYYY-MM-DDTHH:MM' string. */
export const datePart = (dt) => dt.slice(0, 10);

/**
 * The last calendar day touched by a booking [start, end): end is exclusive, so a flight that
 * ends exactly at 00:00 does not touch that day.
 */
export function lastDayOf(start, end) {
  return end.slice(11) === '00:00' && datePart(end) > datePart(start) ? addDays(datePart(end), -1) : datePart(end);
}
