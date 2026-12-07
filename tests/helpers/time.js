// Local-time formatting helpers matching the API contract (docs/API.md "Dates and times").

const pad = (n) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD' in local time */
export function ymd(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** 'YYYY-MM-DDTHH:MM' in local time (the API's booking time format) */
export function localDateTime(date) {
  return `${ymd(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 'YYYY-MM-DDTHH:MM:SS' in local time (audit timestamps) */
export function localTimestamp(date) {
  return `${localDateTime(date)}:${pad(date.getSeconds())}`;
}

/** The local calendar date `days` days after the clock's current date. */
export function dayFromNow(clock, days) {
  const d = clock.now();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d;
}

/** 'YYYY-MM-DD' for `days` days from the clock's current date (negative = past). */
export function dateFromNow(clock, days) {
  return ymd(dayFromNow(clock, days));
}

/**
 * A booking time string `days` days from the clock's date at local time `hhmm`.
 * slot(clock, 1, '10:00') -> tomorrow at 10:00.
 */
export function slot(clock, days, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = dayFromNow(clock, days);
  d.setHours(h, m, 0, 0);
  return localDateTime(d);
}
