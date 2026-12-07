# REQUIREMENTS_STATUS.md

Traceability from each requirement in the Aero Requirements Specification v1.0 to its tests.

**Phase 3 (user interface built):** every requirement now has its screens in `public/` (spec Section 3.1, Table 1, Figures 1–3) on top of the Phase 2 API. A requirement is marked **Met** only because all of its API tests listed below pass; the browser tests (last section) show the same behaviour through the pages. No API test was changed in Phase 3.

Test runs (Phase 3 final):
- `npm test` (vitest, API): **188 tests in 8 files, 188 passing, 0 failing.**
- `npm run test:e2e` (Playwright, Chromium): **44 tests in 10 files, 44 passing, 0 failing** (3 runs in a row).
History: Phase 1 = 0 / 188 API passing (501 stubs); Phase 3 step 1 = 0 / 21 browser tests passing (no pages yet).

Notes on what "Met" covers:
- Spec Section 3.1 UI rules are checked in the browser: menus by role (Table 1), status as text plus colour, error messages with what / why + regulation / what next, a confirmation after every action, 30-minute drop-downs and date pickers, no horizontal page scroll from 360 px to 1920 px, two-column pages stacking on a phone.
- The live demo script of KIT DEMO_PLAN.md §3 runs end to end in `tests/e2e/demo-script.spec.js`, including stopping and restarting the server.
- QR_01 and QR_02 were also verified beyond the suite: QR_02 with 8 separate processes on one database file (DECISIONS.md D-85), and with SQLite triggers that refuse to store an overlap.
- Demo data (`npm run seed`), the Demo tools API and the Demo tools / Outbox pages are a development aid from KIT DEMO_PLAN.md, not a requirement.

## Summary

| Req | Requirement | Status | Tests | Test file(s) | Code |
|---|---|---|---|---|---|
| FR_01 | Log in with email and password | Met | 8 | `tests/accounts.test.js` | `src/routes/auth.js` |
| FR_02 | Only an Administrator creates accounts; one of four roles | Met | 18 | `tests/accounts.test.js` | `src/routes/users.js`, `src/services/users.js` |
| FR_03 | Fleet list (tail, make/model, rate, status) | Met | 4 | `tests/fleet.test.js` | `src/routes/aircraft.js`, `src/services/aircraft.js` |
| FR_04 | Aircraft specifications on one page | Met | 3 | `tests/fleet.test.js` | `src/routes/aircraft.js`, `src/services/aircraft.js` |
| FR_05 | Maintenance summary for renters | Met | 5 | `tests/fleet.test.js` | `src/routes/aircraft.js`, `src/services/aircraft.js` |
| FR_06 | Full logbook scans for Mechanics/Admins only | Met | 4 | `tests/fleet.test.js` | `src/routes/aircraft.js`, `src/util/upload.js` |
| FR_07 | Day and week calendar | Met | 5 | `tests/scheduling.test.js` | `src/services/schedule.js`, `src/routes/aircraft.js` |
| FR_08 | Book in 30-minute increments | Met | 10 | `tests/scheduling.test.js` | `src/services/bookings.js` (`createBooking`, `parseSlot`) |
| FR_09 | No overlapping confirmed bookings; standby | Met | 11 | `tests/scheduling.test.js` | `src/services/bookings.js` (`slotConflicts`, `cancelBooking`) |
| FR_10 | 5-minute hold | Met | 6 | `tests/scheduling.test.js` | `src/services/bookings.js` (`createHold`), `src/routes/bookings.js` |
| FR_11 | Cancel own future booking | Met | 5 | `tests/scheduling.test.js` | `src/services/bookings.js` (`cancelBooking`) |
| FR_12 | Add an available CFI | Met | 7 | `tests/scheduling.test.js` | `src/services/bookings.js` (`addCfi`, `cfiBusy`), `src/routes/users.js` |
| FR_13 | Upload PDF/JPG/PNG up to 10 MB | Met | 11 | `tests/eligibility.test.js` | `src/routes/credentials.js`, `src/util/upload.js` |
| FR_14 | Endorsement counts only after CFI approval | Met | 6 | `tests/eligibility.test.js` | `src/routes/credentials.js`, `src/services/eligibility.js` |
| FR_15 | Expiration date per currency item | Met | 6 | `tests/eligibility.test.js` | `src/routes/credentials.js`, `src/services/eligibility.js` |
| FR_16 | Block ineligible bookings | Met | 18 | `tests/eligibility.test.js` | `src/services/eligibility.js`, `src/services/bookings.js` |
| FR_17 | Show reason and regulation when blocked | Met | 8 | `tests/eligibility.test.js` | `src/services/eligibility.js` (`blockedBody`), `src/routes/bookings.js` |
| FR_18 | Email 30 days before currency expires | Met | 5 | `tests/eligibility.test.js` | `src/services/notify.js` (`sendCurrencyReminders`), `src/jobs/daily.js` |
| FR_19 | Only a Mechanic grounds / returns to service | Met | 7 | `tests/airworthiness.test.js` | `src/routes/aircraft.js` (ground, return-to-service) |
| FR_20 | Automatic grounding (annual, 100-hour) | Met | 5 | `tests/airworthiness.test.js` | `src/services/aircraft.js` (`airworthiness`), `src/services/notify.js` (`syncAutoGrounding`) |
| FR_21 | Ending Hobbs required to close | Met | 5 | `tests/airworthiness.test.js` | `src/services/bookings.js` (`closeBooking`) |
| FR_22 | Report a squawk | Met | 3 | `tests/airworthiness.test.js` | `src/routes/aircraft.js` (squawks) |
| FR_23 | Email the Mechanic on a squawk | Met | 1 | `tests/airworthiness.test.js` | `src/services/notify.js` (`notifyMechanics`) |
| FR_24 | Notify renters with future bookings when grounded | Met | 4 | `tests/airworthiness.test.js` | `src/services/notify.js` (`notifyGrounded`, `syncAutoGrounding`) |
| FR_25 | Admin manages aircraft and rates | Met | 10 | `tests/admin-billing.test.js` | `src/routes/aircraft.js` |
| FR_26 | Charge = Hobbs hours x rate | Met | 3 | `tests/admin-billing.test.js` | `src/services/bookings.js` (`closeBooking`) |
| QR_01 | Safety: regulatory compliance of bookings | Met | 6 | `tests/airworthiness.test.js`, `tests/qr01-safety.test.js` | `src/services/eligibility.js`, `src/services/aircraft.js`, `src/services/bookings.js` |
| QR_02 | Reliability: conflict-free scheduling | Met | 5 | `tests/qr02-reliability.test.js` | `src/services/bookings.js` (`BEGIN IMMEDIATE` transactions), `src/db/schema.sql` (qr02 triggers) |
| QR_03 | Usability: fast and simple booking | Partial — click-count criterion **Met** (Playwright: 3 clicks/taps on desktop and phone, limit 5); usability test and survey are manual (D-14) | 2 (e2e) | `tests/e2e/qr03.spec.js` | `public/schedule.html`, `public/js/schedule.js` |

Requirements still not fully met: **QR_03** (Partial). Its click-count criterion (≤ 5 clicks to Confirm Booking on desktop and phone) passes in Playwright (3 on each); the 10-pilot usability test and the 1-month survey are manual (DECISIONS.md D-14). QR_02's "0 double bookings in the first 3 months of operation" also cannot be automated; its load-test criterion is covered.

## Tests by requirement

All tests listed below pass (Phase 2 final run).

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

All pass (`npm run test:e2e`). The `desktop` project (1280×800) runs every test; the `phone` project (360×740, touch) runs the QR_03 click count.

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
