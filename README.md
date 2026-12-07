# Aero

Aero is a web-based aircraft rental and scheduling system for flight schools, built for
SE 451 Software Requirements and Design (CSUSM, Fall 2026) from the team's Aero Requirements
Specification v1.0 (FR_01–FR_26, QR_01–QR_03).

**Status: Phase 3 (user interface).** The JSON API (Phase 2, 188 API tests) now has a plain
HTML/CSS/JavaScript front end in `public/` (no build step), checked by 44 Playwright browser
tests, including the whole live demo script. See `REQUIREMENTS_STATUS.md` and `DECISIONS.md`.

## Requirements
- Node.js 20 or newer (`node -v`)
- macOS, Linux or Windows. No internet access or API keys needed at runtime.

## Install
```bash
npm install
```
`better-sqlite3` is a native module: run `npm install` on the machine that runs the app.

## Commands
| Command | Does |
|---|---|
| `npm start` | start on http://localhost:3000; creates and seeds `data/aero.db` if it does not exist, then runs the daily jobs |
| `npm run seed` | wipe `data/aero.db` and `data/uploads/` and load the demo seed data (dates relative to today) |
| `npm test` | run all API tests (vitest + supertest) |
| `npm run test:e2e` | run Playwright browser tests (Phase 3) |

## Using the app
`npm start`, then open http://localhost:3000 and click one of the **Demo accounts** on the login
page (password `password123`). The top menu depends on the role (spec Table 1):

| Role | Pages |
|---|---|
| Renter Pilot | Fleet, Aircraft details, Schedule (day/week calendar + booking panel with eligibility check, 5-minute hold, standby, CFI), My Bookings (cancel, add CFI, close with ending Hobbs, charge), My Credentials (status, upload) |
| CFI | Fleet, Schedule (view), My Bookings (incl. bookings they were added to), Endorsement Reviews (approve with certificate number / reject) |
| Mechanic | Fleet, Maintenance (inspection data, ground / return to service, maintenance blocks, logbook scans), Squawks |
| Administrator | Fleet, Schedule (view), Users (create accounts), Aircraft & Rates (add / edit / remove; links to Maintenance for blocks) |

Every page has **Demo tools** and **Outbox** links in its footer (not in production): jump the
simulated date (+1 hour / +1 day / +30 days), run the daily jobs, reset the demo data, and read every
email the app "sent". Logins are kept in the database, so restarting the server does not log
anyone out.

## Project layout
```
src/app.js           createApp({ dbPath, clock, uploadDir }) -> Express app
src/server.js        entry point for npm start (port 3000)
src/session-store.js SQLite store for login sessions (survive a restart)
src/clock.js         the only place that reads the system time
src/db/schema.sql    SQLite schema; src/db/index.js opens the database
src/routes/          API routes (auth, users, aircraft, bookings, credentials, demo)
src/services/        rules: aircraft status, eligibility, bookings, schedule, notifications
src/util/            local time helpers, HTTP errors, upload rules
src/db/seed.js       demo seed data (npm run seed; also used by npm start and Demo tools)
src/jobs/daily.js    runDailyJobs(): currency reminders, grounding notices
public/              HTML pages; public/js/ one module per page + common.js; public/css/app.css
tests/               API tests, one file per feature group; tests/helpers/ has the fake
                     clock, time helpers and fixtures
tests/e2e/           Playwright browser tests (npm run test:e2e); start-server.js runs the
                     app on a temporary seeded database
docs/API.md          the API contract the tests are written against
DECISIONS.md         every interpretation of the spec
REQUIREMENTS_STATUS.md  requirement -> tests -> status
```
Runtime data (`data/aero.db`, `data/uploads/`) is git-ignored.

## Tests
Each test name starts with its requirement ID, e.g. `FR_09: adjacent bookings ... are both allowed`.
Tests use a fresh in-memory database and a fake clock (`tests/helpers/fakeClock.js`), so
time-based rules (holds, expirations, inspections) are tested by moving the clock. The QR_02
load test starts the app on a real port with a temporary database file and fires 100 parallel
booking requests, 10 times.

## Browser tests (Playwright, Phase 3)
```bash
npx playwright install chromium   # once: downloads Playwright's Chromium
npm run test:e2e                  # starts the app on port 3100 with a temporary seeded database
npx playwright show-report        # HTML report of the last run
```
The tests never touch `data/aero.db`: `tests/e2e/start-server.js` creates a temporary database
(DECISIONS.md D-90) and every test reloads the demo seed first. The QR_03 test prints the
measured click counts for the desktop (1280×800) and phone (360×740) viewports (3 and 3; the
limit is 5). `tests/e2e/demo-script.spec.js` runs the live demo script of the demo plan, including
stopping and restarting the server.

If Playwright's own browser cannot be downloaded, point it at an installed Chromium:
`PW_CHROMIUM_PATH=/path/to/chrome npm run test:e2e` (DECISIONS.md D-92).

## Demo logins
Created by `npm run seed` (and by the first `npm start`). All use the password `password123`
(local demo only):

| Email | Role | Demo purpose |
|---|---|---|
| admin@aero.test | Administrator | accounts, aircraft and rates |
| mechanic@aero.test | Mechanic | maintenance, grounding, logbook scans |
| cfi@aero.test | CFI | approves endorsements (certificate no. 3456789CFI) |
| pat@aero.test | Renter Pilot | current, approved high-performance endorsement |
| jordan@aero.test | Renter Pilot | current; has a past flight waiting for its ending Hobbs |
| sam@aero.test | Renter Pilot | medical expired 10 days ago (blocked, 14 CFR 61.23) |
| riley@aero.test | Renter Pilot | tailwheel endorsement pending CFI review |
| taylor@aero.test | Renter Pilot | flight review expires in 31 days (+1 day jump sends the reminder) |

Aircraft: N12345, N67890, N24680 (high-performance; maintenance block tomorrow 08:00–12:00),
N13579 (tailwheel), N55555 (grounded, open squawk), N11223 (99.0 h since its 100-hour),
N77001 (annual due in 2 days).

## Demo tools API (not in production)
When `NODE_ENV` is not `production`: `GET /api/demo/clock`, `POST /api/demo/clock`
`{ "jump": "+1h" | "+1d" | "+30d" | "reset" }` (moves the simulated time and runs the daily
jobs), `POST /api/demo/run-daily-jobs`, `GET /api/demo/outbox` (every email the app "sent"),
`POST /api/demo/reset` (same as `npm run seed`) and `GET /api/demo/accounts` (no login
needed, for the login page). The simulated offset is stored in the database, so it survives a
restart; `npm run seed` and reset set it back to real time. The Demo tools and Outbox pages are `public/demo.html` and `public/outbox.html`.
