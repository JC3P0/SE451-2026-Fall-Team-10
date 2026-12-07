// Pilot eligibility and airworthiness checks for a booking.
// FR_14, FR_15, FR_16, FR_17, FR_19, FR_20, QR_01.
import { daysBetween, lastDayOf, ymd, datePart } from '../util/time.js';
import { ENDORSEMENT_LABELS, PART91, airworthiness, requiredEndorsementsOf } from './aircraft.js';

// FR_15: the three currency items, with the regulation each one comes from (AGENTS.md §6).
export const CURRENCY = Object.freeze([
  { item: 'medical', key: 'medical', code: 'MEDICAL', label: 'Medical', regulation: '14 CFR 61.23' },
  { item: 'flight_review', key: 'flightReview', code: 'FLIGHT_REVIEW', label: 'Flight review', regulation: '14 CFR 61.56' },
  { item: 'landings_90_day', key: 'landings90Day', code: 'LANDINGS_90_DAY', label: '90-day takeoffs and landings', regulation: '14 CFR 61.57' },
]);
export const ENDORSEMENT_REG = '14 CFR 61.31';
const DUE_SOON_DAYS = 30;

/** FR_15: status label of a currency item (D-43). */
export function currencyStatus(expiresOn, today) {
  if (!expiresOn) return 'Not on file';
  const days = daysBetween(today, expiresOn);
  return days < 0 ? 'Expired' : days <= DUE_SOON_DAYS ? 'Due soon' : 'Current';
}

/** FR_15: { medical, flightReview, landings90Day } currency items of a pilot. */
export function currencyOf(db, userId, now) {
  const today = ymd(now);
  const rows = db.prepare('SELECT item, expires_on FROM currency_items WHERE user_id = ?').all(userId);
  const byItem = Object.fromEntries(rows.map((r) => [r.item, r.expires_on]));
  const out = {};
  for (const c of CURRENCY) {
    const expiresOn = byItem[c.item] ?? null;
    out[c.key] = { expiresOn, status: currencyStatus(expiresOn, today), regulation: c.regulation };
  }
  return out;
}

/**
 * FR_16 / FR_17 / QR_01: every rule a booking of `plane` by `pilotId` for [start, end) must pass.
 * Date rules are checked against the whole flight (D-40): an item that expires before the
 * flight ends blocks it. Returns all checks and all failed reasons (never only the first).
 *
 * @returns {{ eligible: boolean, checks: object[], reasons: object[] }}
 */
export function checkEligibility(db, { pilotId, plane, start, end, now }) {
  const today = ymd(now);
  const lastDay = lastDayOf(start, end);
  const flightDay = datePart(start);
  const tail = plane.tail_number;
  const checks = [];
  const reasons = [];

  // FR_15, FR_16: medical, flight review, 90-day takeoffs and landings
  const currency = currencyOf(db, pilotId, now);
  for (const c of CURRENCY) {
    const { expiresOn, status } = currency[c.key];
    let message;
    let ok = false;
    if (!expiresOn) message = `No ${c.label.toLowerCase()} is on file (${c.regulation}).`;
    else if (expiresOn < today) message = `Your ${c.label.toLowerCase()} expired on ${expiresOn} (${c.regulation}).`;
    else if (expiresOn < lastDay) message = `Your ${c.label.toLowerCase()} expires on ${expiresOn}, before this flight on ${flightDay} ends (${c.regulation}).`;
    else {
      ok = true;
      message = `${c.label} valid through ${expiresOn}.`;
    }
    checks.push({ item: c.item, ok, status, expiresOn, message, regulation: c.regulation });
    if (!ok) reasons.push({ code: c.code, item: c.item, message, regulation: c.regulation });
  }

  // FR_14, FR_16: every endorsement the aircraft requires must be CFI-approved
  const endorsements = db.prepare('SELECT type, status FROM endorsements WHERE user_id = ?').all(pilotId);
  for (const type of requiredEndorsementsOf(plane)) {
    const mine = endorsements.filter((e) => e.type === type).map((e) => e.status);
    const label = ENDORSEMENT_LABELS[type];
    const status = mine.includes('Approved') ? 'Approved' : mine.includes('Pending') ? 'Pending'
      : mine.includes('Rejected') ? 'Rejected' : 'Not on file';
    const ok = status === 'Approved';
    const why = { Pending: 'Yours is Pending CFI review.', Rejected: 'Yours was rejected by a CFI.', 'Not on file': 'You have none on file.' }[status];
    const message = ok
      ? `${label} endorsement approved.`
      : `${tail} requires an approved ${label} endorsement (${ENDORSEMENT_REG}). ${why}`;
    checks.push({ item: type, ok, status, message, regulation: ENDORSEMENT_REG });
    if (!ok) reasons.push({ code: 'ENDORSEMENT', item: type, message, regulation: ENDORSEMENT_REG });
  }

  // FR_19, FR_20: airworthiness now, plus an annual that runs out before the flight ends (D-40)
  const air = airworthiness(plane, now);
  const airReasons = air.reasons.map((r) => ({ code: r.code, item: r.cause === 'manual' ? 'grounded' : r.cause, message: r.message, regulation: r.regulation }));
  if (plane.annual_due && plane.annual_due >= today && plane.annual_due < lastDay) {
    airReasons.push({
      code: 'ANNUAL_OVERDUE', item: 'annual', regulation: PART91,
      message: `${tail}'s annual inspection expires on ${plane.annual_due}, before this flight on ${flightDay} ends (${PART91}).`,
    });
  }
  checks.push({
    item: 'airworthiness',
    ok: airReasons.length === 0,
    status: airReasons.length ? 'Grounded' : 'Airworthy',
    message: airReasons.length ? airReasons.map((r) => r.message).join(' ') : `${tail} is airworthy.`,
    regulation: PART91,
  });
  reasons.push(...airReasons);

  return { eligible: reasons.length === 0, checks, reasons };
}

/** FR_17: what the user can do next, for a list of failed rules. */
export function nextStepFor(reasons) {
  const codes = new Set(reasons.map((r) => r.code));
  const steps = [];
  if (codes.has('ENDORSEMENT')) steps.push('Upload the endorsement under My Credentials and ask a CFI to approve it.');
  const cur = CURRENCY.filter((c) => codes.has(c.code)).map((c) => c.label.toLowerCase());
  if (cur.length) steps.push(`Upload your current ${cur.join(', ')} under My Credentials.`);
  if (['GROUNDED', 'ANNUAL_OVERDUE', 'HUNDRED_HOUR_OVERDUE'].some((c) => codes.has(c))) {
    steps.push('Choose another aircraft from the Fleet page, or pick a time after a mechanic returns this one to service.');
  }
  if (codes.has('OVERLAP')) steps.push('Accept a standby booking (it is confirmed automatically if the booking is cancelled), or choose another time or aircraft.');
  if (codes.has('MAINTENANCE_BLOCK')) steps.push('Choose a time outside the maintenance block, or another aircraft.');
  if (codes.has('HOLD')) steps.push('Another renter is finishing a booking for this slot; try again in 5 minutes or choose another time.');
  if (codes.has('CFI_UNAVAILABLE')) steps.push('Choose another CFI who is available, or another time.');
  return steps.join(' ') || 'Choose another time or aircraft.';
}

/**
 * FR_17 blocked-booking body (docs/API.md): error names the aircraft and, for rule violations,
 * cites the regulation; reasons lists every failed rule; nextStep says what to do.
 */
export function blockedBody(tail, reasons, { standbyOffered, what = 'Booking', nextStep } = {}) {
  const messages = reasons.map((r) => r.message).join(' ');
  const body = {
    blocked: true,
    error: messages.includes(tail) ? `${what} blocked: ${messages}` : `${what} for ${tail} blocked: ${messages}`,
    reasons,
    nextStep: nextStep ?? nextStepFor(reasons),
  };
  if (standbyOffered !== undefined) body.standbyOffered = standbyOffered;
  return body;
}
