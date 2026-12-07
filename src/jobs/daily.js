import { sendCurrencyReminders, syncAutoGrounding } from '../services/notify.js';

/**
 * Daily jobs (AGENTS.md §5): currency reminders (FR_18) and automatic-grounding
 * notifications (FR_20, FR_24). Runs on startup, on every login, and from the Demo tools page.
 * Idempotent: never sends the same email twice (currency_reminders, grounding_events).
 *
 * @param {{ db: import('better-sqlite3').Database, clock: { now(): Date } }} ctx
 * @returns {{ remindersSent: number, groundingNotices: number }}
 */
export function runDailyJobs({ db, clock }) {
  const now = clock.now();
  return db.transaction(() => {
    const remindersSent = sendCurrencyReminders(db, now); // FR_18
    let groundingNotices = 0;
    for (const plane of db.prepare('SELECT * FROM aircraft WHERE removed_at IS NULL').all()) {
      groundingNotices += syncAutoGrounding(db, now, plane); // FR_20, FR_24
    }
    return { remindersSent, groundingNotices };
  }).immediate();
}
