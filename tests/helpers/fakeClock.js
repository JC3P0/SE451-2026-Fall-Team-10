// Fake clock for tests (AGENTS.md §5). The app reads time only through clock.now().

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/**
 * Default "now" for tests: Monday 1 February 2027, 08:00 LOCAL time.
 * Chosen far from daylight-saving changes (US DST starts 14 Mar 2027) so that adding days
 * in tests always lands on the same wall-clock hour.
 */
export function defaultNow() {
  return new Date(2027, 1, 1, 8, 0, 0, 0);
}

/**
 * @param {Date} [start] initial time (local)
 */
export function createFakeClock(start = defaultNow()) {
  let current = new Date(start.getTime());
  return {
    /** @returns {Date} a copy of the current fake time */
    now() {
      return new Date(current.getTime());
    },
    set(date) {
      current = new Date(date.getTime());
    },
    advanceMs(ms) {
      current = new Date(current.getTime() + ms);
    },
    advanceSeconds(s) {
      this.advanceMs(s * 1000);
    },
    advanceMinutes(m) {
      this.advanceMs(m * MINUTE);
    },
    advanceHours(h) {
      this.advanceMs(h * 60 * MINUTE);
    },
    /** Moves by calendar days keeping the same local wall-clock time. */
    advanceDays(d) {
      const next = new Date(current.getTime());
      next.setDate(next.getDate() + d);
      current = next;
    },
  };
}

export { MINUTE, DAY };
