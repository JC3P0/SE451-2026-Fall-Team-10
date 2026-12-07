/**
 * Daily jobs (AGENTS.md §5): currency reminders (FR_18) and automatic-grounding
 * notifications (FR_20, FR_24). Runs on startup, on every login, and from the Demo tools page.
 * Must be idempotent: never send the same email twice.
 *
 * Phase 1 stub: throws so tests that depend on it fail (red) instead of silently passing.
 *
 * @param {{ db: import('better-sqlite3').Database, clock: { now(): Date } }} ctx
 * @returns {{ remindersSent: number, groundingNotices: number }}
 */
export function runDailyJobs(ctx) { // eslint-disable-line no-unused-vars
  throw new Error('runDailyJobs is not implemented yet (FR_18, FR_20, FR_24). Planned for Phase 2.');
}
