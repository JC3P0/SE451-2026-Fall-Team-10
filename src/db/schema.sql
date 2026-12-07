-- Aero database schema (SQLite, better-sqlite3).
-- Written in Phase 1 because the test fixtures insert rows directly.
--
-- Conventions (see DECISIONS.md D-03):
--   * Date-times are LOCAL time strings 'YYYY-MM-DDTHH:MM' (booking/hold/block times)
--     or 'YYYY-MM-DDTHH:MM:SS' (audit timestamps). They sort and compare correctly as text.
--   * Dates are 'YYYY-MM-DD'. A due/expiration date is valid through the end of that day.
--   * Money is stored in integer cents.
--   * Every statement is idempotent (IF NOT EXISTS) so the schema runs on every start.

PRAGMA foreign_keys = ON;

-- FR_01, FR_02: one role per account, from exactly four roles.
CREATE TABLE IF NOT EXISTS users (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  name                    TEXT    NOT NULL,
  email                   TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  password_hash           TEXT    NOT NULL,                  -- bcryptjs hash
  role                    TEXT    NOT NULL
                          CHECK (role IN ('Renter Pilot', 'CFI', 'Mechanic', 'Administrator')),
  cfi_certificate_number  TEXT,                              -- CFIs only (informational)
  created_at              TEXT    NOT NULL
);

-- FR_03, FR_04, FR_05, FR_19, FR_20, FR_25
CREATE TABLE IF NOT EXISTS aircraft (
  id                         INTEGER PRIMARY KEY AUTOINCREMENT,
  tail_number                TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  make_model                 TEXT    NOT NULL,
  hourly_rate_cents          INTEGER NOT NULL CHECK (hourly_rate_cents >= 0),
  seats                      INTEGER,
  useful_load_lb             REAL,
  usable_fuel_gal            REAL,
  cruise_ktas                INTEGER,
  avionics                   TEXT,
  requires_complex           INTEGER NOT NULL DEFAULT 0 CHECK (requires_complex IN (0, 1)),
  requires_high_performance  INTEGER NOT NULL DEFAULT 0 CHECK (requires_high_performance IN (0, 1)),
  requires_tailwheel         INTEGER NOT NULL DEFAULT 0 CHECK (requires_tailwheel IN (0, 1)),
  current_hobbs              REAL    NOT NULL DEFAULT 0 CHECK (current_hobbs >= 0),
  last_100hr_hobbs           REAL,                           -- Hobbs at last 100-hour inspection
  annual_due                 TEXT,                           -- YYYY-MM-DD
  elt_due                    TEXT,
  transponder_due            TEXT,
  pitot_static_due           TEXT,
  maintenance_updated_by     INTEGER REFERENCES users(id),
  maintenance_updated_at     TEXT,
  -- FR_19: manual grounding by a Mechanic. Automatic grounding (FR_20) is computed from
  -- annual_due / last_100hr_hobbs / current_hobbs whenever the aircraft is read.
  grounded                   INTEGER NOT NULL DEFAULT 0 CHECK (grounded IN (0, 1)),
  grounded_reason            TEXT,
  grounded_at                TEXT,
  grounded_by                INTEGER REFERENCES users(id),
  removed_at                 TEXT,                           -- FR_25 remove = soft delete
  created_at                 TEXT    NOT NULL
);

-- FR_06: scanned logbook pages (staff only).
CREATE TABLE IF NOT EXISTS logbook_pages (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  aircraft_id    INTEGER NOT NULL REFERENCES aircraft(id),
  original_name  TEXT    NOT NULL,
  stored_name    TEXT    NOT NULL,                           -- file name inside uploadDir
  mime_type      TEXT    NOT NULL,
  size_bytes     INTEGER NOT NULL,
  uploaded_by    INTEGER REFERENCES users(id),
  uploaded_at    TEXT    NOT NULL
);

-- FR_13: uploaded pilot documents.
CREATE TABLE IF NOT EXISTS documents (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id           INTEGER NOT NULL REFERENCES users(id),
  doc_type          TEXT    NOT NULL
                    CHECK (doc_type IN ('certificate', 'medical', 'flight_review', 'landings_90_day', 'endorsement')),
  endorsement_type  TEXT    CHECK (endorsement_type IN ('complex', 'high_performance', 'tailwheel')),
  original_name     TEXT    NOT NULL,
  stored_name       TEXT    NOT NULL,
  mime_type         TEXT    NOT NULL,
  size_bytes        INTEGER NOT NULL,
  date_signed       TEXT,
  expires_on        TEXT,
  uploaded_at       TEXT    NOT NULL
);

-- FR_15: one expiration date per currency item per pilot.
CREATE TABLE IF NOT EXISTS currency_items (
  user_id      INTEGER NOT NULL REFERENCES users(id),
  item         TEXT    NOT NULL CHECK (item IN ('medical', 'flight_review', 'landings_90_day')),
  expires_on   TEXT    NOT NULL,                             -- YYYY-MM-DD, valid through that day
  document_id  INTEGER REFERENCES documents(id),
  updated_at   TEXT    NOT NULL,
  PRIMARY KEY (user_id, item)
);

-- FR_14: endorsements count only when status = 'Approved' with a CFI certificate number.
CREATE TABLE IF NOT EXISTS endorsements (
  id                      INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id                 INTEGER NOT NULL REFERENCES users(id),
  type                    TEXT    NOT NULL CHECK (type IN ('complex', 'high_performance', 'tailwheel')),
  status                  TEXT    NOT NULL DEFAULT 'Pending'
                          CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  document_id             INTEGER REFERENCES documents(id),
  reviewed_by             INTEGER REFERENCES users(id),      -- the approving/rejecting CFI
  cfi_certificate_number  TEXT,
  review_note             TEXT,
  reviewed_at             TEXT,
  created_at              TEXT    NOT NULL,
  CHECK (status <> 'Approved' OR (cfi_certificate_number IS NOT NULL AND trim(cfi_certificate_number) <> ''))
);

-- FR_07 - FR_12, FR_21, FR_26
CREATE TABLE IF NOT EXISTS bookings (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  aircraft_id    INTEGER NOT NULL REFERENCES aircraft(id),
  pilot_id       INTEGER NOT NULL REFERENCES users(id),
  cfi_id         INTEGER REFERENCES users(id),
  start_time     TEXT    NOT NULL,                           -- 'YYYY-MM-DDTHH:MM', inclusive
  end_time       TEXT    NOT NULL,                           -- exclusive: [start, end)
  status         TEXT    NOT NULL
                 CHECK (status IN ('confirmed', 'standby', 'cancelled', 'closed')),
  requested_at   TEXT    NOT NULL,                           -- standby order (FR_09)
  confirmed_at   TEXT,
  cancelled_at   TEXT,
  start_hobbs    REAL,
  end_hobbs      REAL,
  charge_cents   INTEGER,
  hourly_rate_cents INTEGER,                                 -- FR_26: rate used when closed (Phase 2, D-74)
  closed_at      TEXT,
  CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS idx_bookings_aircraft_time ON bookings (aircraft_id, status, start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_bookings_pilot ON bookings (pilot_id);
CREATE INDEX IF NOT EXISTS idx_bookings_cfi ON bookings (cfi_id);

-- FR_10: 5-minute holds. A hold is expired when now > expires_at.
CREATE TABLE IF NOT EXISTS holds (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  aircraft_id  INTEGER NOT NULL REFERENCES aircraft(id),
  user_id      INTEGER NOT NULL REFERENCES users(id),
  start_time   TEXT    NOT NULL,
  end_time     TEXT    NOT NULL,
  created_at   TEXT    NOT NULL,
  expires_at   TEXT    NOT NULL,                             -- 'YYYY-MM-DDTHH:MM:SS'
  released_at  TEXT,
  CHECK (end_time > start_time)
);

-- FR_07, FR_09: maintenance blocks (created by Mechanics and Administrators).
CREATE TABLE IF NOT EXISTS maintenance_blocks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  aircraft_id  INTEGER NOT NULL REFERENCES aircraft(id),
  start_time   TEXT    NOT NULL,
  end_time     TEXT    NOT NULL,
  reason       TEXT,
  created_by   INTEGER REFERENCES users(id),
  created_at   TEXT    NOT NULL,
  CHECK (end_time > start_time)
);

-- FR_22
CREATE TABLE IF NOT EXISTS squawks (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  aircraft_id  INTEGER NOT NULL REFERENCES aircraft(id),
  reported_by  INTEGER NOT NULL REFERENCES users(id),
  booking_id   INTEGER REFERENCES bookings(id),
  description  TEXT    NOT NULL,
  status       TEXT    NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Closed')),
  reported_at  TEXT    NOT NULL
);

-- Stand-in for the email service (spec 2.6): every email/notification is a row here.
CREATE TABLE IF NOT EXISTS outbox (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  to_user_id   INTEGER REFERENCES users(id),
  to_email     TEXT    NOT NULL,
  subject      TEXT    NOT NULL,
  body         TEXT    NOT NULL,
  requirement  TEXT,                                         -- e.g. 'FR_18'
  created_at   TEXT    NOT NULL
);

-- FR_18: prevents sending the same currency reminder twice.
CREATE TABLE IF NOT EXISTS currency_reminders (
  user_id     INTEGER NOT NULL REFERENCES users(id),
  item        TEXT    NOT NULL,
  expires_on  TEXT    NOT NULL,
  sent_at     TEXT    NOT NULL,
  PRIMARY KEY (user_id, item, expires_on)
);

-- FR_20, FR_24: one row per grounding episode so renters are notified exactly once.
CREATE TABLE IF NOT EXISTS grounding_events (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  aircraft_id  INTEGER NOT NULL REFERENCES aircraft(id),
  cause        TEXT    NOT NULL CHECK (cause IN ('manual', 'annual', 'hundred_hour')),
  started_at   TEXT    NOT NULL,
  notified_at  TEXT,
  ended_at     TEXT
);

-- Demo tools (DEMO_PLAN.md): e.g. key 'demo_offset_ms'.
CREATE TABLE IF NOT EXISTS settings (
  key    TEXT PRIMARY KEY,
  value  TEXT
);

-- QR_02 (defence in depth, Phase 2, D-85): the database itself refuses to store two overlapping
-- confirmed/closed bookings, or a booking and a maintenance block that overlap, on the same
-- aircraft. The application already prevents this inside BEGIN IMMEDIATE transactions; these
-- triggers make it impossible even for code paths that forget to check.
CREATE TRIGGER IF NOT EXISTS qr02_booking_insert BEFORE INSERT ON bookings
WHEN NEW.status IN ('confirmed', 'closed') AND (
  EXISTS (SELECT 1 FROM bookings b WHERE b.aircraft_id = NEW.aircraft_id AND b.status IN ('confirmed', 'closed')
            AND b.start_time < NEW.end_time AND b.end_time > NEW.start_time)
  OR EXISTS (SELECT 1 FROM maintenance_blocks m WHERE m.aircraft_id = NEW.aircraft_id
            AND m.start_time < NEW.end_time AND m.end_time > NEW.start_time))
BEGIN
  SELECT RAISE(ABORT, 'QR_02: overlapping booking or maintenance block');
END;

CREATE TRIGGER IF NOT EXISTS qr02_booking_update BEFORE UPDATE OF status, start_time, end_time, aircraft_id ON bookings
WHEN NEW.status IN ('confirmed', 'closed') AND (
  EXISTS (SELECT 1 FROM bookings b WHERE b.aircraft_id = NEW.aircraft_id AND b.id <> NEW.id
            AND b.status IN ('confirmed', 'closed') AND b.start_time < NEW.end_time AND b.end_time > NEW.start_time)
  OR (OLD.status NOT IN ('confirmed', 'closed') AND EXISTS (SELECT 1 FROM maintenance_blocks m
            WHERE m.aircraft_id = NEW.aircraft_id AND m.start_time < NEW.end_time AND m.end_time > NEW.start_time)))
BEGIN
  SELECT RAISE(ABORT, 'QR_02: overlapping booking or maintenance block');
END;

CREATE TRIGGER IF NOT EXISTS qr02_block_insert BEFORE INSERT ON maintenance_blocks
WHEN EXISTS (SELECT 1 FROM bookings b WHERE b.aircraft_id = NEW.aircraft_id AND b.status IN ('confirmed', 'closed')
               AND b.start_time < NEW.end_time AND b.end_time > NEW.start_time)
BEGIN
  SELECT RAISE(ABORT, 'QR_02: overlapping booking or maintenance block');
END;
