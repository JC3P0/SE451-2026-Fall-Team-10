# Aero

Aero is a web-based aircraft rental and scheduling system for flight schools, built for
SE 451 Software Requirements and Design (CSUSM, Fall 2026) from the team's Aero Requirements
Specification v1.0 (FR_01–FR_26, QR_01–QR_03).

**Status: Phase 1 (tests first).** The project skeleton, database schema, API contract and the
full API test suite exist. No features are implemented yet: every API route returns HTTP 501,
so every test fails on purpose. See `REQUIREMENTS_STATUS.md`.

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
| `npm start` | start on http://localhost:3000 (Phase 2: creates and seeds `data/aero.db` if missing) |
| `npm run seed` | wipe `data/aero.db` and load the demo seed data (Phase 2) |
| `npm test` | run all API tests (vitest + supertest) |
| `npm run test:e2e` | run Playwright browser tests (Phase 3) |

## Project layout
```
src/app.js           createApp({ dbPath, clock, uploadDir }) -> Express app
src/server.js        entry point for npm start (port 3000)
src/clock.js         the only place that reads the system time
src/db/schema.sql    SQLite schema; src/db/index.js opens the database
src/routes/          API routes (Phase 1: stubs returning 501)
src/jobs/daily.js    runDailyJobs(): currency reminders, grounding notices
public/              HTML/CSS/JS front end (Phase 3)
tests/               API tests, one file per feature group; tests/helpers/ has the fake
                     clock, time helpers and fixtures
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

## Demo logins
Created by `npm run seed` in Phase 2 (all use the password `password123`, local demo only):
admin@aero.test, mechanic@aero.test, cfi@aero.test, pat@aero.test, jordan@aero.test,
sam@aero.test, riley@aero.test, taylor@aero.test.
