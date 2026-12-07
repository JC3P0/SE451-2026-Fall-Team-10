import { Router } from 'express';
import { resolve, join } from 'node:path';
import { fail, requireRole, toId } from '../util/http.js';
import { localDateTime, localTimestamp, parseDate } from '../util/time.js';
import { singleFile, checkFile, storeFile } from '../util/upload.js';
import {
  ENDORSEMENT_TYPES, findAircraft, toDetail, toListItem, hobbs,
} from '../services/aircraft.js';
import { notifyGrounded, notifyMechanics, syncAutoGrounding } from '../services/notify.js';
import { aircraftCalendar, calendarRange, toBlock } from '../services/schedule.js';
import { parseSlot, throwBlocked } from '../services/bookings.js';

const STAFF = ['Mechanic', 'Administrator'];
const MAINTENANCE_FIELDS = {
  annualDue: 'annual_due',
  eltDue: 'elt_due',
  transponderDue: 'transponder_due',
  pitotStaticDue: 'pitot_static_due',
  last100HourHobbs: 'last_100hr_hobbs',
};

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined;

/**
 * FR_25 / FR_05: validate aircraft fields from a request body and map them to columns.
 * Only fields present in the body are returned. Throws 400 with a sentence on bad input.
 */
function aircraftColumns(body, allowed) {
  const cols = {};
  const want = (k) => allowed.includes(k) && has(body, k);
  const bad = (msg) => fail(400, `Aircraft not saved: ${msg}`);

  if (want('tailNumber')) {
    if (typeof body.tailNumber !== 'string' || !body.tailNumber.trim()) bad('a tail number is required.');
    cols.tail_number = body.tailNumber.trim().toUpperCase();
  }
  if (want('makeModel')) {
    if (typeof body.makeModel !== 'string' || !body.makeModel.trim()) bad('a make and model is required.');
    cols.make_model = body.makeModel.trim();
  }
  if (want('hourlyRate')) {
    if (!isNum(body.hourlyRate) || body.hourlyRate < 0) bad('the hourly rate must be a number of dollars, 0 or more.');
    cols.hourly_rate_cents = Math.round(body.hourlyRate * 100);
  }
  for (const [key, col, int] of [['seats', 'seats', true], ['usefulLoadLb', 'useful_load_lb', false],
    ['usableFuelGal', 'usable_fuel_gal', false], ['cruiseKtas', 'cruise_ktas', true]]) {
    if (!want(key)) continue;
    const v = body[key];
    if (v !== null && (!isNum(v) || v < 0 || (int && !Number.isInteger(v)))) bad(`${key} must be ${int ? 'a whole number' : 'a number'}, 0 or more.`);
    cols[col] = v;
  }
  if (want('avionics')) {
    if (body.avionics !== null && typeof body.avionics !== 'string') bad('avionics must be text.');
    cols.avionics = body.avionics === null ? null : body.avionics.trim();
  }
  if (want('requiredEndorsements')) {
    const list = body.requiredEndorsements ?? [];
    if (!Array.isArray(list) || list.some((t) => !ENDORSEMENT_TYPES.includes(t))) {
      bad(`required endorsements must be a list of: ${ENDORSEMENT_TYPES.join(', ')}.`);
    }
    for (const t of ENDORSEMENT_TYPES) cols[`requires_${t}`] = list.includes(t) ? 1 : 0;
  }
  if (want('currentHobbs')) {
    if (!isNum(body.currentHobbs) || body.currentHobbs < 0) bad('the current Hobbs time must be a number, 0 or more.');
    cols.current_hobbs = hobbs(body.currentHobbs);
  }
  if (want('last100HourHobbs')) {
    const v = body.last100HourHobbs;
    if (v !== null && (!isNum(v) || v < 0)) bad('the last 100-hour inspection Hobbs time must be a number, 0 or more.');
    cols.last_100hr_hobbs = v === null ? null : hobbs(v);
  }
  for (const key of ['annualDue', 'eltDue', 'transponderDue', 'pitotStaticDue']) {
    if (!want(key)) continue;
    const v = body[key];
    if (v !== null && !parseDate(v)) bad(`${key} must be a date in the form YYYY-MM-DD.`);
    cols[MAINTENANCE_FIELDS[key]] = v;
  }
  return cols;
}

// FR_22: Squawk objects (docs/API.md).
function SQUAWK(db, where, params) {
  return db
    .prepare(`SELECT s.*, a.tail_number, u.name AS reporter FROM squawks s
                JOIN aircraft a ON a.id = s.aircraft_id JOIN users u ON u.id = s.reported_by
              ${where} ORDER BY s.reported_at DESC, s.id DESC`)
    .all(...params)
    .map((s) => ({
      id: s.id, aircraftId: s.aircraft_id, tailNumber: s.tail_number, description: s.description, status: s.status,
      reportedById: s.reported_by, reportedByName: s.reporter, reportedAt: s.reported_at,
    }));
}

const ALL_FIELDS = ['tailNumber', 'makeModel', 'hourlyRate', 'seats', 'usefulLoadLb', 'usableFuelGal',
  'cruiseKtas', 'avionics', 'requiredEndorsements', 'currentHobbs', 'last100HourHobbs', 'annualDue',
  'eltDue', 'transponderDue', 'pitotStaticDue'];

/** last-100-hour Hobbs can never be above the current Hobbs (D-52). */
function checkHobbs(merged) {
  if (merged.last_100hr_hobbs !== null && merged.last_100hr_hobbs !== undefined
      && merged.last_100hr_hobbs > merged.current_hobbs) {
    fail(400, `The last 100-hour inspection Hobbs (${merged.last_100hr_hobbs}) cannot be above the current Hobbs (${merged.current_hobbs}).`);
  }
}

function tailTaken(db, tail, exceptId = 0) {
  return db.prepare('SELECT id, removed_at FROM aircraft WHERE tail_number = ? AND id <> ?').get(tail, exceptId);
}

function updateColumns(db, id, cols) {
  const keys = Object.keys(cols);
  if (!keys.length) return;
  db.prepare(`UPDATE aircraft SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).run(...keys.map((k) => cols[k]), id);
}

function loadAircraft(req) {
  const id = toId(req.params.id);
  const row = id && findAircraft(req.app.locals.db, id);
  if (!row) fail(404, 'That aircraft does not exist or has been removed from the fleet.');
  return row;
}

// Fleet, aircraft details, maintenance data, logbook scans, airworthiness, squawks, calendar.
export function aircraftRoutes() {
  const r = Router();

  // FR_03: fleet list, any role, ordered by tail number, removed aircraft excluded.
  r.get('/aircraft', (req, res) => {
    const { db, clock } = req.app.locals;
    const now = clock.now();
    const rows = db.prepare('SELECT * FROM aircraft WHERE removed_at IS NULL ORDER BY tail_number').all();
    res.json({ aircraft: rows.map((row) => toListItem(row, now)) });
  });

  // FR_25: add an aircraft (Administrator)
  r.post('/aircraft', requireRole('Administrator'), (req, res) => {
    const { db, clock } = req.app.locals;
    const body = req.body ?? {};
    for (const k of ['tailNumber', 'makeModel', 'hourlyRate']) {
      if (!has(body, k)) fail(400, 'Aircraft not saved: tail number, make and model, and hourly rate are required.');
    }
    const cols = aircraftColumns(body, ALL_FIELDS);
    cols.current_hobbs ??= 0;
    checkHobbs(cols);
    const dup = tailTaken(db, cols.tail_number);
    if (dup) fail(409, `Aircraft not saved: tail number ${cols.tail_number} is already in use${dup.removed_at ? ' by a removed aircraft' : ''}.`);
    const stamp = localTimestamp(clock.now());
    cols.created_at = stamp;
    if (Object.values(MAINTENANCE_FIELDS).some((c) => cols[c] != null)) {
      cols.maintenance_updated_by = req.user.id;
      cols.maintenance_updated_at = stamp;
    }
    const keys = Object.keys(cols);
    const info = db
      .prepare(`INSERT INTO aircraft (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`)
      .run(...keys.map((k) => cols[k]));
    const row = findAircraft(db, Number(info.lastInsertRowid));
    res.status(201).json({ aircraft: toDetail(db, row, clock.now()), message: `${row.tail_number} was added to the fleet.` });
  });

  // FR_04, FR_05, FR_22: aircraft details on one page (any role).
  r.get('/aircraft/:id', (req, res) => {
    const { db, clock } = req.app.locals;
    res.json({ aircraft: toDetail(db, loadAircraft(req), clock.now()) });
  });

  // FR_25: edit an aircraft, including hourly rate and required endorsements (Administrator)
  r.put('/aircraft/:id', requireRole('Administrator'), (req, res) => {
    const { db, clock } = req.app.locals;
    const row = loadAircraft(req);
    const cols = aircraftColumns(req.body ?? {}, ALL_FIELDS);
    if (cols.current_hobbs !== undefined && cols.current_hobbs < row.current_hobbs) {
      // DP8: a Hobbs meter never counts down.
      fail(400, `Aircraft not saved: the current Hobbs cannot go below ${row.current_hobbs} (a Hobbs meter never counts down).`);
    }
    checkHobbs({ ...row, ...cols });
    if (cols.tail_number) {
      const dup = tailTaken(db, cols.tail_number, row.id);
      if (dup) fail(409, `Aircraft not saved: tail number ${cols.tail_number} is already in use.`);
    }
    if (Object.values(MAINTENANCE_FIELDS).some((c) => c in cols)) {
      cols.maintenance_updated_by = req.user.id;
      cols.maintenance_updated_at = localTimestamp(clock.now());
    }
    updateColumns(db, row.id, cols);
    syncAutoGrounding(db, clock.now(), findAircraft(db, row.id)); // FR_20, FR_24
    const updated = findAircraft(db, row.id);
    res.json({ aircraft: toDetail(db, updated, clock.now()), message: `${updated.tail_number} was updated.` });
  });

  // FR_25: remove an aircraft (soft delete, D-56)
  r.delete('/aircraft/:id', requireRole('Administrator'), (req, res) => {
    const { db, clock } = req.app.locals;
    const row = loadAircraft(req);
    const now = clock.now();
    const pending = db
      .prepare(`SELECT COUNT(*) AS n FROM bookings WHERE aircraft_id = ? AND status IN ('confirmed', 'standby') AND end_time > ?`)
      .get(row.id, localDateTime(now)).n;
    if (pending > 0) {
      fail(409, `${row.tail_number} was not removed: it has ${pending} future booking(s). The renters must cancel them first.`);
    }
    db.prepare('UPDATE aircraft SET removed_at = ? WHERE id = ?').run(localTimestamp(now), row.id);
    res.json({ message: `${row.tail_number} was removed from the fleet.` });
  });

  // FR_05, FR_20: Mechanics and Administrators record inspection data.
  r.put('/aircraft/:id/maintenance', requireRole(...STAFF), (req, res) => {
    const { db, clock } = req.app.locals;
    const row = loadAircraft(req);
    const cols = aircraftColumns(req.body ?? {}, Object.keys(MAINTENANCE_FIELDS));
    if (!Object.keys(cols).length) {
      fail(400, 'Nothing to update: send annualDue, eltDue, transponderDue, pitotStaticDue or last100HourHobbs.');
    }
    checkHobbs({ ...row, ...cols });
    cols.maintenance_updated_by = req.user.id;
    cols.maintenance_updated_at = localTimestamp(clock.now());
    updateColumns(db, row.id, cols);
    syncAutoGrounding(db, clock.now(), findAircraft(db, row.id)); // FR_20, FR_24
    const updated = findAircraft(db, row.id);
    res.json({ aircraft: toDetail(db, updated, clock.now()), message: `Maintenance data for ${updated.tail_number} was saved.` });
  });

  // FR_19: only a Mechanic grounds an aircraft (D-04). FR_24: renters with future bookings
  // are notified; their bookings are kept (D-55).
  r.post('/aircraft/:id/ground', requireRole('Mechanic'), (req, res) => {
    const { db, clock } = req.app.locals;
    const row = loadAircraft(req);
    const reason = req.body?.reason;
    if (typeof reason !== 'string' || !reason.trim()) fail(400, 'Aircraft not grounded: enter the reason (for example the squawk).');
    const now = clock.now();
    const stamp = localTimestamp(now);
    const notified = db.transaction(() => {
      const wasGrounded = row.grounded === 1;
      db.prepare('UPDATE aircraft SET grounded = 1, grounded_reason = ?, grounded_at = ?, grounded_by = ? WHERE id = ?')
        .run(reason.trim(), stamp, req.user.id, row.id);
      if (wasGrounded) return 0; // same grounding episode: renters were already told
      db.prepare("INSERT INTO grounding_events (aircraft_id, cause, started_at, notified_at) VALUES (?, 'manual', ?, ?)")
        .run(row.id, stamp, stamp);
      return notifyGrounded(db, now, findAircraft(db, row.id), `${reason.trim()} (grounded by mechanic ${req.user.name}).`);
    }).immediate();
    const aircraft = toDetail(db, findAircraft(db, row.id), now);
    res.json({
      aircraft, notified,
      message: `${row.tail_number} is grounded. ${notified} renter(s) with future bookings were notified.`,
    });
  });

  // FR_19: only a Mechanic returns an aircraft to service. This clears the manual grounding
  // only; an overdue inspection keeps it grounded (FR_20, D-50).
  r.post('/aircraft/:id/return-to-service', requireRole('Mechanic'), (req, res) => {
    const { db, clock } = req.app.locals;
    const row = loadAircraft(req);
    const now = clock.now();
    const stamp = localTimestamp(now);
    db.transaction(() => {
      db.prepare('UPDATE aircraft SET grounded = 0, grounded_reason = NULL, grounded_at = NULL, grounded_by = NULL WHERE id = ?').run(row.id);
      db.prepare("UPDATE grounding_events SET ended_at = ? WHERE aircraft_id = ? AND cause = 'manual' AND ended_at IS NULL").run(stamp, row.id);
    }).immediate();
    const aircraft = toDetail(db, findAircraft(db, row.id), now);
    res.json({
      aircraft,
      message: aircraft.status === 'Airworthy'
        ? `${row.tail_number} was returned to service and is airworthy.`
        : `The manual grounding of ${row.tail_number} was cleared, but it is still grounded: ${aircraft.statusReason}`,
    });
  });

  // FR_06: full scanned logbook pages are for Mechanics and Administrators only.
  r.get('/aircraft/:id/logbook', requireRole(...STAFF), (req, res) => {
    const { db } = req.app.locals;
    const row = loadAircraft(req);
    const pages = db
      .prepare('SELECT * FROM logbook_pages WHERE aircraft_id = ? ORDER BY uploaded_at DESC, id DESC')
      .all(row.id)
      .map((p) => ({
        id: p.id, originalName: p.original_name, mimeType: p.mime_type, sizeBytes: p.size_bytes,
        uploadedAt: p.uploaded_at, url: `/api/logbook/${p.id}/file`,
      }));
    res.json({ pages });
  });

  // FR_06: upload a logbook scan (same file rules as FR_13).
  r.post('/aircraft/:id/logbook', requireRole(...STAFF), (req, res, next) => {
    loadAircraft(req);
    next();
  }, singleFile, (req, res) => {
    const { db, clock, uploadDir } = req.app.locals;
    const row = loadAircraft(req);
    checkFile(req.file);
    const stored = storeFile(uploadDir, `logbook-${row.id}`, req.file);
    const info = db
      .prepare(`INSERT INTO logbook_pages (aircraft_id, original_name, stored_name, mime_type, size_bytes, uploaded_by, uploaded_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(row.id, req.file.originalname, stored, req.file.mimetype, req.file.size, req.user.id, localTimestamp(clock.now()));
    const p = db.prepare('SELECT * FROM logbook_pages WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({
      page: { id: p.id, originalName: p.original_name, mimeType: p.mime_type, sizeBytes: p.size_bytes, uploadedAt: p.uploaded_at, url: `/api/logbook/${p.id}/file` },
      message: `Logbook page "${p.original_name}" was uploaded for ${row.tail_number}.`,
    });
  });

  // FR_06
  r.get('/logbook/:pageId/file', requireRole(...STAFF), (req, res) => {
    const { db, uploadDir } = req.app.locals;
    const id = toId(req.params.pageId);
    const p = id && db.prepare('SELECT * FROM logbook_pages WHERE id = ?').get(id);
    if (!p) fail(404, 'That logbook page does not exist.');
    res.type(p.mime_type);
    res.setHeader('Content-Disposition', `inline; filename="${p.original_name.replace(/"/g, '')}"`);
    res.sendFile(join(resolve(uploadDir), p.stored_name));
  });

  // FR_07: one aircraft's day or week calendar (any role).
  r.get('/aircraft/:id/calendar', (req, res) => {
    const { db } = req.app.locals;
    const row = loadAircraft(req);
    const { view, date } = req.query;
    const { from, to } = calendarRange(view, date);
    res.json({ aircraftId: row.id, view, from, to, ...aircraftCalendar(db, row.id, from, to) });
  });

  // FR_07: the whole fleet's schedule for the booking grid (Figure 1).
  r.get('/schedule', (req, res) => {
    const { db, clock } = req.app.locals;
    const { view, date } = req.query;
    const { from, to } = calendarRange(view, date);
    const now = clock.now();
    const rows = db.prepare('SELECT * FROM aircraft WHERE removed_at IS NULL ORDER BY tail_number').all();
    res.json({
      view, from, to,
      aircraft: rows.map((row) => {
        const { id, tailNumber, makeModel, status, statusReason } = toListItem(row, now);
        return { id, tailNumber, makeModel, status, statusReason, ...aircraftCalendar(db, row.id, from, to) };
      }),
    });
  });

  // FR_07, FR_09, QR_02: Mechanics and Administrators block time for maintenance. A block may
  // never overlap a confirmed booking (D-36); the check and insert are one transaction.
  r.post('/aircraft/:id/maintenance-blocks', requireRole(...STAFF), (req, res) => {
    const { db, clock } = req.app.locals;
    const row = loadAircraft(req);
    const now = clock.now();
    const { start, end } = parseSlot(req.body, now, 'Maintenance block');
    const reason = typeof req.body.reason === 'string' && req.body.reason.trim() ? req.body.reason.trim() : null;
    const id = db.transaction(() => {
      const clash = db
        .prepare(`SELECT b.start_time, b.end_time, u.name FROM bookings b JOIN users u ON u.id = b.pilot_id
                   WHERE b.aircraft_id = ? AND b.status IN ('confirmed', 'closed') AND b.start_time < ? AND b.end_time > ?
                   ORDER BY b.start_time`)
        .all(row.id, end, start);
      if (clash.length) {
        throwBlocked(409, row.tail_number, clash.map((b) => ({
          code: 'OVERLAP', item: null, regulation: null,
          message: `${row.tail_number} is booked by ${b.name} from ${b.start_time.replace('T', ' ')} to ${b.end_time.replace('T', ' ')}.`,
        })), { standbyOffered: false, what: 'Maintenance block',
          nextStep: 'Choose a time that does not overlap a confirmed booking, or ask the renter to cancel.' });
      }
      return Number(db
        .prepare('INSERT INTO maintenance_blocks (aircraft_id, start_time, end_time, reason, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(row.id, start, end, reason, req.user.id, localTimestamp(now)).lastInsertRowid);
    }).immediate();
    const block = toBlock(db.prepare('SELECT * FROM maintenance_blocks WHERE id = ?').get(id));
    res.status(201).json({ block, message: `Maintenance block saved for ${row.tail_number} from ${start.replace('T', ' ')} to ${end.replace('T', ' ')}.` });
  });

  // FR_22: any logged-in user reports a squawk (D-54). FR_23: every Mechanic is emailed.
  r.post('/aircraft/:id/squawks', (req, res) => {
    const { db, clock } = req.app.locals;
    const row = loadAircraft(req);
    const description = req.body?.description;
    if (typeof description !== 'string' || !description.trim()) fail(400, 'Squawk not saved: describe the problem.');
    const now = clock.now();
    const id = db.transaction(() => {
      const sid = Number(db
        .prepare('INSERT INTO squawks (aircraft_id, reported_by, description, status, reported_at) VALUES (?, ?, ?, ?, ?)')
        .run(row.id, req.user.id, description.trim(), 'Open', localTimestamp(now)).lastInsertRowid);
      notifyMechanics(db, now, row, db.prepare('SELECT * FROM squawks WHERE id = ?').get(sid), req.user.name);
      return sid;
    }).immediate();
    const squawk = SQUAWK(db, 'WHERE s.id = ?', [id])[0];
    res.status(201).json({ squawk, message: `Squawk reported on ${row.tail_number}. The mechanics have been emailed.` });
  });

  // FR_22: open squawks across the fleet (Mechanic, Administrator; Table 1 "Squawks").
  r.get('/squawks', requireRole(...STAFF), (req, res) => {
    res.json({ squawks: SQUAWK(req.app.locals.db, "WHERE s.status = 'Open' AND a.removed_at IS NULL", []) });
  });
  return r;
}
