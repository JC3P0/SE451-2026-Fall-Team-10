// FR_07: day and week calendar of bookings and maintenance blocks.
import { fail } from '../util/http.js';
import { addDays, parseDate, ymd } from '../util/time.js';
import { listBookings, toBooking } from './bookings.js';

/** FR_07: the [from, to) range of a day or a Monday-to-Monday week (D-30). Throws 400. */
export function calendarRange(view, date) {
  if (view !== 'day' && view !== 'week') fail(400, 'The calendar view must be "day" or "week".');
  const d = parseDate(date);
  if (!d) fail(400, 'The calendar date must be YYYY-MM-DD.');
  let first = date;
  if (view === 'week') first = addDays(ymd(d), -((d.getDay() + 6) % 7)); // back to Monday
  const last = addDays(first, view === 'week' ? 7 : 1);
  return { from: `${first}T00:00`, to: `${last}T00:00` };
}

export function toBlock(b) {
  return { id: b.id, aircraftId: b.aircraft_id, start: b.start_time, end: b.end_time, reason: b.reason };
}

/** Confirmed and closed bookings plus maintenance blocks of one aircraft in [from, to). */
export function aircraftCalendar(db, aircraftId, from, to) {
  const bookings = listBookings(db,
    "b.aircraft_id = ? AND b.status IN ('confirmed', 'closed') AND b.start_time < ? AND b.end_time > ?",
    [aircraftId, to, from]).map((row) => toBooking(row));
  const maintenanceBlocks = db
    .prepare(`SELECT * FROM maintenance_blocks WHERE aircraft_id = ? AND start_time < ? AND end_time > ?
              ORDER BY start_time, id`)
    .all(aircraftId, to, from)
    .map(toBlock);
  return { bookings, maintenanceBlocks };
}
