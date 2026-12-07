// Demo seed data (KIT DEMO_PLAN.md §2). Not a spec requirement: it exists so the team can demo
// every requirement. All dates are computed relative to the clock's "today", so the calendar
// always has data this week.
//
//   npm run seed   -> wipes data/aero.db and data/uploads, then loads the seed data
//   npm start      -> seeds automatically when data/aero.db does not exist (src/server.js)
import bcrypt from 'bcryptjs';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { deflateSync } from 'node:zlib';
import { openDatabase } from './index.js';
import { addDays, localTimestamp, ymd } from '../util/time.js';

export const DEMO_PASSWORD = 'password123'; // local demo only (DEMO_PLAN.md §2)

export const DEMO_ACCOUNTS = Object.freeze([
  { name: 'Alex Admin', email: 'admin@aero.test', role: 'Administrator' },
  { name: 'Max Mechanic', email: 'mechanic@aero.test', role: 'Mechanic' },
  { name: 'Casey Instructor', email: 'cfi@aero.test', role: 'CFI' },
  { name: 'Pat Pilot', email: 'pat@aero.test', role: 'Renter Pilot' },
  { name: 'Jordan Pilot', email: 'jordan@aero.test', role: 'Renter Pilot' },
  { name: 'Sam Expired', email: 'sam@aero.test', role: 'Renter Pilot' },
  { name: 'Riley Student', email: 'riley@aero.test', role: 'Renter Pilot' },
  { name: 'Taylor Soon', email: 'taylor@aero.test', role: 'Renter Pilot' },
]);

// ---------------------------------------------------------------- sample files

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** A small, valid PNG that looks like a lined logbook page (FR_06 sample scan). */
export function logbookPng(width = 240, height = 320) {
  const rows = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) {
      const ruled = y > 30 && y % 16 === 0;
      const margin = x === 28;
      const header = y < 24;
      const [r, g, b] = header ? [40, 70, 120] : margin ? [200, 80, 80] : ruled ? [170, 190, 220] : [250, 248, 238];
      row.set([r, g, b], 1 + x * 3);
    }
    rows.push(row);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(Buffer.concat(rows))),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** A one-page PDF with a line of text (Riley's pending endorsement upload). */
export function samplePdf(text) {
  const stream = `BT /F1 14 Tf 72 720 Td (${text.replace(/[()\\]/g, '')}) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

// ---------------------------------------------------------------- wipe + seed

const TABLES_IN_DELETE_ORDER = [
  'outbox', 'currency_reminders', 'grounding_events', 'squawks', 'holds', 'maintenance_blocks', 'bookings',
  'endorsements', 'currency_items', 'documents', 'logbook_pages', 'aircraft', 'users', 'settings',
];

/** Empty every table and the upload folder (Demo tools "Reset demo data"). */
export function wipeData(db, uploadDir) {
  db.transaction(() => {
    for (const t of TABLES_IN_DELETE_ORDER) db.prepare(`DELETE FROM ${t}`).run();
    db.prepare("DELETE FROM sqlite_sequence WHERE name IN (SELECT name FROM sqlite_master WHERE type = 'table')").run();
  })();
  if (uploadDir && existsSync(uploadDir)) {
    for (const f of readdirSync(uploadDir)) rmSync(join(uploadDir, f), { recursive: true, force: true });
  }
}

/**
 * Load the DEMO_PLAN.md §2 seed data into an EMPTY database, relative to `now`.
 * @returns {{ users: number, aircraft: number, bookings: number }}
 */
export function seedDemoData(db, { now, uploadDir }) {
  mkdirSync(uploadDir, { recursive: true });
  const today = ymd(now);
  const d = (n) => addDays(today, n); // 'YYYY-MM-DD', n days from today
  const at = (n, hhmm) => `${d(n)}T${hhmm}`; // booking time, n days from today
  const stamp = localTimestamp(now);
  const hash = bcrypt.hashSync(DEMO_PASSWORD, 10);

  return db.transaction(() => {
    // ---- users
    const uid = {};
    const insUser = db.prepare(`INSERT INTO users (name, email, password_hash, role, cfi_certificate_number, created_at)
                                VALUES (?, ?, ?, ?, ?, ?)`);
    for (const u of DEMO_ACCOUNTS) {
      const key = u.email.split('@')[0];
      uid[key] = Number(insUser.run(u.name, u.email, hash, u.role, key === 'cfi' ? '3456789CFI' : null, stamp).lastInsertRowid);
    }

    // ---- currency items (FR_15)
    const insCur = db.prepare('INSERT INTO currency_items (user_id, item, expires_on, updated_at) VALUES (?, ?, ?, ?)');
    const currency = {
      cfi: [d(400), d(500), d(80)],
      pat: [d(300), d(400), d(60)],
      jordan: [d(250), d(380), d(45)],
      sam: [d(-10), d(200), d(50)], // medical EXPIRED 10 days ago
      riley: [d(330), d(600), d(70)],
      taylor: [d(280), d(31), d(75)], // flight review expires in 31 days (+1 day jump -> FR_18 reminder)
    };
    for (const [who, [medical, review, landings]] of Object.entries(currency)) {
      insCur.run(uid[who], 'medical', medical, stamp);
      insCur.run(uid[who], 'flight_review', review, stamp);
      insCur.run(uid[who], 'landings_90_day', landings, stamp);
    }

    // ---- endorsements (FR_14): Pat approved high-performance; Riley tailwheel PENDING with a PDF
    db.prepare(`INSERT INTO endorsements (user_id, type, status, reviewed_by, cfi_certificate_number, reviewed_at, created_at)
                VALUES (?, 'high_performance', 'Approved', ?, '3456789CFI', ?, ?)`).run(uid.pat, uid.cfi, stamp, stamp);
    const pdf = samplePdf('Tailwheel endorsement - 14 CFR 61.31(i) - Riley Student (sample)');
    const pdfName = 'doc-riley-tailwheel-sample.pdf';
    writeFileSync(join(uploadDir, pdfName), pdf);
    const docId = Number(db.prepare(`INSERT INTO documents (user_id, doc_type, endorsement_type, original_name, stored_name, mime_type,
        size_bytes, date_signed, uploaded_at) VALUES (?, 'endorsement', 'tailwheel', 'tailwheel-endorsement.pdf', ?, 'application/pdf', ?, ?, ?)`)
      .run(uid.riley, pdfName, pdf.length, d(-1), stamp).lastInsertRowid);
    db.prepare(`INSERT INTO endorsements (user_id, type, status, document_id, created_at) VALUES (?, 'tailwheel', 'Pending', ?, ?)`)
      .run(uid.riley, docId, stamp);

    // ---- aircraft (FR_03 - FR_05, FR_25)
    const insPlane = db.prepare(`INSERT INTO aircraft (tail_number, make_model, hourly_rate_cents, seats, useful_load_lb,
        usable_fuel_gal, cruise_ktas, avionics, requires_complex, requires_high_performance, requires_tailwheel,
        current_hobbs, last_100hr_hobbs, annual_due, elt_due, transponder_due, pitot_static_due,
        maintenance_updated_by, maintenance_updated_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const planes = [
      // tail, model, rate, seats, load, fuel, ktas, avionics, [complex, hp, tw], hobbs, last100, annual
      ['N12345', 'Cessna 172S', 150, 4, 878, 53, 124, 'Garmin G1000, IFR', [0, 0, 0], 4821.3, 4790.0, d(240)],
      ['N67890', 'Piper PA-28-181 Archer', 165, 4, 920, 48, 128, 'Garmin GNS 430W, KAP 140 autopilot, IFR', [0, 0, 0], 3355.8, 3301.2, d(190)],
      ['N24680', 'Cessna 182T Skylane', 210, 4, 1110, 87, 145, 'Garmin G1000 NXi, GFC 700 autopilot, IFR', [0, 1, 0], 2210.4, 2180.0, d(300)],
      ['N13579', 'American Champion 7ECA Citabria', 140, 2, 550, 35, 100, 'Garmin GTR 200 radio, VFR', [0, 0, 1], 1890.0, 1850.5, d(150)],
      ['N55555', 'Cessna 152', 120, 2, 510, 24, 107, 'King KX 155, VFR', [0, 0, 0], 7012.6, 6950.0, d(120)],
      ['N11223', 'Piper PA-28-161 Warrior', 155, 4, 870, 48, 115, 'Garmin GNS 430, IFR', [0, 0, 0], 2099.0, 2000.0, d(210)], // 99.0 h since 100-hour
      ['N77001', 'Cessna 172N', 140, 4, 850, 40, 120, 'Garmin GTN 650, VFR', [0, 0, 0], 5520.2, 5470.0, d(2)], // annual due in 2 days
    ];
    const pid = {};
    for (const [tail, model, rate, seats, load, fuel, ktas, avionics, [cx, hp, tw], hobbs, last100, annual] of planes) {
      pid[tail] = Number(insPlane.run(tail, model, rate * 100, seats, load, fuel, ktas, avionics, cx, hp, tw, hobbs, last100,
        annual, d(200), d(400), d(410), uid.mechanic, stamp, stamp).lastInsertRowid);
      // FR_06: a sample logbook scan for each aircraft
      const png = logbookPng();
      const name = `logbook-${tail}-sample.png`;
      writeFileSync(join(uploadDir, name), png);
      db.prepare(`INSERT INTO logbook_pages (aircraft_id, original_name, stored_name, mime_type, size_bytes, uploaded_by, uploaded_at)
                  VALUES (?, ?, ?, 'image/png', ?, ?, ?)`).run(pid[tail], `${tail}-airframe-log-p1.png`, name, png.length, uid.mechanic, stamp);
    }

    // N55555: grounded by the mechanic, open squawk "Left mag rough" (FR_19, FR_22)
    db.prepare(`UPDATE aircraft SET grounded = 1, grounded_reason = 'Left mag rough (open squawk)', grounded_at = ?, grounded_by = ?
                WHERE id = ?`).run(stamp, uid.mechanic, pid.N55555);
    db.prepare("INSERT INTO grounding_events (aircraft_id, cause, started_at, notified_at) VALUES (?, 'manual', ?, ?)")
      .run(pid.N55555, stamp, stamp);
    db.prepare("INSERT INTO squawks (aircraft_id, reported_by, description, status, reported_at) VALUES (?, ?, 'Left mag rough', 'Open', ?)")
      .run(pid.N55555, uid.jordan, localTimestamp(new Date(now.getTime() - 26 * 3600 * 1000)));

    // ---- bookings (FR_07 - FR_12, FR_21, FR_24)
    const insBooking = db.prepare(`INSERT INTO bookings (aircraft_id, pilot_id, cfi_id, start_time, end_time, status, requested_at, confirmed_at)
                                   VALUES (?, ?, ?, ?, ?, 'confirmed', ?, ?)`);
    const bookings = [
      ['N12345', 'pat', null, at(1, '10:00'), at(1, '12:00')],
      ['N67890', 'jordan', null, at(1, '14:00'), at(1, '16:00')],
      ['N67890', 'pat', 'cfi', at(2, '09:00'), at(2, '11:00')],
      ['N12345', 'jordan', null, at(3, '13:00'), at(3, '15:00')],
      ['N67890', 'pat', null, at(4, '16:00'), at(4, '18:00')],
      ['N77001', 'pat', null, at(5, '10:00'), at(5, '12:00')], // FR_24: notified when N77001's annual passes
      ['N12345', 'jordan', null, at(-1, '10:00'), at(-1, '12:00')], // past and still open: close it with ending Hobbs (FR_21, FR_26)
    ];
    for (const [tail, pilot, cfi, start, end] of bookings) {
      insBooking.run(pid[tail], uid[pilot], cfi ? uid[cfi] : null, start, end, stamp, stamp);
    }

    // ---- maintenance block on N24680 tomorrow 08:00-12:00 (FR_07, FR_09)
    db.prepare(`INSERT INTO maintenance_blocks (aircraft_id, start_time, end_time, reason, created_by, created_at)
                VALUES (?, ?, ?, 'Oil change and tire replacement', ?, ?)`).run(pid.N24680, at(1, '08:00'), at(1, '12:00'), uid.mechanic, stamp);

    db.prepare("INSERT INTO settings (key, value) VALUES ('demo_offset_ms', '0')").run();
    return { users: DEMO_ACCOUNTS.length, aircraft: planes.length, bookings: bookings.length };
  })();
}

// ---------------------------------------------------------------- npm run seed

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const DEFAULT_DB_PATH = join(ROOT, 'data', 'aero.db');
export const DEFAULT_UPLOAD_DIR = join(ROOT, 'data', 'uploads');

/** Delete data/aero.db (and its WAL files) and data/uploads, then seed a new database. */
export function reseedFiles({ dbPath = DEFAULT_DB_PATH, uploadDir = DEFAULT_UPLOAD_DIR, now = new Date() } = {}) {
  for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) rmSync(f, { force: true });
  rmSync(uploadDir, { recursive: true, force: true });
  const db = openDatabase(dbPath);
  try {
    return seedDemoData(db, { now, uploadDir });
  } finally {
    db.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  // The seed is relative to the real "today" (the demo offset starts again at 0).
  const { systemClock } = await import('../clock.js');
  const counts = reseedFiles({ now: systemClock.now() });
  console.log(`Seeded ${DEFAULT_DB_PATH}: ${counts.users} users, ${counts.aircraft} aircraft, ${counts.bookings} bookings.`);
  console.log(`Demo logins (password "${DEMO_PASSWORD}"): ${DEMO_ACCOUNTS.map((a) => a.email).join(', ')}`);
}
