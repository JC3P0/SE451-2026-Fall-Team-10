# REQUIREMENTS_STATUS.md

Traceability from each requirement in the Aero Requirements Specification v1.0 to its evidence,
after the **Phase 4 final verification** (an honest check of every requirement against the exact
spec wording, not against our own interpretation of it).

## Phase 4 test run (clean state)

Run on 2026-12-06 from a clean checkout of the committed code (fresh `npm ci`, then
`npm run seed`, `npm test`, `npm run test:e2e`). No test or application code was changed in Phase 4
before this run. After checkpoint 1 the team approved fixing bug B-1 test-first (DECISIONS.md
D-111); both suites were run again after the fix (last two rows).

| Suite | Command | Result |
|---|---|---|
| API (vitest + supertest) | `npm test` | **188 tests in 8 files: 188 passed, 0 failed** |
| Browser (Playwright, Chromium) | `npm run test:e2e` | **44 tests in 10 files: 44 passed, 0 failed** (1.2 min) |
| API, after the bug B-1 fix (3 new tests) | `npm test` | **191 tests in 8 files: 191 passed, 0 failed** |
| Browser, after the bug B-1 fix | `npm run test:e2e` | **44 passed, 0 failed** (QR_03 still 3 / 3) |

Figures printed by the tests:

| Requirement | Printed by | Measured | Fit criterion |
|---|---|---|---|
| QR_01 invalid bookings | `qr01-safety.test.js` | **75 / 75 blocked** (25 scenarios × 3) | 100% of ≥ 50 blocked |
| QR_01 valid bookings | `qr01-safety.test.js` | **50 / 50 accepted** | 100% of 50 accepted |
| QR_01 grounding delay | `qr01-safety.test.js` | **blocked 3 ms** after a Mechanic grounds | ≤ 60 s |
| QR_02 load test | `qr02-reliability.test.js` | **10 rounds: 1 confirmed + 99 offered standby every round, 0 overlaps**; round times 114, 108, 147, 100, 122, 95, 111, 90, 99, 96 ms (max 147 ms) | 1 confirmed, 99 standby, 10 rounds, 0 overlaps |
| QR_03 click count | `e2e/qr03.spec.js` | **3 clicks** (desktop 1280×800), **3 taps** (phone 360×740) | ≤ 5 on desktop and phone |

How the run was done (environment notes, not app changes): the run used Node 22.23.5 on Linux in
the AI's sandbox. `better-sqlite3` was compiled against the local Node headers
(`npm_config_nodedir`) because the sandbox cannot download them, and Playwright used an
already installed Chromium through `PW_CHROMIUM_PATH` (DECISIONS.md D-92), because the Chromium
version Playwright 1.65 wants cannot be downloaded there. On a normal Mac, `npm install` and
`npx playwright install chromium` need neither.

## How to read the status

- **Met**: a passing test (or the scripted demo) proves the requirement **as written**.
- **Partial**: part of the wording is proven; the rest is not, for the cause given.
- **Missing**: nothing proves it.
- **Cause** (for anything not Met): **Spec** = the requirement is unclear, incomplete,
  contradictory or untestable as written; **Agent** = the AI did not implement it correctly;
  **Environment** = proving it needs real email, payment, real users or months of operation.

## Summary

| Req | Requirement (short) | Status | Cause if not Met | Evidence (tests; pages) |
|---|---|---|---|---|
| FR_01 | Log in with email and password | **Met** | | 8 API tests `accounts.test.js`; `login-menus.spec.js`; page `index.html` |
| FR_02 | Only an Administrator creates accounts; exactly one of four roles | **Met** | | 18 API tests `accounts.test.js`; `staff.spec.js` FR_02; page `users.html` |
| FR_03 | Fleet list: tail, make/model, rate, airworthiness status | **Met** | | 4 API tests `fleet.test.js`; `status-labels.spec.js`; page `fleet.html` |
| FR_04 | Specifications on one page | **Met** | | 3 API tests `fleet.test.js`; `status-labels.spec.js` FR_05; page `aircraft.html` |
| FR_05 | Maintenance summary for renters (annual, 100-h, ELT, transponder, pitot-static) | **Met** | | 5 API tests `fleet.test.js`; `status-labels.spec.js`, `staff.spec.js`; pages `aircraft.html`, `maintenance.html` |
| FR_06 | Full logbook scans for Mechanics and Administrators only | **Met** | | 4 API tests `fleet.test.js`; `staff.spec.js` FR_06; demo step 2 (Pat 403) |
| FR_07 | Bookings and maintenance blocks on a day and week calendar | **Met** | | 5 API tests `scheduling.test.js`; `booking.spec.js`, `staff.spec.js`; page `schedule.html` |
| FR_08 | Renter books an available aircraft in 30-minute increments | **Met** | | 10 API tests `scheduling.test.js`; `booking.spec.js` |
| FR_09 | No booking over a confirmed booking or maintenance block; standby offered, confirmed in order on cancellation | **Partial** | **Spec** | 11 API tests `scheduling.test.js`; `standby.spec.js`. Standby is offered and promoted in order for booking overlaps, but **not offered for maintenance-block overlaps**, which the wording requires (a standby behind a block can never be confirmed by a cancellation, D-08) |
| FR_10 | Hold a selected slot for 5 minutes | **Met** | | 6 API tests `scheduling.test.js`; `booking.spec.js` (countdown); QR_02 hold race |
| FR_11 | Renter cancels own future booking | **Met** | | 5 API tests `scheduling.test.js`; `standby.spec.js`; page `bookings.html` |
| FR_12 | Add a CFI who is available for the same period | **Partial** | **Spec** | 7 API tests `scheduling.test.js`; `booking.spec.js`, `staff.spec.js`. "Available" is undefined: Aero treats a CFI as available when not already booked; a CFI cannot record when they actually work (spec 2.1 mentions it, no FR asks for it, D-09) |
| FR_13 | Upload certificate / medical / endorsement as PDF, JPG, PNG ≤ 10 MB | **Met** | | 11 API tests `eligibility.test.js`; `credentials.spec.js`; page `credentials.html` |
| FR_14 | Endorsement counts only after a CFI approves it with a certificate number | **Met** | | 6 API tests `eligibility.test.js`; `staff.spec.js`, `credentials.spec.js`; page `reviews.html`; demo step 3 |
| FR_15 | Expiration date for medical, flight review, 90-day landings | **Met** | | 6 API tests `eligibility.test.js`; `credentials.spec.js`, `status-labels.spec.js` |
| FR_16 | Block when an endorsement is not approved or a currency item expired | **Met** | | 18 API tests `eligibility.test.js`; QR_01 75 invalid / 50 valid; `booking.spec.js` |
| FR_17 | Show the reason and the regulation when blocked | **Met** | | 8 API tests `eligibility.test.js`; `booking.spec.js` (61.31, 61.23) |
| FR_18 | Email a pilot 30 days before a currency item expires | **Partial** | **Environment** (also timing, see notes) | 5 API tests `eligibility.test.js`; `demo.spec.js` (Taylor). The "email" is an outbox row, never delivered; and the job only runs on start-up, on a login and from Demo tools, so on a day with no login the reminder is late |
| FR_19 | Only a Mechanic grounds / returns to service | **Met** | | 7 API tests `airworthiness.test.js`; `staff.spec.js` (Mechanic yes, Administrator no buttons) |
| FR_20 | Automatic grounding when the annual passes or the 100-hour time is reached | **Met** | | 5 API tests `airworthiness.test.js`; 2 QR_01 tests; `demo.spec.js` (N77001) |
| FR_21 | Renter must enter the ending Hobbs to close a booking | **Met** (after fix B-1) | | 5 + 2 API tests `airworthiness.test.js` (incl. out-of-order closing); demo step 6; page `bookings.html`. Bug B-1 found in Phase 4 and fixed (D-111) |
| FR_22 | Renter reports a squawk | **Met** | | 3 API tests `airworthiness.test.js`; `demo.spec.js`, `staff.spec.js`; page `aircraft.html` |
| FR_23 | Email the Mechanic when a squawk is reported | **Partial** | **Environment** | 1 API test `airworthiness.test.js`; `demo.spec.js`. Written to every Mechanic's outbox; no email is delivered |
| FR_24 | Notify every renter with a future booking when the aircraft is grounded | **Partial** | **Environment** (also timing, see notes) | 4 API tests `airworthiness.test.js`; `staff.spec.js`, `demo.spec.js`. The notice is an outbox row; the renter never receives it and the app shows no in-app notice. Annual-date groundings are announced only when the daily job runs |
| FR_25 | Administrator adds, edits, removes aircraft and hourly rates | **Met** | | 10 API tests `admin-billing.test.js`; `staff.spec.js` FR_25; page `aircraft-admin.html` |
| FR_26 | Charge = recorded Hobbs hours × hourly rate | **Met** (after fix B-1) | | 3 API tests `admin-billing.test.js` + 2 in `airworthiness.test.js` (out-of-order: each renter charged only their own 1.5 h = $150); demo step 6 ($225.00). Bug B-1 fixed (D-111) |
| QR_01 | Never confirm for a grounded aircraft or a pilot lacking a required, current, **CFI-approved** credential | **Partial** | **Spec** | 5 tests `qr01-safety.test.js` + 1 `airworthiness.test.js`: 75/75 invalid blocked, 50/50 valid accepted, blocked 3 ms after grounding. Both fit criteria are met, but medical, flight review and 90-day landings dates are entered by the pilot and are **not CFI-approved**; FR_14/FR_15 only require approval for endorsements (D-03) |
| QR_02 | Never store overlapping bookings or a booking and a block | **Partial** | **Environment** | 5 tests `qr02-reliability.test.js` (load test above, 0 overlaps); SQLite triggers (D-85); `standby.spec.js`. The second fit criterion (0 double bookings in the first 3 months of operation) needs real operation |
| QR_03 | A renter books without training or help | **Partial** | **Environment** | `e2e/qr03.spec.js`: 3 clicks desktop / 3 taps phone (≤ 5). The 10-pilot usability test (90% in under 3 minutes) and the 1-month survey (80% "easy") need real users |

**Totals: 21 Met, 8 Partial, 0 Missing** (FR: 21 Met, 5 Partial; QR: 3 Partial).
Causes of the 8 Partials: Spec 3 (FR_09, FR_12, QR_01), Environment 5 (FR_18, FR_23, FR_24,
QR_02, QR_03), Agent 0. At checkpoint 1 (before the fix) FR_21 and FR_26 were Partial (Agent,
bug B-1): 19 Met, 10 Partial.

Compared with Phase 3, which listed every FR as Met: Phase 3 marked a requirement Met when its
tests passed. Phase 4 asked whether those tests prove the **wording**. Five requirements that
Phase 3 marked Met are now Partial (FR_09, FR_12, FR_18, FR_23, FR_24), QR_01 and QR_02 are now
Partial, and QR_03 stays Partial. FR_21 and FR_26 were Partial because of bug B-1 and are Met
again after its test-first fix. No existing test failed or was changed.

## Phase 4 verification notes, requirement by requirement

Each note compares the spec wording with what the evidence actually shows.

- **FR_01** — Login by email + password; wrong password and unknown email give the same 401; no
  other route works without a session. Proven as written.
- **FR_02** — Only Administrators can create or list accounts (403 for the other three roles, no
  self-sign-up route); every role string other than the four exact ones is refused, so an
  account has exactly one role. Proven as written.
- **FR_03** — Tail number, make/model, hourly rate and Airworthy/Grounded for every aircraft,
  including automatic grounding. Proven.
- **FR_04** — Seats, useful load, usable fuel, cruise speed, avionics and required endorsements in
  one response and on one page (`aircraft.html`). Proven.
- **FR_05** — The renter view shows all five items with a due date or hours remaining and a text
  label. Proven. (Spec gap noted in D-06: ELT, transponder and pitot-static show Overdue but do not
  ground the aircraft, because FR_20 names only annual and 100-hour.)
- **FR_06** — Renter and CFI get 403 for the list and the file, and the aircraft detail has no
  scan links. Proven.
- **FR_07** — Day and week views return confirmed bookings and maintenance blocks; the Schedule
  page draws both. Proven.
- **FR_08** — :00 / :30 only, end after start, not in the past, only Renter Pilots. Proven.
- **FR_09** — Overlap with a confirmed booking: refused, standby offered, standby confirmed on
  cancellation in request order (two-request order test). Overlap with a maintenance block:
  refused but **no standby offered**. The sentence "Instead, it shall offer a standby booking"
  applies to both cases, so the wording is not fully met. We kept this on purpose because a
  standby behind a maintenance block can never be confirmed "if the confirmed booking is
  canceled". Cause: Spec (see the Spec findings in DECISIONS.md).
- **FR_10** — Hold exists at 4:59 and is gone at 5:01; the holder can book; others cannot. Proven.
- **FR_11** — Own, future (not started) only; others' → 403. Proven.
- **FR_12** — A CFI with an overlapping booking is refused and the list marks availability, so the
  tests prove "not double-booked". The spec never defines "available", and Section 2.1 talks about
  CFIs adjusting their availability, which nothing in Aero models. Cause: Spec.
- **FR_13** — The three document types, the three file types, 10 MB exactly accepted, over 10 MB
  and other types refused. Proven.
- **FR_14** — Pending uploads do not count; approval requires a CFI and a certificate number;
  Administrators cannot approve (D-02). Proven.
- **FR_15** — Each item stores and shows an expiration date. Proven.
- **FR_16** — Every endorsement type × (missing, pending, rejected) and every currency item ×
  (expired, missing, expiring before the flight) blocks; QR_01 adds 75 invalid and 50 valid
  requests. Proven as written. (Finding D-01: blocking on 90-day landings is stricter than 14 CFR
  61.57, which only limits carrying passengers.)
- **FR_17** — Every block shows what (tail number), why (the rule and its regulation) and what
  next; slot conflicts have no regulation, which is correct (none applies). Proven.
- **FR_18** — The reminder is produced exactly on day 30, once per item and expiration date.
  But (1) it is written to the `outbox` table, not emailed (AS8 email service not available), and
  (2) `runDailyJobs()` only runs on server start, on a login and from Demo tools (AGENTS.md §5,
  no timers). A login session lasts until the browser is closed, so on a day when nobody logs in
  the reminder goes out late (a missed reminder is still sent later, D-44). Cause: Environment
  for (1); (2) is a design limitation recorded as finding D-110 and is not changed in Phase 4.
- **FR_19** — Mechanic can; Renter, CFI and Administrator get 403; the Administrator's page has no
  buttons. Proven.
- **FR_20** — Annual passing and 100.0 hours reached both ground the aircraft at the moment the
  data is read, with no human action. Proven.
- **FR_21** — Closing without an ending Hobbs is refused. Phase 4 found **bug B-1**: the starting
  Hobbs was taken from the aircraft's current meter at closing time, so flights had to be closed in
  the order flown (Jordan flies 1000.0 → 1001.5, Pat flies 1001.5 → 1003.0 and closes first; Jordan's
  true ending 1001.5 was then refused). Fixed test-first (D-111): the renter can also enter the
  starting Hobbs, and must when an earlier flight is still open or a later one is already closed;
  readings must fit between the neighbouring closed flights. Proven by the new out-of-order tests.
  Cause before the fix: Agent. Now Met.
- **FR_22** — Any logged-in user can report; it shows as an open squawk on the aircraft page and
  on the Mechanic's Squawks page. Proven.
- **FR_23** — Every Mechanic gets an outbox email, nobody else. Not delivered. Cause: Environment.
- **FR_24** — Manual grounding, annual-date grounding and 100-hour grounding each notify every
  renter with a future booking exactly once; past-only renters are not notified. The notice is
  an outbox row only (no delivery, no in-app message), and an annual-date grounding is announced
  only when `runDailyJobs()` runs (same limitation as FR_18; the aircraft itself is unbookable at
  once). Cause: Environment.
- **FR_25** — Add, edit (rate, endorsements), remove; non-admins 403. Proven.
- **FR_26** — Charge = (ending − starting Hobbs) × rate, rounded to the cent. Before the B-1 fix a
  flight closed after a later flight was charged for the other renter's hours too (1.5 h flown,
  3.0 h = $300 charged at $100/h). After the fix each renter is charged only for their own
  recorded hours (1.5 h = $150 each in the test). Now Met.
- **QR_01** — Both fit criteria pass with large margins. The specification sentence says
  "CFI-approved credential", but only endorsements are CFI-approved; a pilot's own medical,
  flight-review and 90-day-landings dates count as soon as they are uploaded (D-03), because
  FR_14 and FR_15 do not ask for approval. Cause: Spec (QR_01 and FR_14/FR_15 disagree). The
  "acceptance testing" is automated (`qr01-safety.test.js`), not run by acceptance testers.
- **QR_02** — First fit criterion proven (10 × 100 concurrent requests, 0 overlaps, all well
  under 1 s), plus partly overlapping times, standby acceptance, holds, and database triggers.
  Second criterion (3 months of operation) cannot be shown before operation. Cause: Environment.
- **QR_03** — Click/tap criterion proven (3 ≤ 5). The 10-pilot timed usability test and the
  1-month survey need real renter pilots. Cause: Environment. (Also Spec: the click count does not
  say what counts as a click, D-91, and the owner said the target fits experienced users, not
  first-time bookers, Appendix A Q15.)
- **Spec Section 3.1 (UI rules, no FR number)** — checked in the browser: Table 1 menus, text +
  colour status labels, what/why/next error messages, confirmations, drop-downs and 30-minute
  pickers, 360 px to 1920 px without horizontal page scroll, two-column pages stacking on a phone.

## Bug found and fixed in Phase 4

- **B-1 — FR_21, FR_26 (cause: Agent).** Closing flights on one aircraft out of order rejected the
  earlier renter's true ending Hobbs and overcharged the later renter. Reported at Phase 4
  checkpoint 1; after the team typed `continue` it was fixed **test-first**: three API tests were
  added and seen failing (Pat's starting Hobbs recorded as 1000.0; a close without a starting Hobbs
  accepted), then `closeBooking` was fixed (optional `startingHobbs`, required when the order is
  ambiguous; readings checked against the neighbouring closed flights) and the close form got a
  "Starting Hobbs" field. 191/191 API and 44/44 browser tests pass. Details: DECISIONS.md D-111.

## Tests by requirement

All tests listed below pass (Phase 4, after the B-1 fix: 191 API tests). No existing test was changed in Phase 4; the three tests marked *(Phase 4, bug B-1)* are new.

### FR_01 — Log in with email and password

- `tests/accounts.test.js` — FR_01: login with correct email and password succeeds and returns the user role
- `tests/accounts.test.js` — FR_01: login returns the correct role for each of the four roles
- `tests/accounts.test.js` — FR_01: email address is matched case-insensitively
- `tests/accounts.test.js` — FR_01: wrong password returns 401 and creates no session
- `tests/accounts.test.js` — FR_01: unknown email returns 401 and creates no session
- `tests/accounts.test.js` — FR_01: missing email or password returns 400 or 401
- `tests/accounts.test.js` — FR_01: API routes other than login return 401 when not logged in
- `tests/accounts.test.js` — FR_01: logout ends the session

### FR_02 — Only an Administrator creates accounts; one of four roles

- `tests/accounts.test.js` — FR_02: admin can create an account with role "Renter Pilot" and the new user can log in
- `tests/accounts.test.js` — FR_02: admin can create an account with role "CFI" and the new user can log in
- `tests/accounts.test.js` — FR_02: admin can create an account with role "Mechanic" and the new user can log in
- `tests/accounts.test.js` — FR_02: admin can create an account with role "Administrator" and the new user can log in
- `tests/accounts.test.js` — FR_02: passwords are stored as bcrypt hashes, never in plain text
- `tests/accounts.test.js` — FR_02: admin can list all accounts with their roles
- `tests/accounts.test.js` — FR_02: creating an account with role "Plane Owner" returns 400
- `tests/accounts.test.js` — FR_02: creating an account with role an empty string returns 400
- `tests/accounts.test.js` — FR_02: creating an account with role a lower-case alias "admin" returns 400
- `tests/accounts.test.js` — FR_02: creating an account with role two roles in an array returns 400
- `tests/accounts.test.js` — FR_02: creating an account with role null returns 400
- `tests/accounts.test.js` — FR_02: creating an account with no role returns 400
- `tests/accounts.test.js` — FR_02: missing name, email or password returns 400
- `tests/accounts.test.js` — FR_02: creating an account with an email that already exists returns 409
- `tests/accounts.test.js` — FR_02: a Renter Pilot cannot create accounts (403) or list accounts (403)
- `tests/accounts.test.js` — FR_02: a CFI cannot create accounts (403) or list accounts (403)
- `tests/accounts.test.js` — FR_02: a Mechanic cannot create accounts (403) or list accounts (403)
- `tests/accounts.test.js` — FR_02: there is no self-sign-up route

### FR_03 — Fleet list (tail, make/model, rate, status)

- `tests/fleet.test.js` — FR_03: fleet list returns every aircraft with tail number, make/model, hourly rate and airworthiness status
- `tests/fleet.test.js` — FR_03: every role can see the fleet list
- `tests/fleet.test.js` — FR_03: a grounded aircraft shows status "Grounded" and an airworthy one shows "Airworthy"
- `tests/fleet.test.js` — FR_03: an aircraft whose annual inspection is overdue is listed as "Grounded"

### FR_04 — Aircraft specifications on one page

- `tests/fleet.test.js` — FR_04: aircraft detail returns seats, useful load, usable fuel, cruise speed, avionics and required endorsements on one page
- `tests/fleet.test.js` — FR_04: an aircraft with no required endorsements returns an empty list
- `tests/fleet.test.js` — FR_04: an unknown aircraft id returns 404

### FR_05 — Maintenance summary for renters

- `tests/fleet.test.js` — FR_05: a renter sees annual, 100-hour (hours remaining), ELT, transponder and pitot-static due dates
- `tests/fleet.test.js` — FR_05: items within 30 days or 10 hours show "Due soon"; passed items show "Overdue"
- `tests/fleet.test.js` — FR_05: a Mechanic can update inspection due dates and the last 100-hour Hobbs time
- `tests/fleet.test.js` — FR_05: maintenance data rejects invalid dates and a 100-hour Hobbs above the current Hobbs (400)
- `tests/fleet.test.js` — FR_05: Renters and CFIs cannot change maintenance data (403)

### FR_06 — Full logbook scans for Mechanics/Admins only

- `tests/fleet.test.js` — FR_06: a Mechanic and an Administrator can list and open a full logbook scan
- `tests/fleet.test.js` — FR_06: a Renter and a CFI get 403 for the logbook list and the scan file
- `tests/fleet.test.js` — FR_06: aircraft detail for a renter does not expose logbook scan links
- `tests/fleet.test.js` — FR_06: a Mechanic can upload a logbook scan (PDF/JPG/PNG); a Renter cannot (403)

### FR_07 — Day and week calendar

- `tests/scheduling.test.js` — FR_07: calendar returns the bookings and maintenance blocks of an aircraft for a given day
- `tests/scheduling.test.js` — FR_07: calendar returns a Monday-to-Sunday week containing the given date
- `tests/scheduling.test.js` — FR_07: cancelled bookings and standby requests are not shown as booked
- `tests/scheduling.test.js` — FR_07: invalid view or date returns 400
- `tests/scheduling.test.js` — FR_07: fleet schedule returns every aircraft with its bookings and blocks for a day

### FR_08 — Book in 30-minute increments

- `tests/scheduling.test.js` — FR_08: a renter can book an available aircraft with start/end on 30-minute boundaries
- `tests/scheduling.test.js` — FR_08: the new booking appears in the renter's own bookings list
- `tests/scheduling.test.js` — FR_08: start not on a 30-minute boundary (10:15) returns 400 and stores nothing
- `tests/scheduling.test.js` — FR_08: end not on a 30-minute boundary (12:45) returns 400 and stores nothing
- `tests/scheduling.test.js` — FR_08: start with a non-zero minute (10:01) returns 400 and stores nothing
- `tests/scheduling.test.js` — FR_08: end equal to start returns 400 and stores nothing
- `tests/scheduling.test.js` — FR_08: end before start returns 400 and stores nothing
- `tests/scheduling.test.js` — FR_08: a start time in the past returns 400
- `tests/scheduling.test.js` — FR_08: missing or malformed fields return 400; an unknown aircraft returns 404
- `tests/scheduling.test.js` — FR_08: only Renter Pilots create bookings; a Mechanic or Administrator gets 403

### FR_09 — No overlapping confirmed bookings; standby

- `tests/scheduling.test.js` — FR_09: a booking that overlaps a confirmed booking is not confirmed and standby is offered
- `tests/scheduling.test.js` — FR_09: an exact-duplicate and an enclosing request are both refused
- `tests/scheduling.test.js` — FR_09: a booking that overlaps a maintenance block is not confirmed (no standby offered)
- `tests/scheduling.test.js` — FR_09: adjacent bookings (10:00-12:00 and 12:00-14:00) are both allowed
- `tests/scheduling.test.js` — FR_09: a booking adjacent to a maintenance block is allowed
- `tests/scheduling.test.js` — FR_09: the same time on a DIFFERENT aircraft is allowed
- `tests/scheduling.test.js` — FR_09: a cancelled booking no longer blocks its slot
- `tests/scheduling.test.js` — FR_09: accepting standby stores a standby request; cancelling the confirmed booking confirms it automatically
- `tests/scheduling.test.js` — FR_09: with two standby requests, they are confirmed in the order requested (first wins; second stays standby)
- `tests/scheduling.test.js` — FR_09: a standby request whose pilot has since become ineligible is skipped and the next is confirmed
- `tests/scheduling.test.js` — FR_09: a standby request on a free slot is simply confirmed

### FR_10 — 5-minute hold

- `tests/scheduling.test.js` — FR_10: selecting a slot creates a 5-minute hold; another renter cannot book or hold it during the hold
- `tests/scheduling.test.js` — FR_10: after 5 minutes the hold has expired and another renter can book the slot
- `tests/scheduling.test.js` — FR_10: the renter holding the slot can complete the booking within 5 minutes
- `tests/scheduling.test.js` — FR_10: a hold cannot be placed on a booked slot or a maintenance block (409)
- `tests/scheduling.test.js` — FR_10: hold times follow the same 30-minute rules as bookings (400)
- `tests/scheduling.test.js` — FR_10: releasing a hold frees the slot immediately

### FR_11 — Cancel own future booking

- `tests/scheduling.test.js` — FR_11: a renter can cancel their own future booking and the slot becomes free
- `tests/scheduling.test.js` — FR_11: a renter can withdraw their own standby request
- `tests/scheduling.test.js` — FR_11: a renter cannot cancel another renter's booking (403)
- `tests/scheduling.test.js` — FR_11: a booking that has already started cannot be cancelled (400)
- `tests/scheduling.test.js` — FR_11: cancelling an already-cancelled booking returns 400; an unknown booking returns 404

### FR_12 — Add an available CFI

- `tests/scheduling.test.js` — FR_12: a renter can add a CFI who has no overlapping booking in that period
- `tests/scheduling.test.js` — FR_12: a CFI can also be chosen when the booking is created
- `tests/scheduling.test.js` — FR_12: adding a CFI who is already booked at an overlapping time is rejected (409)
- `tests/scheduling.test.js` — FR_12: a CFI whose other booking only touches end-to-start is available
- `tests/scheduling.test.js` — FR_12: the CFI list for a period marks which CFIs are available
- `tests/scheduling.test.js` — FR_12: adding a user who is not a CFI returns 400; adding a CFI to someone else's booking returns 403
- `tests/scheduling.test.js` — FR_12: the CFI can see the booking in their own bookings list

### FR_13 — Upload PDF/JPG/PNG up to 10 MB

- `tests/eligibility.test.js` — FR_13: a pilot can upload a PDF file
- `tests/eligibility.test.js` — FR_13: a pilot can upload a JPG file
- `tests/eligibility.test.js` — FR_13: a pilot can upload a PNG file
- `tests/eligibility.test.js` — FR_13: a pilot can upload a certificate, a medical and an endorsement
- `tests/eligibility.test.js` — FR_13: a file of exactly 10 MB is accepted
- `tests/eligibility.test.js` — FR_13: a file over 10 MB is rejected (400 or 413) and nothing is stored
- `tests/eligibility.test.js` — FR_13: a .exe file is rejected with 400
- `tests/eligibility.test.js` — FR_13: a .docx file is rejected with 400
- `tests/eligibility.test.js` — FR_13: a .gif file is rejected with 400
- `tests/eligibility.test.js` — FR_13: a .exe renamed to .pdf with a wrong MIME type file is rejected with 400
- `tests/eligibility.test.js` — FR_13: a missing file, an unknown document type, or an endorsement without its type returns 400

### FR_14 — Endorsement counts only after CFI approval

- `tests/eligibility.test.js` — FR_14: a newly uploaded endorsement has status Pending and does not count toward eligibility
- `tests/eligibility.test.js` — FR_14: a CFI sees pending endorsements and can open the uploaded file
- `tests/eligibility.test.js` — FR_14: CFI approval with a CFI certificate number sets Approved and the endorsement then counts
- `tests/eligibility.test.js` — FR_14: approval without a CFI certificate number returns 400 and the endorsement stays Pending
- `tests/eligibility.test.js` — FR_14: a Renter, a Mechanic or an Administrator cannot approve an endorsement (403)
- `tests/eligibility.test.js` — FR_14: a CFI can reject an upload; a rejected endorsement does not count

### FR_15 — Expiration date per currency item

- `tests/eligibility.test.js` — FR_15: medical stores an expiration date that is returned on the credentials page
- `tests/eligibility.test.js` — FR_15: flight review stores an expiration date that is returned on the credentials page
- `tests/eligibility.test.js` — FR_15: 90-day takeoffs and landings stores an expiration date that is returned on the credentials page
- `tests/eligibility.test.js` — FR_15: a medical, flight review or 90-day landings upload without an expiration date returns 400
- `tests/eligibility.test.js` — FR_15: the credentials page labels items Current, Due soon, Expired and Not on file
- `tests/eligibility.test.js` — FR_15: a newer upload replaces the stored expiration date

### FR_16 — Block ineligible bookings

- `tests/eligibility.test.js` — FR_16: booking an aircraft that requires a complex endorsement without an approved one is blocked
- `tests/eligibility.test.js` — FR_16: a PENDING complex endorsement still blocks
- `tests/eligibility.test.js` — FR_16: booking an aircraft that requires a high-performance endorsement without an approved one is blocked
- `tests/eligibility.test.js` — FR_16: a PENDING high-performance endorsement still blocks
- `tests/eligibility.test.js` — FR_16: booking an aircraft that requires a tailwheel endorsement without an approved one is blocked
- `tests/eligibility.test.js` — FR_16: a PENDING tailwheel endorsement still blocks
- `tests/eligibility.test.js` — FR_16: booking with an expired medical is blocked
- `tests/eligibility.test.js` — FR_16: booking with no medical on file is blocked
- `tests/eligibility.test.js` — FR_16: booking with an expired flight review is blocked
- `tests/eligibility.test.js` — FR_16: booking with no flight review on file is blocked
- `tests/eligibility.test.js` — FR_16: booking with an expired 90-day landings is blocked
- `tests/eligibility.test.js` — FR_16: booking with no 90-day landings on file is blocked
- `tests/eligibility.test.js` — FR_16: a currency item that expires before the booked flight blocks that booking
- `tests/eligibility.test.js` — FR_16: a pilot with all approved endorsements and current items can book (allowed)
- `tests/eligibility.test.js` — FR_16: having one endorsement does not satisfy a different required endorsement
- `tests/eligibility.test.js` — FR_16: every failed rule is listed when several apply
- `tests/eligibility.test.js` — FR_16: an ineligible pilot cannot be placed on standby either
- `tests/eligibility.test.js` — FR_16: the eligibility check for the booking panel lists each check and the overall result

### FR_17 — Show reason and regulation when blocked

- `tests/eligibility.test.js` — FR_17: a booking blocked for missing endorsement states what, why, the regulation and the next step
- `tests/eligibility.test.js` — FR_17: a booking blocked for expired medical states what, why, the regulation and the next step
- `tests/eligibility.test.js` — FR_17: a booking blocked for expired flight review states what, why, the regulation and the next step
- `tests/eligibility.test.js` — FR_17: a booking blocked for expired 90-day landings states what, why, the regulation and the next step
- `tests/eligibility.test.js` — FR_17: a booking blocked for grounded aircraft states what, why, the regulation and the next step
- `tests/eligibility.test.js` — FR_17: a booking blocked for overdue annual inspection states what, why, the regulation and the next step
- `tests/eligibility.test.js` — FR_17: a booking blocked for 100-hour inspection reached states what, why, the regulation and the next step
- `tests/eligibility.test.js` — FR_17: a slot conflict explains what was blocked and what the user can do next (no regulation)

### FR_18 — Email 30 days before currency expires

- `tests/eligibility.test.js` — FR_18: runDailyJobs emails the pilot exactly 30 days before expiry (not at 31, and not twice)
- `tests/eligibility.test.js` — FR_18: each currency item (medical, flight review, 90-day landings) gets its own reminder
- `tests/eligibility.test.js` — FR_18: a reminder that was missed (e.g. server down) is still sent once while under 30 days
- `tests/eligibility.test.js` — FR_18: daily jobs also run when a user logs in
- `tests/eligibility.test.js` — FR_18: no reminder is sent for items expiring later than 30 days or for endorsements (they do not expire)

### FR_19 — Only a Mechanic grounds / returns to service

- `tests/airworthiness.test.js` — FR_19: a Mechanic can ground an aircraft and return it to service
- `tests/airworthiness.test.js` — FR_19: grounding requires a reason (400)
- `tests/airworthiness.test.js` — FR_19: a Renter Pilot cannot ground an aircraft or return it to service (403)
- `tests/airworthiness.test.js` — FR_19: a CFI cannot ground an aircraft or return it to service (403)
- `tests/airworthiness.test.js` — FR_19: a Administrator cannot ground an aircraft or return it to service (403)
- `tests/airworthiness.test.js` — FR_19 / QR_01: a grounded aircraft cannot be booked (blocked, 14 CFR 91.409)
- `tests/airworthiness.test.js` — FR_19: an aircraft returned to service can be booked again

### FR_20 — Automatic grounding (annual, 100-hour)

- `tests/airworthiness.test.js` — FR_20: when the clock passes the annual due date the aircraft shows Grounded and cannot be booked, with no human action
- `tests/airworthiness.test.js` — FR_20: a booking for a flight after the annual due date is blocked even while the aircraft is airworthy today
- `tests/airworthiness.test.js` — FR_20: when current Hobbs minus last 100-hour Hobbs reaches 100 the aircraft is grounded automatically
- `tests/airworthiness.test.js` — FR_20: exactly 100.0 hours since the last 100-hour inspection is already "reached"
- `tests/airworthiness.test.js` — FR_20: returning to service does not override an overdue inspection; recording the new inspection does

### FR_21 — Ending Hobbs required to close

- `tests/airworthiness.test.js` — FR_21: closing a booking without an ending Hobbs returns 400
- `tests/airworthiness.test.js` — FR_21: an ending Hobbs below the aircraft's current Hobbs returns 400 (a Hobbs meter never counts down)
- `tests/airworthiness.test.js` — FR_21: closing with a valid ending Hobbs closes the booking and updates the aircraft's current Hobbs
- `tests/airworthiness.test.js` — FR_21: an ending Hobbs equal to the current Hobbs is accepted (0.0 hours)
- `tests/airworthiness.test.js` — FR_21: only the booking's pilot can close it (403); a booking that has not started cannot be closed (400); closing twice returns 400
- `tests/airworthiness.test.js` — FR_21 / FR_26: two flights closed out of order: each renter enters their true Hobbs readings and is charged only for their own hours *(Phase 4, bug B-1)*
- `tests/airworthiness.test.js` — FR_21: readings that overlap a neighbouring closed flight, or a starting Hobbs above the ending Hobbs, are refused (400); true readings are accepted *(Phase 4, bug B-1)*

### FR_22 — Report a squawk

- `tests/airworthiness.test.js` — FR_22: a renter can report a squawk and it appears as an open squawk on the aircraft detail
- `tests/airworthiness.test.js` — FR_22: an empty squawk description returns 400; an unknown aircraft returns 404
- `tests/airworthiness.test.js` — FR_22: Mechanics see all open squawks across the fleet; renters cannot use the staff list (403)

### FR_23 — Email the Mechanic on a squawk

- `tests/airworthiness.test.js` — FR_23: reporting a squawk writes an outbox email to every Mechanic (and nobody else)

### FR_24 — Notify renters with future bookings when grounded

- `tests/airworthiness.test.js` — FR_24: manual grounding notifies every renter with a FUTURE booking and not renters with only past bookings
- `tests/airworthiness.test.js` — FR_24: automatic grounding (annual passed) notifies renters with future bookings exactly once
- `tests/airworthiness.test.js` — FR_24: automatic grounding after a flight reaches the 100-hour limit notifies renters with future bookings exactly once
- `tests/airworthiness.test.js` — FR_24: future bookings are kept (not cancelled) when the aircraft is grounded

### FR_25 — Admin manages aircraft and rates

- `tests/admin-billing.test.js` — FR_25: an Administrator can add an aircraft and it appears in the fleet with its details
- `tests/admin-billing.test.js` — FR_25: an Administrator can edit an aircraft, including its hourly rate and required endorsements
- `tests/admin-billing.test.js` — FR_25: a newly required endorsement is enforced on the next booking
- `tests/admin-billing.test.js` — FR_25: an Administrator can remove an aircraft; it disappears from the fleet and cannot be booked
- `tests/admin-billing.test.js` — FR_25: an aircraft with future bookings cannot be removed (409) until they are cancelled
- `tests/admin-billing.test.js` — FR_25: invalid aircraft data returns 400; a duplicate tail number returns 409
- `tests/admin-billing.test.js` — FR_25: an aircraft added without inspection data is Grounded until inspections are recorded
- `tests/admin-billing.test.js` — FR_25: a Renter Pilot cannot add, edit or remove aircraft (403)
- `tests/admin-billing.test.js` — FR_25: a CFI cannot add, edit or remove aircraft (403)
- `tests/admin-billing.test.js` — FR_25: a Mechanic cannot add, edit or remove aircraft (403)

### FR_26 — Charge = Hobbs hours x rate

- `tests/admin-billing.test.js` — FR_26: closing with start Hobbs 1200.0, end Hobbs 1201.5 and rate $165/hr stores a charge of $247.50
- `tests/admin-billing.test.js` — FR_26: the charge is rounded to the nearest cent (1.3 h x $155 = $201.50)
- `tests/admin-billing.test.js` — FR_26: the charge uses the aircraft's hourly rate at the time the booking is closed
- `tests/airworthiness.test.js` — FR_21 / FR_26: two flights closed out of order: each renter enters their true Hobbs readings and is charged only for their own hours *(Phase 4, bug B-1)*
- `tests/airworthiness.test.js` — FR_26: while an earlier flight on the aircraft is still open, closing a later flight without its starting Hobbs is refused (400), so nobody is charged for another renter's hours *(Phase 4, bug B-1)*

### QR_01 — Safety: regulatory compliance of bookings

- `tests/airworthiness.test.js` — FR_19 / QR_01: a grounded aircraft cannot be booked (blocked, 14 CFR 91.409)
- `tests/qr01-safety.test.js` — QR_01: 100% of at least 50 invalid booking requests are blocked (every Part 61 and Part 91 rule, and combinations)
- `tests/qr01-safety.test.js` — QR_01: 100% of 50 valid booking requests are accepted
- `tests/qr01-safety.test.js` — QR_01: after a Mechanic grounds an aircraft the next booking request is blocked immediately (well within 60 seconds)
- `tests/qr01-safety.test.js` — QR_01: an automatically grounded aircraft is unbookable the moment its annual passes (no daily job needed)
- `tests/qr01-safety.test.js` — QR_01: an aircraft that reaches 100 hours when a flight is closed is unbookable immediately

### QR_02 — Reliability: conflict-free scheduling

- `tests/qr02-reliability.test.js` — QR_02: 100 parallel requests for the same aircraft and slot -> exactly 1 confirmed, 99 offered standby; 10 rounds, 0 overlaps, each round under 1 second
- `tests/qr02-reliability.test.js` — QR_02: 100 parallel requests that accept standby -> exactly 1 confirmed and 99 standby requests stored
- `tests/qr02-reliability.test.js` — QR_02: 100 parallel requests with partly overlapping times still never store an overlap
- `tests/qr02-reliability.test.js` — QR_02: 100 parallel 5-minute holds on the same slot -> exactly 1 hold is granted
- `tests/qr02-reliability.test.js` — QR_02: a maintenance block that overlaps a confirmed booking is refused (409)

### QR_03 — Usability: fast and simple booking

- `tests/e2e/qr03.spec.js` [desktop 1280x800] — QR_03: a logged-in renter reaches the Confirm Booking button in 5 or fewer clicks/taps (measured: 3)
- `tests/e2e/qr03.spec.js` [phone 360x740] — QR_03: a logged-in renter reaches the Confirm Booking button in 5 or fewer clicks/taps (measured: 3)
- Manual (not automated, D-14): 10-pilot usability test in under 3 minutes; 1-month survey.


## Browser tests (Playwright, Phase 3)

All 44 pass (`npm run test:e2e`, Phase 4 clean run). The `desktop` project (1280×800) runs every test; the `phone` project (360×740, touch) runs the QR_03 click count.

| Requirement(s) | Test file — test |
|---|---|
| FR_01, Table 1 | `login-menus.spec.js` — Table 1: Renter Pilot / CFI / Mechanic / Administrator logs in and the menu is exactly as in Table 1 (4 tests) |
| FR_01 | `login-menus.spec.js` — the login page lists the demo accounts and a click fills in the login form |
| FR_01 | `login-menus.spec.js` — a wrong password shows what failed and what to do next |
| FR_01 | `login-menus.spec.js` — a page opened without logging in sends the user to the login page; Log out ends the session |
| FR_02 | `staff.spec.js` — an Administrator creates a Renter Pilot (exactly four roles to choose from); the new user can log in |
| FR_03, 3.1 | `status-labels.spec.js` — the fleet list shows Airworthy in green and Grounded in red, as text and colour |
| FR_04, FR_05, 3.1 | `status-labels.spec.js` — the aircraft details page labels every maintenance item with text and colour |
| FR_05 | `staff.spec.js` — a Mechanic records inspection due dates and the last 100-hour Hobbs with pickers |
| FR_06 | `staff.spec.js` — logbook scans are listed and uploaded on the Maintenance page; renters do not see them |
| FR_07, FR_08, FR_10, FR_12, FR_16 | `booking.spec.js` — full booking flow: pick a slot, eligibility check, 5-minute hold, add a CFI, confirm |
| FR_07, FR_09 | `staff.spec.js` — a Mechanic adds a maintenance block (30-minute pickers) and renters cannot select it |
| FR_09, QR_01 | `booking.spec.js` — a grounded aircraft and a maintenance block cannot be selected on the schedule |
| FR_09, FR_10, FR_11, QR_02 | `standby.spec.js` — two renters at once: Pat books, Jordan takes standby, Pat cancels and Jordan is confirmed automatically |
| FR_12 | `staff.spec.js` — a CFI sees the bookings a renter added them to under My Bookings |
| FR_13, FR_14 | `credentials.spec.js` — a pilot uploads an endorsement; it shows Pending CFI review and does not count yet |
| FR_13 | `credentials.spec.js` — a file over 10 MB or of the wrong type is refused with the reason and what to do next |
| FR_15 | `credentials.spec.js` — uploading a medical with an expiration date updates the expiration shown |
| FR_14, FR_15, 3.1 | `status-labels.spec.js` — credentials show Pending in amber and Expired in red, as text and colour |
| FR_14, FR_16 | `staff.spec.js` — a CFI approves a pending endorsement with a certificate number; then the renter can book |
| FR_14 | `staff.spec.js` — a CFI can reject an upload with a note |
| FR_16, FR_17 | `booking.spec.js` — a blocked booking shows what, why with the regulation (14 CFR 61.31), and what to do next |
| FR_16, FR_17 | `booking.spec.js` — an expired medical blocks every aircraft with 14 CFR 61.23 and a next step |
| FR_18 | `demo.spec.js` — +1 day sends Taylor's 30-day flight review reminder, shown in the Outbox |
| FR_19, FR_24, QR_01 | `staff.spec.js` — a Mechanic grounds an aircraft (renters notified, it cannot be booked) and returns it to service |
| FR_19 | `staff.spec.js` — an Administrator can add maintenance blocks but has no Ground / Return to service controls |
| FR_20, FR_24 | `demo.spec.js` — after +3 days N77001's annual has passed, it is grounded and Pat is notified |
| FR_22, FR_23 | `demo.spec.js` — a squawk reported by a renter appears in the Outbox as an email to the mechanic |
| FR_22, FR_23 | `staff.spec.js` — the Squawks page lists every open squawk across the fleet |
| FR_25 | `staff.spec.js` — an Administrator adds, edits (rate, endorsements) and removes an aircraft |
| FR_21, FR_26 and all of the above | `demo-script.spec.js` — DEMO_PLAN §3 steps 1–4 and 6 end to end (Jordan closes his past flight: 1.5 h × $150 = $225.00) |
| Persistence | `demo-script.spec.js` — DEMO_PLAN §3 step 5: bookings (and the login) are still there after the server is stopped and started again |
| QR_03 | `qr03.spec.js` — Confirm Booking reached in 3 clicks/taps on desktop and 3 on phone (limit 5) |
| 3.1 Screen format | `responsive.spec.js` — no horizontal page scroll at 360 px and 1920 px (renter pages; CFI, Mechanic and Admin pages at 360 px); two-column pages stack at 360 px and sit side by side at 1920 px (5 tests) |
| Table 1 | `staff.spec.js` — pages outside a role's menu explain that they are not available |
| Demo tools | `demo.spec.js` — footer links and simulated date; Run daily jobs now and Reset demo data |
