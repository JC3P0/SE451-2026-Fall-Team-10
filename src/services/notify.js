// Notifications. Email is never sent: every email is a row in the `outbox` table, our stand-in
// for the email service of spec Section 2.6 (AGENTS.md §5, D-15). FR_18, FR_23, FR_24.
import { localDateTime, localTimestamp, daysBetween, ymd } from '../util/time.js';
import { airworthiness } from './aircraft.js';
import { CURRENCY } from './eligibility.js';

/** Write one email to the outbox. */
export function sendEmail(db, now, { toUserId = null, toEmail, subject, body, requirement }) {
  db.prepare('INSERT INTO outbox (to_user_id, to_email, subject, body, requirement, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(toUserId, toEmail, subject, body, requirement, localTimestamp(now));
}

/**
 * FR_24: email every renter with a FUTURE (start > now) confirmed or standby booking on the
 * aircraft (D-55). Bookings are kept, not cancelled. Returns the number of renters notified.
 */
export function notifyGrounded(db, now, plane, reasonText) {
  const renters = db
    .prepare(`SELECT u.id, u.email, u.name, MIN(b.start_time) AS first_start, COUNT(*) AS n
                FROM bookings b JOIN users u ON u.id = b.pilot_id
               WHERE b.aircraft_id = ? AND b.status IN ('confirmed', 'standby') AND b.start_time > ?
               GROUP BY u.id ORDER BY u.id`)
    .all(plane.id, localDateTime(now));
  for (const r of renters) {
    sendEmail(db, now, {
      toUserId: r.id, toEmail: r.email, requirement: 'FR_24',
      subject: `Aero: ${plane.tail_number} has been grounded`,
      body: `Hello ${r.name},\n\n${plane.tail_number} (${plane.make_model}) has been grounded and cannot be flown until a mechanic returns it to service.\nReason: ${reasonText}\n\nYou have ${r.n} upcoming booking(s) on this aircraft, the first on ${r.first_start.replace('T', ' ')}. Your booking has not been cancelled: you can cancel it under My Bookings or choose another aircraft.\n\n— Aero`,
    });
  }
  return renters.length;
}

/**
 * FR_20, FR_24: keep one `grounding_events` row per automatic grounding episode (annual passed,
 * 100-hour reached) so renters are notified exactly once, and close episodes that have ended.
 * Called by runDailyJobs(), after a flight is closed, and after maintenance data changes.
 * Returns the number of renters notified.
 */
export function syncAutoGrounding(db, now, plane) {
  const air = airworthiness(plane, now);
  const active = new Map(air.reasons.filter((r) => r.cause !== 'manual').map((r) => [r.cause, r]));
  const stamp = localTimestamp(now);
  let notified = 0;
  const open = db.prepare(`SELECT * FROM grounding_events WHERE aircraft_id = ? AND ended_at IS NULL AND cause <> 'manual'`).all(plane.id);
  for (const ev of open) {
    if (!active.has(ev.cause)) db.prepare('UPDATE grounding_events SET ended_at = ? WHERE id = ?').run(stamp, ev.id);
  }
  for (const [cause, reason] of active) {
    if (open.some((ev) => ev.cause === cause)) continue;
    const id = Number(db.prepare('INSERT INTO grounding_events (aircraft_id, cause, started_at) VALUES (?, ?, ?)')
      .run(plane.id, cause, stamp).lastInsertRowid);
    notified += notifyGrounded(db, now, plane, `${reason.message} The aircraft was grounded automatically.`);
    db.prepare('UPDATE grounding_events SET notified_at = ? WHERE id = ?').run(stamp, id);
  }
  return notified;
}

/**
 * FR_18: email a pilot once when a currency item is 30 days or less from expiring
 * (0 < days ≤ 30), never twice for the same user + item + expiration date (D-44).
 * Returns the number of reminders sent.
 */
export function sendCurrencyReminders(db, now) {
  const today = ymd(now);
  const rows = db
    .prepare(`SELECT c.user_id, c.item, c.expires_on, u.email, u.name FROM currency_items c
                JOIN users u ON u.id = c.user_id
               WHERE NOT EXISTS (SELECT 1 FROM currency_reminders r
                                  WHERE r.user_id = c.user_id AND r.item = c.item AND r.expires_on = c.expires_on)
               ORDER BY c.user_id, c.item`)
    .all();
  let sent = 0;
  for (const row of rows) {
    const days = daysBetween(today, row.expires_on);
    if (days <= 0 || days > 30) continue;
    const c = CURRENCY.find((x) => x.item === row.item);
    sendEmail(db, now, {
      toUserId: row.user_id, toEmail: row.email, requirement: 'FR_18',
      subject: `Aero reminder: your ${c.label} expires on ${row.expires_on}`,
      body: `Hello ${row.name},\n\nYour ${c.label.toLowerCase()} expires on ${row.expires_on} (in ${days} day${days === 1 ? '' : 's'}). After that date Aero cannot accept your bookings (${c.regulation}).\nUpload the renewed document under My Credentials.\n\n— Aero`,
    });
    db.prepare('INSERT INTO currency_reminders (user_id, item, expires_on, sent_at) VALUES (?, ?, ?, ?)')
      .run(row.user_id, row.item, row.expires_on, localTimestamp(now));
    sent += 1;
  }
  return sent;
}

/** FR_23: email every Mechanic about a new squawk (D-13). Returns the number of emails. */
export function notifyMechanics(db, now, plane, squawk, reporterName) {
  const mechanics = db.prepare("SELECT id, email, name FROM users WHERE role = 'Mechanic' ORDER BY id").all();
  for (const m of mechanics) {
    sendEmail(db, now, {
      toUserId: m.id, toEmail: m.email, requirement: 'FR_23',
      subject: `Aero: new squawk on ${plane.tail_number}`,
      body: `Hello ${m.name},\n\n${reporterName} reported a squawk on ${plane.tail_number} (${plane.make_model}) at ${squawk.reported_at.replace('T', ' ')}:\n\n"${squawk.description}"\n\nOpen the Squawks page in Aero to review it, and ground the aircraft if needed.\n\n— Aero`,
    });
  }
  return mechanics.length;
}
