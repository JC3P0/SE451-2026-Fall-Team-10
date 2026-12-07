# Aero architecture

This document describes how Aero is built: the main modules, the API route groups and the
database tables, and how they map to the feature groups of the *Aero Requirements Specification
v1.0* (Table 2). The API contract itself is in [`API.md`](API.md); every interpretation of the
spec is in [`../DECISIONS.md`](../DECISIONS.md).

## Overview

Aero is one Node.js process: an Express app that serves a JSON API under `/api` and plain
HTML/CSS/JavaScript pages from `public/` (no front-end framework, no build step). Data is in one
SQLite file (`data/aero.db`, through `better-sqlite3`); uploaded files are in `data/uploads/`.
There are no external services: email is written to an `outbox` table (spec AS8 stand-in) and
payment is not built (no FR requires it).

```mermaid
flowchart LR
  subgraph Browser["Browser (phone, tablet, desktop)"]
    Pages["public/*.html + public/js/*.js<br/>menus by role (Table 1)"]
  end

  subgraph Server["Node.js / Express (src/app.js)"]
    Auth["requireLogin + requireRole<br/>(routes/auth.js, util/http.js)"]
    subgraph Routes["API routes (src/routes)"]
      RA["auth.js, users.js<br/>Accounts"]
      RF["aircraft.js<br/>Fleet, Airworthiness,<br/>Maintenance, Squawks, Schedule"]
      RB["bookings.js<br/>Holds, Eligibility, Bookings"]
      RC["credentials.js<br/>Uploads, Endorsement reviews"]
      RD["demo.js<br/>Demo tools (not in production)"]
    end
    subgraph Services["Rules (src/services)"]
      SAir["aircraft.js<br/>airworthiness, maintenance summary"]
      SElig["eligibility.js<br/>FR_16/FR_17 checks"]
      SBook["bookings.js<br/>slots, standby, close + charge"]
      SSched["schedule.js<br/>day/week calendar"]
      SNot["notify.js<br/>outbox emails"]
    end
    Jobs["jobs/daily.js<br/>runDailyJobs()"]
    Clock["clock.js<br/>clock.now()"]
  end

  DB[("SQLite data/aero.db<br/>schema.sql + QR_02 triggers")]
  Files[("data/uploads/<br/>documents, logbook scans")]

  Pages -- "fetch /api/... (session cookie)" --> Auth --> Routes
  RA --> DB
  RF --> SAir & SSched & SNot
  RB --> SBook & SElig
  SBook --> SElig & SAir & SNot
  RC --> SElig
  RC & RF --> Files
  RD --> Jobs
  RA -- "on login" --> Jobs
  Jobs --> SNot & SAir
  Services --> DB
  Services -.-> Clock
```

## Main modules

| Module | Responsibility |
|---|---|
| `src/server.js` | `npm start`: opens `data/aero.db`, seeds it on first start, runs the daily jobs, listens on port 3000. Uses the real clock plus the demo offset. |
| `src/app.js` | `createApp({ dbPath, clock, uploadDir })`: builds the Express app (sessions, JSON, the API router, static pages). Tests call it with an in-memory database and a fake clock. |
| `src/clock.js` | The only code that reads the system time. Every rule calls `clock.now()`, so tests can move time (holds, expirations, inspections). |
| `src/db/schema.sql`, `src/db/index.js` | Tables, indexes and the three QR_02 triggers that refuse to store overlapping bookings/blocks. |
| `src/db/seed.js` | Demo data (users, aircraft, credentials, bookings) relative to today; used by `npm run seed`, the first `npm start` and Demo tools reset. |
| `src/session-store.js` | `express-session` store in SQLite, so logins survive a restart. |
| `src/routes/*.js` | HTTP layer: input parsing, role checks (`requireRole`), status codes, calls into services. |
| `src/services/aircraft.js` | Airworthiness (manual grounding, annual passed, 100-hour reached, missing data) and the FR_05 maintenance summary. |
| `src/services/eligibility.js` | FR_15 currency status and the FR_16 check (endorsements, currency over the whole flight, airworthiness), with the FR_17 reason, regulation and next step. |
| `src/services/bookings.js` | Holds, booking creation, slot and CFI conflicts, standby and its promotion on cancel, adding a CFI, closing a flight with Hobbs readings and the FR_26 charge. Every write runs in one `BEGIN IMMEDIATE` transaction (QR_02). |
| `src/services/schedule.js` | Day and week calendars for one aircraft or the whole fleet. |
| `src/services/notify.js` | Writes FR_18, FR_23 and FR_24 emails to the `outbox`; keeps one grounding episode per automatic grounding so renters are told once. |
| `src/jobs/daily.js` | `runDailyJobs()`: FR_18 reminders and FR_20/FR_24 grounding notices. Runs on start-up, on every login and from Demo tools (no timers, DECISIONS.md D-110). |
| `src/util/` | Local date-time helpers, `HttpError`/`fail`, upload rules (PDF/JPG/PNG by extension **and** MIME type, ≤ 10 MB). |
| `public/` | One HTML page per screen and one JS module per page; `common.js` builds the role menu (Table 1), status labels (text + colour) and messages. |

### Design rules that hold everywhere
- **Time rules are evaluated when data is read or changed**, never by timers: a hold is expired
  when `now > expires_at`; an aircraft is grounded as soon as its annual has passed or 100 hours
  are reached, at the moment anyone reads it or tries to book it (QR_01).
- **Permissions are enforced on the server** for every route (`requireLogin` for all of `/api`
  except login, then `requireRole` or an owner check); the pages only hide what the server refuses.
- **Booking writes are serialised** (`BEGIN IMMEDIATE`) and backed by SQLite triggers, so two
  requests can never both store an overlapping slot (QR_02).
- **One error shape** for blocked bookings: what was blocked, every reason with its regulation, and
  the next step (FR_17, spec 3.1).

## API route groups

All routes are under `/api` and need a login session, except `POST /api/auth/login` and (outside
production) `GET /api/demo/accounts`.

| Group | Routes | Who | Requirements |
|---|---|---|---|
| Auth | `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | anyone / logged in | FR_01 |
| Users | `GET /users`, `POST /users` | Administrator | FR_02 |
| | `GET /cfis?start=&end=` | logged in | FR_12 |
| Fleet | `GET /aircraft`, `GET /aircraft/:id` | logged in | FR_03, FR_04, FR_05 |
| | `POST /aircraft`, `PUT /aircraft/:id`, `DELETE /aircraft/:id` | Administrator | FR_25 |
| Maintenance | `PUT /aircraft/:id/maintenance` | Mechanic, Administrator | FR_05, FR_20 |
| | `GET/POST /aircraft/:id/logbook`, `GET /logbook/:pageId/file` | Mechanic, Administrator | FR_06 |
| | `POST /aircraft/:id/maintenance-blocks` | Mechanic, Administrator | FR_07, FR_09, QR_02 |
| Airworthiness | `POST /aircraft/:id/ground`, `POST /aircraft/:id/return-to-service` | Mechanic only | FR_19, FR_24 |
| Squawks | `POST /aircraft/:id/squawks` | logged in | FR_22, FR_23 |
| | `GET /squawks` | Mechanic, Administrator | FR_22 |
| Schedule | `GET /aircraft/:id/calendar`, `GET /schedule` | logged in | FR_07 |
| Holds | `POST /holds`, `DELETE /holds/:id` | Renter Pilot (own hold) | FR_10 |
| Eligibility | `GET /eligibility?aircraftId=&start=&end=` | Renter Pilot | FR_16, FR_17 |
| Bookings | `POST /bookings` | Renter Pilot | FR_08, FR_09, FR_12, FR_16, FR_17, QR_01, QR_02 |
| | `GET /bookings/mine`, `GET /bookings/:id` | pilot, CFI, staff | FR_08, FR_11, FR_12 |
| | `POST /bookings/:id/cancel` | the booking's pilot | FR_11, FR_09 |
| | `POST /bookings/:id/cfi` | the booking's pilot | FR_12 |
| | `POST /bookings/:id/close` | the booking's pilot | FR_21, FR_26, FR_20 |
| Credentials | `GET /credentials`, `POST /credentials/uploads`, `GET /documents/:id/file` | Renter Pilot, CFI (own); CFI/Admin may open | FR_13, FR_15 |
| Endorsement reviews | `GET /endorsements/pending`, `POST /endorsements/:id/approve`, `POST /endorsements/:id/reject` | CFI only | FR_14 |
| Demo tools | `GET/POST /demo/clock`, `POST /demo/run-daily-jobs`, `GET /demo/outbox`, `POST /demo/reset`, `GET /demo/accounts` | logged in (not in production) | none (DEMO_PLAN) |

## Database tables

| Table | Holds | Used for |
|---|---|---|
| `users` | name, email (unique, case-insensitive), bcrypt hash, one `role`, CFI certificate number | FR_01, FR_02, FR_14 |
| `aircraft` | tail number, make/model, hourly rate (cents), specs, required endorsements (3 flags), current Hobbs, last 100-hour Hobbs, annual/ELT/transponder/pitot-static due dates, manual grounding, `removed_at` (soft delete) | FR_03–FR_05, FR_19, FR_20, FR_25 |
| `logbook_pages` | scanned logbook files per aircraft | FR_06 |
| `documents` | pilot uploads (type, endorsement type, file, date signed, expiration) | FR_13, FR_15 |
| `currency_items` | one expiration date per pilot and item (medical, flight review, 90-day landings) | FR_15, FR_16, FR_18 |
| `endorsements` | pilot endorsements: type, Pending/Approved/Rejected, reviewing CFI and certificate number | FR_14, FR_16 |
| `bookings` | aircraft, pilot, optional CFI, `[start, end)`, status (confirmed, standby, cancelled, closed), request time, Hobbs readings, rate used, charge (cents) | FR_07–FR_12, FR_21, FR_24, FR_26 |
| `holds` | 5-minute slot holds with `expires_at` and `released_at` | FR_10 |
| `maintenance_blocks` | blocked periods on an aircraft's calendar | FR_07, FR_09, QR_02 |
| `squawks` | reported discrepancies (Open) | FR_22, FR_23 |
| `outbox` | every email Aero "sends": to, subject, body, requirement, time | FR_18, FR_23, FR_24 |
| `currency_reminders` | which reminders were sent (user, item, expiration date) so none is sent twice | FR_18 |
| `grounding_events` | grounding episodes (manual, annual, 100-hour) and when renters were notified | FR_20, FR_24 |
| `settings` | key/value: demo clock offset | Demo tools |
| `sessions`, `session_secret` | login sessions and the cookie secret (created by `session-store.js`) | FR_01 |

Triggers `qr02_booking_insert`, `qr02_booking_update` and `qr02_block_insert` refuse to store an
overlapping confirmed/closed booking or a maintenance block over a booking (QR_02, D-85).

## Mapping to the spec's feature groups

| Feature group (Table 2 / SR) | Requirements | Routes | Services / jobs | Tables | Pages |
|---|---|---|---|---|---|
| **Accounts** (SR6) | FR_01, FR_02 | Auth, Users | `routes/auth.js`, `services/users.js`, `session-store.js` | `users`, `sessions` | `index.html` (login), `users.html` |
| **Fleet** (SR1) | FR_03–FR_06 | Fleet, Maintenance (logbook) | `services/aircraft.js` | `aircraft`, `logbook_pages` | `fleet.html`, `aircraft.html`, `maintenance.html` |
| **Scheduling** (SR2) | FR_07–FR_12, QR_02, QR_03 | Schedule, Holds, Bookings, `GET /cfis` | `services/bookings.js`, `services/schedule.js` | `bookings`, `holds`, `maintenance_blocks` | `schedule.html`, `bookings.html` |
| **Eligibility** (SR3) | FR_13–FR_18, QR_01 | Credentials, Endorsement reviews, Eligibility | `services/eligibility.js` | `documents`, `currency_items`, `endorsements` | `credentials.html`, `reviews.html`, booking panel in `schedule.html` |
| **Airworthiness** (SR4) | FR_19–FR_24, QR_01 | Airworthiness, Maintenance, Squawks, `POST /bookings/:id/close` | `services/aircraft.js`, `services/bookings.js` (`closeBooking`), `services/notify.js` | `aircraft`, `squawks`, `grounding_events`, `maintenance_blocks` | `maintenance.html`, `squawks.html`, `aircraft.html`, `bookings.html` |
| **Admin and Billing** (SR6) | FR_25, FR_26 | Fleet (admin), `POST /bookings/:id/close` | `routes/aircraft.js`, `services/bookings.js` | `aircraft`, `bookings` (charge) | `aircraft-admin.html`, `bookings.html` |
| **Notifications** (SR5) | FR_18, FR_23, FR_24 | Squawks, Airworthiness, Demo outbox | `services/notify.js`, `jobs/daily.js` | `outbox`, `currency_reminders`, `grounding_events` | `outbox.html` (demo) |

## Request flow: booking an aircraft

1. The renter taps a free half hour on `schedule.html`; the page calls `POST /api/holds`
   (5-minute hold, FR_10) and `GET /api/eligibility` (FR_16 checks, shown in the booking panel).
2. **Confirm Booking** is enabled only when the pilot is eligible and the slot is held; it calls
   `POST /api/bookings`.
3. `createBooking` checks input (400), the aircraft (404), eligibility and airworthiness (422 with
   every reason and its regulation, FR_17), the CFI (409), then slot conflicts (409; standby
   offered for booking overlaps, FR_09), and inserts the booking, all inside one
   `BEGIN IMMEDIATE` transaction (QR_02).
4. When a confirmed booking is cancelled (`POST /bookings/:id/cancel`), overlapping standby
   requests are re-checked and confirmed in the order they were requested (FR_09).
5. After the flight, `POST /bookings/:id/close` records the Hobbs readings (FR_21), stores the
   charge (FR_26), moves the aircraft's Hobbs forward and, if the 100-hour limit is reached,
   grounds it and notifies renters with future bookings (FR_20, FR_24).

## Testing architecture

- **API tests** (`tests/*.test.js`, vitest + supertest): one file per feature group plus
  `qr01-safety` and `qr02-reliability`. Each test builds its own app with an in-memory database
  and a fake clock (`tests/helpers`). The QR_02 load test runs on a real port with a temporary
  database file.
- **Browser tests** (`tests/e2e/*.spec.js`, Playwright): `start-server.js` runs the app on port
  3100 with a temporary database; each test resets the demo seed. Includes the full demo script
  and the QR_03 click count on desktop and phone.
