// Aircraft data, airworthiness status and the maintenance summary.
// FR_03, FR_04, FR_05, FR_19, FR_20, FR_25.
import { daysBetween, ymd } from '../util/time.js';

export const ENDORSEMENT_TYPES = Object.freeze(['complex', 'high_performance', 'tailwheel']);
export const ENDORSEMENT_LABELS = Object.freeze({
  complex: 'Complex',
  high_performance: 'High-Performance',
  tailwheel: 'Tailwheel',
});

export const PART91 = '14 CFR 91.409';
const DUE_SOON_DAYS = 30; // D-51
const DUE_SOON_HOURS = 10.0; // D-51
const HUNDRED = 100.0;

/** Round Hobbs arithmetic to hundredths so floating-point noise never moves a limit. */
export const hobbs = (x) => Math.round(x * 100) / 100;

export const requiredEndorsementsOf = (row) =>
  ENDORSEMENT_TYPES.filter((t) => row[`requires_${t}`] === 1);

/** Hours flown since the last 100-hour inspection, or null if not recorded. */
export function hoursSince100(row) {
  return row.last_100hr_hobbs === null || row.last_100hr_hobbs === undefined
    ? null
    : hobbs(row.current_hobbs - row.last_100hr_hobbs);
}

/**
 * Airworthiness right now (FR_19 manual grounding, FR_20 automatic grounding).
 * Evaluated whenever the aircraft is read, never by a timer (AGENTS.md §5), so an aircraft
 * becomes unbookable the moment an inspection comes due (QR_01).
 *
 * @returns {{ status: 'Airworthy'|'Grounded', statusReason: string|null,
 *             reasons: {code: string, cause: string, message: string, regulation: string}[] }}
 */
export function airworthiness(row, now) {
  const today = ymd(now);
  const reasons = [];
  // FR_19: grounded by a Mechanic
  if (row.grounded === 1) {
    reasons.push({
      code: 'GROUNDED', cause: 'manual', regulation: PART91,
      message: `${row.tail_number} is grounded by a mechanic: ${row.grounded_reason || 'no reason given'} (${PART91}).`,
    });
  }
  // FR_20: annual inspection (valid through the end of its due date, D-21)
  if (!row.annual_due) {
    reasons.push({ code: 'ANNUAL_OVERDUE', cause: 'annual', regulation: PART91,
      message: `${row.tail_number} has no annual inspection date on record (${PART91}).` });
  } else if (today > row.annual_due) {
    reasons.push({ code: 'ANNUAL_OVERDUE', cause: 'annual', regulation: PART91,
      message: `Annual inspection overdue since ${row.annual_due} (${PART91}).` });
  }
  // FR_20: 100-hour inspection (reached at >= 100.0 hours, D-51)
  const used = hoursSince100(row);
  if (used === null) {
    reasons.push({ code: 'HUNDRED_HOUR_OVERDUE', cause: 'hundred_hour', regulation: PART91,
      message: `${row.tail_number} has no 100-hour inspection on record (${PART91}).` });
  } else if (used >= HUNDRED) {
    reasons.push({ code: 'HUNDRED_HOUR_OVERDUE', cause: 'hundred_hour', regulation: PART91,
      message: `100-hour inspection due: ${used.toFixed(1)} hours since the last one (${PART91}).` });
  }
  return {
    status: reasons.length ? 'Grounded' : 'Airworthy',
    statusReason: reasons.length ? reasons.map((r) => r.message).join(' ') : null,
    reasons,
  };
}

/** FR_03 fleet list item. */
export function toListItem(row, now) {
  const { status, statusReason } = airworthiness(row, now);
  return {
    id: row.id,
    tailNumber: row.tail_number,
    makeModel: row.make_model,
    hourlyRate: row.hourly_rate_cents / 100,
    status,
    statusReason,
  };
}

// FR_05: one dated maintenance item.
function dateItem(due, today, regulation) {
  if (!due) return { dueDate: null, daysRemaining: null, status: 'Not recorded', regulation };
  const daysRemaining = daysBetween(today, due);
  const status = daysRemaining < 0 ? 'Overdue' : daysRemaining <= DUE_SOON_DAYS ? 'Due soon' : 'OK';
  return { dueDate: due, daysRemaining, status, regulation };
}

/** FR_05 maintenance summary (shown to renters; never contains logbook scans, FR_06). */
export function maintenanceSummary(db, row, now) {
  const today = ymd(now);
  const used = hoursSince100(row);
  let hundredHour;
  if (used === null) {
    hundredHour = { lastHobbs: null, dueHobbs: null, hoursRemaining: null, status: 'Not recorded', regulation: '14 CFR 91.409(b)' };
  } else {
    const hoursRemaining = hobbs(HUNDRED - used);
    hundredHour = {
      lastHobbs: row.last_100hr_hobbs,
      dueHobbs: hobbs(row.last_100hr_hobbs + HUNDRED),
      hoursRemaining,
      status: hoursRemaining <= 0 ? 'Overdue' : hoursRemaining <= DUE_SOON_HOURS ? 'Due soon' : 'OK',
      regulation: '14 CFR 91.409(b)',
    };
  }
  const by = row.maintenance_updated_by
    ? db.prepare('SELECT name FROM users WHERE id = ?').get(row.maintenance_updated_by)
    : null;
  return {
    annual: dateItem(row.annual_due, today, '14 CFR 91.409(a)'),
    hundredHour,
    elt: dateItem(row.elt_due, today, '14 CFR 91.207'),
    transponder: dateItem(row.transponder_due, today, '14 CFR 91.413'),
    pitotStatic: dateItem(row.pitot_static_due, today, '14 CFR 91.411'),
    updatedAt: row.maintenance_updated_at ?? null,
    updatedByName: by?.name ?? null,
  };
}

/** FR_22: open squawks of one aircraft. */
export function openSquawks(db, aircraftId) {
  return db
    .prepare(
      `SELECT s.id, s.description, s.status, s.reported_at, s.reported_by, u.name AS reporter
         FROM squawks s JOIN users u ON u.id = s.reported_by
        WHERE s.aircraft_id = ? AND s.status = 'Open' ORDER BY s.reported_at DESC, s.id DESC`,
    )
    .all(aircraftId)
    .map((s) => ({
      id: s.id, description: s.description, status: s.status, reportedAt: s.reported_at,
      reportedById: s.reported_by, reportedByName: s.reporter,
    }));
}

/** FR_04 + FR_05 + FR_22: everything about one aircraft on one page. */
export function toDetail(db, row, now) {
  return {
    ...toListItem(row, now),
    specs: {
      seats: row.seats,
      usefulLoadLb: row.useful_load_lb,
      usableFuelGal: row.usable_fuel_gal,
      cruiseKtas: row.cruise_ktas,
      avionics: row.avionics,
    },
    requiredEndorsements: requiredEndorsementsOf(row),
    currentHobbs: row.current_hobbs,
    maintenance: maintenanceSummary(db, row, now),
    openSquawks: openSquawks(db, row.id),
  };
}

/** An aircraft that has not been removed (FR_25 soft delete), or undefined. */
export function findAircraft(db, id) {
  return db.prepare('SELECT * FROM aircraft WHERE id = ? AND removed_at IS NULL').get(id);
}
