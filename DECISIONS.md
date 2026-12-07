# DECISIONS.md — interpretations of the Aero specification

Every assumption or interpretation made while building Aero, for the project report.
Interpretations already fixed by the team (KIT `AGENTS.md` §6) are applied and are not
repeated here unless the tests needed more detail. Entries marked **Finding** are places
where the spec is unclear or contradicts itself, its mock-ups, or the owner interview.

Format: **D-nn — requirement(s)**: what was unclear → what we decided (tests).

## Phase 1 (tests first)

### Spec findings: unclear or contradictory

- **D-01 — FR_16, Figure 1, DP5 (Finding).** The booking mock-up shows "90-day landings: 1 of 3
  – no passengers" as a warning, but FR_16 blocks any expired currency item. DP5 / 14 CFR
  61.57 only restricts carrying passengers, so blocking every booking is stricter than the
  regulation. → The team's decision: FR_16 wins; expired (or missing) 90-day landings block the
  booking with 14 CFR 61.57. (`eligibility.test.js` FR_16 "expired 90-day landings", QR_01.)
- **D-02 — FR_14 vs Section 2.1 and Appendix A Q4/Q12 (Finding).** FR_14 says an endorsement
  counts after "a CFI approves it and enters a CFI certificate number". Section 2.1 says the
  Admin view can "verify endorsements" and the owner (Q4, Q12) says club owners/admins verify
  uploads. → Only users with role CFI can approve or reject; Administrators get 403, because
  they may not hold a CFI certificate number. (FR_14 "Renter, Mechanic or Administrator cannot approve".)
- **D-03 — FR_15, SR3, QR_01 (Finding).** SR3 and QR_01 speak of "CFI-approved" credentials,
  but FR_14 only requires CFI approval for *endorsements*. Nothing says who confirms a medical,
  flight-review or 90-day-landings date. → A pilot's upload of one of these documents sets its
  expiration date immediately (assumption AS1: pilots upload true copies); only endorsements
  need CFI approval. The team may want to revisit this.
- **D-04 — FR_19 and FR_14 vs Appendix A Q12 (Finding).** The owner said admins "can do
  anything any other user can do", but FR_19 says "only a Mechanic" grounds/returns aircraft.
  → FR_19 wins: Administrators get 403 on ground/return-to-service. Likewise only Renter
  Pilots create bookings (FR_08 "allow a renter to book"); Mechanics and Administrators get
  403. (FR_19 "Administrator cannot ground", FR_08 "only Renter Pilots create bookings".)
- **D-05 — FR_06 vs Appendix A Q7 (Finding).** The owner wants renters to "easily view the
  maintenance logs" with only ownership documents staff-only, but FR_06 makes full scanned
  logbook pages staff-only. → FR_06 wins: Renters and CFIs see only the FR_05 summary.
- **D-06 — FR_20 vs Figure 2 and DP2 (Finding).** FR_20 grounds automatically only for the
  annual and 100-hour inspections, while the mock-up says "Aircraft is automatically grounded
  when any item reaches 0 remaining" and also lists ELT (91.207), transponder (91.413) and
  pitot-static (91.411). → Only annual and 100-hour ground the aircraft (FR_20). Other items
  show status "Overdue" in the summary but do not ground it. (FR_05 "Due soon / Overdue".)
- **D-07 — FR_22 (Finding: gap).** No requirement lets anyone close or clear a squawk
  (Appendix A Q8 asks "who is allowed to clear a squawk" but no FR answers it). → Squawks are
  stored with status Open; closing squawks is not built in v1 (AGENTS §8: no features the spec
  does not ask for). Mechanics can list them (`GET /api/squawks`, Table 1 "Squawks" menu).
- **D-08 — FR_09 (Finding).** "It shall not confirm a booking that overlaps a confirmed booking
  or maintenance block … Instead, it shall offer a standby booking, which is confirmed … if the
  confirmed booking is canceled." A standby on a maintenance block can never be confirmed by a
  cancellation. → Standby is offered (`standbyOffered: true`) only when the conflict is with
  confirmed bookings. Maintenance blocks and other users' holds return 409 without a standby
  offer. (FR_09 "overlaps a maintenance block", FR_10 tests.)
- **D-09 — FR_12 vs Section 2.1/2.2 (Finding).** The CFI view mentions "accept/decline student
  instruction requests" and "adjusting availability", but FR_12 only says a renter can add a CFI
  "who is available". → A CFI is available when they have no overlapping confirmed booking (as
  CFI or as pilot). No CFI accept/decline step and no CFI availability calendar in v1.
- **D-10 — Payment (Finding).** Section 2.1/2.6 and Appendix A Q16 call payment crucial, but no
  FR requires it. → Not built (AGENTS §5). FR_26 only calculates and stores the charge.
- **D-11 — Plane Owner (Finding).** Section 2.1/2.2 describe a Plane Owner user with no FR and
  not in FR_02. → Not built (team decision, AGENTS §6). Creating a "Plane Owner" account → 400.
- **D-12 — Appendix A Q3, Q9, Q11, Q14 (Finding: not in FRs).** Seaplane type ratings, booking
  horizon (~1 year) and maximum length (~3 weeks), the overnight minimum charge, wet-rate fuel
  reimbursement, weather notifications, and text-message notifications are mentioned by the
  owner but are in no FR. → Not built and not enforced.
- **D-13 — FR_23 (Finding: wording).** "Email the Mechanic" is singular; there can be several
  Mechanic accounts. → Every user with role Mechanic gets the email. (FR_23 test.)
- **D-14 — QR_02 second fit criterion and QR_03 (Finding: not testable here).** "0 double
  bookings in the first 3 months of operation" and the 10-pilot usability test / 1-month survey
  need real operation and real users. → Not automated. QR_03's click count is a Phase 3
  Playwright test; the manual usability test is for the team.
- **D-15 — AS8, Section 2.6.** An external email service is a dependency, but the project must
  run with no external services. → Every email is written to the `outbox` table (AGENTS §5)
  with the requirement ID, and shown on the Demo tools page.

### Interpretations made to write the tests

#### Dates, times and API shape
- **D-20 — FR_07, FR_08, FR_10.** Times are **local** strings `YYYY-MM-DDTHH:MM` (no time
  zone), stored as text so they compare correctly in SQL. Tests build times with local `Date`
  objects, so they pass in any time zone (the team uses PST; CI may use UTC). The test clock
  starts Monday 2027-02-01 08:00, far from DST changes.
- **D-21 — FR_05, FR_15, FR_16, FR_20.** A due/expiration date is valid **through the end of
  that day**; it has passed from 00:00 the next day. `daysRemaining` = due date − today in
  calendar days.
- **D-22 — FR_17, spec 3.1.** A booking blocked by a pilot or aircraft rule returns **422**; a
  slot conflict returns **409**. Both use one "blocked" body: `error` (names the tail number
  and, for 422, cites a regulation), `reasons[]` (`code`, `message`, `regulation`, `item`) listing
  **every** failed rule, and `nextStep`. Regulation strings are `"14 CFR 61.31"` etc.; tests
  accept a paragraph suffix (e.g. `61.31(f)` as in the mock-up). Slot conflicts have
  `regulation: null`. See `docs/API.md`.
- **D-23 — FR_02.** Role values are exactly `"Renter Pilot"`, `"CFI"`, `"Mechanic"`,
  `"Administrator"`. Lower-case aliases, empty strings, arrays and unknown roles → 400.
  Emails are unique and case-insensitive (duplicate → 409).
- **D-24 — FR_01.** Wrong password and unknown email both return 401 with the same message
  (no account enumeration). All other `/api` routes return 401 when not logged in; unknown
  routes return 401 before 404, so a self-sign-up path answers 401 or 404.

#### Scheduling
- **D-30 — FR_07.** The week view is Monday 00:00 to the next Monday 00:00. The calendar shows
  confirmed and closed bookings and maintenance blocks; cancelled bookings and standby
  requests are not shown. `GET /api/schedule` returns every aircraft for the booking grid.
- **D-31 — FR_08.** A start time earlier than now → 400 (start equal to now is allowed). Only
  minutes :00 and :30 are accepted. No minimum/maximum length (D-12).
- **D-32 — FR_09.** A standby request is stored only if the pilot is eligible at request time
  (an ineligible pilot is blocked with 422, same as a booking). If the requested slot is free,
  a `standby: true` request is simply confirmed. On cancellation, overlapping standby requests
  are tried in `requested_at` order (then id); each is re-checked for eligibility,
  airworthiness and overlap; a request that fails stays `standby` (it is skipped, not deleted).
- **D-33 — FR_10.** A hold is created by `POST /api/holds`; it is active while `now <= expiresAt`
  (expired when `now > expires_at`, AGENTS §5). Holds do not check pilot eligibility (the booking
  does). A user's own hold never blocks that user, and booking the slot releases it. A user has
  at most one active hold (a new hold releases the old one). Holds on a booked slot, a
  maintenance block or a grounded aircraft are refused. Tests check 4:59 (held) and 5:01 (free).
- **D-34 — FR_11.** "Future booking" = `now < start`. A booking that has started cannot be
  cancelled (400). A renter may also withdraw their own standby request. No cancellation
  policy (Q9) is enforced.
- **D-35 — FR_12.** The CFI can be chosen when booking or added later. A busy CFI → 409
  `CFI_UNAVAILABLE`, and nothing is stored. Bookings where the user is the CFI appear in that
  CFI's "My Bookings" with `myRole: "cfi"`.
- **D-36 — QR_02, FR_09.** A Mechanic/Admin maintenance block that overlaps a confirmed
  booking is refused (409), because QR_02 forbids storing an overlapping booking and block.

#### Eligibility
- **D-40 — FR_16 (safety interpretation).** Date-based rules are checked against the **flight**,
  not only today: a currency item or annual inspection that expires before the booking ends
  blocks that booking (codes `MEDICAL`, … `ANNUAL_OVERDUE`). The 100-hour rule and manual
  grounding use the current state (future Hobbs time is unknown). Rationale: QR_01 says never
  confirm a booking for a pilot who lacks a current credential. (FR_16 "expires before the
  booked flight", FR_20 "after the annual due date", QR_01 scenarios.)
- **D-41 — FR_16.** A currency item that is not on file counts as not current and blocks
  ("Not on file", spec 3.1 Output colours). A Pending or Rejected endorsement does not count.
- **D-42 — FR_13.** Allowed files: extension `.pdf/.jpg/.jpeg/.png` **and** MIME type
  `application/pdf`, `image/jpeg`, `image/png`. 10 MB = 10,485,760 bytes; exactly 10 MB is
  accepted; larger → 400 or 413. Upload types are `certificate`, `medical`, `endorsement`
  (FR_13) plus `flight_review` and `landings_90_day` so FR_15 dates can be supplied. Renter
  Pilots and CFIs may upload. The owner, any CFI and Administrators can open a document; other
  renters cannot.
- **D-43 — FR_15.** A medical, flight-review or 90-day-landings upload must include
  `expiresOn` (400 otherwise). A newer upload replaces the stored date. Labels: Current, Due
  soon (≤ 30 days), Expired, Not on file.
- **D-44 — FR_18.** "30 days before" = a reminder is sent when 0 < (expiration − today) ≤ 30
  days and none was sent yet for that user + item + expiration date. So it goes out on day 30,
  and a reminder missed because the job did not run is still sent once. Endorsements do not
  expire, so they get no reminder. `runDailyJobs()` also runs on every login (AGENTS §5).

#### Airworthiness and billing
- **D-50 — FR_19.** Grounding requires a non-blank reason (shown as `statusReason`). Returning
  to service clears only the manual grounding; an overdue annual/100-hour keeps the aircraft
  Grounded until a Mechanic records the new inspection.
- **D-51 — FR_20.** 100-hour limit reached when current Hobbs − last 100-hour Hobbs ≥ 100.0.
  An aircraft with no annual date or no last-100-hour Hobbs on record is Grounded ("not
  recorded") until a Mechanic enters them. Maintenance "Due soon" = ≤ 30 days or ≤ 10.0 hours
  (the mock-up shows 8.4 hours as DUE SOON).
- **D-52 — FR_05.** Mechanics (and Administrators) enter inspection dates and the last
  100-hour Hobbs; a last-100-hour Hobbs above the current Hobbs is rejected (400). The current
  Hobbs changes only when a flight is closed (or when an Administrator creates the aircraft).
- **D-53 — FR_21.** Only the booking's pilot closes it, only after it has started, and only
  once. Starting Hobbs = the aircraft's current Hobbs at closing. Ending Hobbs must be a number
  ≥ the current Hobbs (equal is allowed: 0.0 hours).
- **D-54 — FR_22.** Any logged-in user may report a squawk (FR_22 names renters; the menus give
  Mechanics a Squawks page). Description must not be blank.
- **D-55 — FR_24.** "Future booking" = confirmed or standby booking with `start > now`. Grounding
  does not cancel bookings (the renter decides; not in any FR). Each grounding episode
  notifies each renter once: manual grounding notifies immediately; automatic grounding is
  notified by the close that caused it or by `runDailyJobs()`, never twice
  (`grounding_events` table).
- **D-56 — FR_25.** Removing an aircraft is a soft delete (bookings and charges keep their
  history). An aircraft with a future confirmed/standby booking cannot be removed (409),
  because FR_11 only lets renters cancel their own bookings. Required fields: tail number,
  make/model, hourly rate (≥ 0). Tail numbers are unique, case-insensitive.
- **D-57 — FR_26.** Charge = (ending − starting Hobbs) × the hourly rate **at closing**,
  rounded to the nearest cent, stored as integer cents (`charge_cents`).

#### Test infrastructure
- **D-60 — AGENTS §5.** `createApp` takes an extra optional `uploadDir` so tests can use a
  temporary folder, and exposes `app.locals.db`, `app.locals.clock` and
  `app.locals.runDailyJobs()`.
- **D-61 — Fixtures.** Test fixtures insert users, aircraft, credentials, bookings and blocks
  directly into the database (so they do not depend on unimplemented routes or the demo seed).
  This makes `src/db/schema.sql` part of the test contract. Fixtures hash passwords with bcrypt
  cost 4 for speed; the app must use cost ≥ 10.
- **D-62 — QR_01.** "At least one invalid booking per Part 61 and Part 91 rule in Table 2" is
  covered by 25 scenarios (each endorsement missing/pending/rejected/wrong, each currency item
  expired/missing/expiring before the flight, grounded, annual overdue or expiring before the
  flight, 100-hour reached/exceeded, and combinations), each tried 3 times = 75 invalid
  requests. 50 valid requests use 5 aircraft and 3 pilots, including edge cases (currency and
  annual valid through the flight day, 0.1 hours left before the 100-hour inspection, a
  pending endorsement next to an approved one).
- **D-63 — QR_02.** The load test runs on a real HTTP port with a temporary database file and
  100 logged-in renters. "Offered a standby booking" = HTTP 409 with `standbyOffered: true`.
  The fit criterion says the requests arrive within 1 second; the test also asserts each round
  of 100 parallel requests *completes* within 1 second (TEST_PLAN.md) and logs the time.
- **D-64 — Phase 1 stubs.** Every API route, and every unknown `/api` path, returns 501 in
  Phase 1, and `runDailyJobs()` throws, so every test is red for the right reason. Phase 2
  replaces the catch-all with 401/404.

## Phase 2 (build)

- **D-70 — FR_05.** When a maintenance item (annual, ELT, transponder, pitot-static, last
  100-hour Hobbs) has not been recorded, its summary fields are `null` (API.md) and its
  `status` is `"Not recorded"`, so the page can still show a text label (spec 3.1 Output).
  A missing annual or 100-hour record also grounds the aircraft (D-51).
- **D-71 — FR_25.** Tail numbers are trimmed and stored in upper case (`n12345` → `N12345`),
  matching the case-insensitive uniqueness rule (D-56). A removed (soft-deleted) aircraft
  keeps its tail number, so re-adding the same tail returns 409; the message says it belongs
  to a removed aircraft.
- **D-72 — FR_25, DP8.** An Administrator may correct `currentHobbs` with `PUT /api/aircraft/:id`,
  but never to a lower value (a Hobbs meter never counts down, DP8) → 400. Admin edits to
  inspection fields are recorded as a maintenance update (who/when), like the Mechanic's.
- **D-73 — FR_25.** "Future booking" for the remove check = a confirmed or standby booking
  whose end is after now, so a flight in progress also prevents removal.
- **D-74 — FR_26 (schema).** `bookings` gets one new nullable column, `hourly_rate_cents`, to
  store the rate used when the booking is closed (API.md returns `hourlyRate` = "rate used",
  and the rate can change later, D-57). It is added to `schema.sql`, and `src/db/index.js`
  adds it with `ALTER TABLE` to a database created before it. Test fixtures are unaffected.
- **D-75 — FR_16, FR_17 (build order).** The Group 3 tests for eligibility book through
  `POST /api/bookings`, so the whole create-booking path (input checks, eligibility, CFI and
  slot conflicts, standby, one `BEGIN IMMEDIATE` transaction) was built in Group 3. Group 4
  adds holds, calendars, cancellation with standby promotion and CFI changes.
- **D-76 — FR_16, FR_17.** A blocked booking's `error` lists the message of every failed rule
  (each one names the aircraft or credential and ends with its regulation), so the single
  sentence shown to the user is complete. `nextStep` combines one step per kind of failure.
  An eligibility `check` for a currency item reports its credentials-page `status` (Current,
  Due soon, Expired, Not on file) and `ok: false` also when it expires before the flight ends.
- **D-77 — FR_10, FR_19.** A hold on a grounded aircraft (manual or automatic) returns **422**
  with the airworthiness reasons, because the airworthiness rule is the real reason (API.md
  allows 422 or 409). A hold that conflicts with a booking, block or another hold returns 409
  with the blocked body.
- **D-78 — FR_09.** When standby requests are promoted, a request is also skipped (stays
  `standby`) if its start time has already passed, or if its chosen CFI has meanwhile become
  busy (FR_12). Other renters' active holds do not stop a promotion: the standby request was
  made first. The promoted renter is not emailed, because no FR requires a booking
  confirmation email (Appendix A Q1 asks for one; listed with D-12 as owner wishes not in an FR).
- **D-79 — FR_12.** A CFI can be added (or replaced) on the renter's own `confirmed` or
  `standby` booking that has not ended. The CFI is checked against the booking's whole period.
- **D-80 — FR_07, D-36.** A maintenance block follows the booking time rules: 30-minute steps,
  end after start, and it cannot start in the past. A block may overlap another block.
  Standby requests that overlap a new block are kept; they can only be promoted if the block
  is gone (they never are confirmed on top of a block).
- **D-81 — FR_19, FR_24.** Grounding an aircraft that a Mechanic has already grounded only
  updates the reason; renters are not emailed again (same grounding episode). Each manual
  grounding is recorded in `grounding_events` (cause `manual`), ended by return to service.
- **D-82 — FR_20, FR_24.** Automatic grounding episodes (`annual`, `hundred_hour`) are kept in
  step whenever the aircraft changes: after a flight is closed, after maintenance data or an
  aircraft is edited, and by `runDailyJobs()`. A new episode notifies renters with future
  bookings once; an episode ends when the inspection is recorded. A missing annual or
  100-hour record counts as an episode too (D-51), so an aircraft added without inspection
  data notifies anyone who somehow has a booking on it. `runDailyJobs()` returns
  `groundingNotices` = number of renter emails sent.
- **D-83 — FR_21, FR_26.** `endingHobbs` may be a JSON number or a numeric string (from an HTML
  form); blank, non-numeric and negative values → 400. Hobbs hours are rounded to hundredths
  before multiplying by the rate, so floating-point noise (1234.7 − 1233.4) never changes the
  charge; the charge is then rounded to the nearest cent.
- **D-84 — FR_23, FR_24, FR_18.** Email texts: each names the aircraft or credential, the reason
  or date, the regulation where there is one, and what the user can do next (spec 3.1). The
  FR_24 email says the booking was kept, not cancelled. `GET /api/squawks` leaves out squawks
  of removed aircraft.
- **D-85 — QR_02 (defence in depth).** Besides the `BEGIN IMMEDIATE` transactions (which make
  the QR_02 tests pass), `schema.sql` adds three SQLite triggers that refuse to store an
  overlapping confirmed/closed booking, a standby promoted onto an overlap, or a maintenance
  block over a booking ("The system shall never store …"). If a trigger ever fires, the API
  answers 409 instead of 500. Test fixtures never insert overlaps, so no test changed. The
  transactions were also checked outside the test suite with 8 separate processes (separate
  SQLite connections, one database file) sending 200 requests for one slot, 3 times: exactly 1
  confirmed each time.
- **D-86 — Demo tools and seed (DEMO_PLAN.md, not a requirement).** The seed is built relative to
  the clock's "today". `npm start` seeds when `data/aero.db` does not exist **or has no users**
  (e.g. an empty file). The running app uses real time + `settings.demo_offset_ms` (ignored when
  `NODE_ENV=production`); jumps add 1 hour / 24 hours / 30 × 24 hours. Reset demo data runs
  on the live server (empties every table and `data/uploads`, reseeds at real time, runs the
  daily jobs) and logs the caller out because user ids change. `GET /api/demo/accounts` is the
  only API route besides login that needs no session (login page "Demo accounts", not in
  production). Seeded N55555 is grounded with no future bookings, so no FR_24 email is in the
  seed outbox; the outbox starts empty.

## Phase 3 (user interface)

- **D-90 — Playwright set-up (TEST_PLAN.md "Browser tests").** `npm run test:e2e` starts the app
  with `tests/e2e/start-server.js` on port 3100 (`E2E_PORT` to change it) with a **temporary**
  database and upload folder, so `data/aero.db` is never touched. To allow this, `src/server.js`
  reads two optional environment variables, `AERO_DB_PATH` and `AERO_UPLOAD_DIR` (defaults
  unchanged: `data/aero.db`, `data/uploads`). No API behaviour changed. Every browser test
  first logs in as the admin through the API and calls `POST /api/demo/reset`, so each test
  starts from the DEMO_PLAN.md seed. The tests run one at a time (one shared database). Seed
  dates are relative to today, so tests that book use **tomorrow**, which has the seeded
  bookings and the N24680 maintenance block, whatever time of day the tests run.
- **D-91 — QR_03 click count (Finding: the fit criterion does not say what counts).** Counting
  starts on the first page shown after login ("a logged-in renter") and stops when the
  **Confirm Booking** button is visible and enabled. Each click or tap = 1; choosing from a
  native drop-down = 2 (open + choose); scrolling and typing are not counted (the path needs no
  typing). The measured path goes to **tomorrow** (one "Next day" click), which is the
  worst case: a booking for later today needs one click less. Measured at 1280×800 (mouse)
  and 360×740 (touch), the two viewports in TEST_PLAN.md.
- **D-92 — Playwright browser download.** Where `npx playwright install chromium` cannot
  download its browser (it failed in the AI's sandbox: the download host is blocked), the
  config accepts an already installed Chromium through the optional `PW_CHROMIUM_PATH`
  environment variable. On a normal Mac, `npx playwright install chromium` once is enough
  and the variable is not needed.
- **D-93 — FR_10, FR_16, Figure 1 (booking panel).** Tapping an open time on the Schedule grid
  fills in the booking panel (aircraft, start, a 1-hour end, or 30 minutes if the next half hour
  is taken), **holds the slot for 5 minutes** (countdown shown) and runs the eligibility check.
  **Confirm Booking is enabled only when the pilot is eligible and the slot is held**, so the
  check always runs before a booking can be confirmed (Figure 1). If the pilot is not eligible,
  the hold is released at once and the panel shows "Booking blocked: …" with every reason, its
  regulation and what to do next (FR_17). When the hold runs out the renter selects the time
  again. Leaving the page releases the hold.
- **D-94 — FR_09 (standby in the UI).** Tapping a booked time (or choosing an overlapping time in
  the panel) shows "… is already booked …" and a **Request Standby** button, only when the API
  offers standby (`standbyOffered`) and the pilot is eligible. A slot that another renter is
  holding shows why ("being held by another renter until hh:mm") and no standby (D-08).
- **D-95 — FR_07, spec 3.1 Screen format.** The day grid shows every aircraft from 06:00 to 22:00
  in 30-minute rows; the week view shows one aircraft (chosen from a drop-down) for Monday to
  Sunday. Other times can still be chosen with the panel's drop-downs (00:00–23:30). On a phone
  the grid scrolls sideways inside its box ("Swipe the grid sideways…"); the page itself never
  scrolls sideways, and the booking panel stacks below the grid. Grounded aircraft, maintenance
  blocks and past times are shown with a text label ("Grounded", "Maintenance") and cannot be
  selected (`aria-disabled`).
- **D-96 — FR_13, FR_14, Figure 3 (Finding).** The upload mock-up has an "Endorsing CFI"
  drop-down and "R. Nguyen has been notified", but no FR says a particular CFI reviews an upload
  or is notified (FR_14: any CFI approves it; FR_23 is the only "email on upload-like" rule and
  it is for squawks). → The form has no CFI drop-down; every CFI sees pending uploads under
  Endorsement Reviews. No email is sent.
- **D-97 — FR_15, Figure 3 (Finding).** Figure 3 lists "Private Pilot - ASEL, 61.103, Approved",
  but no FR stores, approves or checks the pilot certificate (FR_16 checks endorsements and the
  three currency items). → The status table shows the three currency items (FR_15) and the three
  endorsements (FR_16). An uploaded certificate (FR_13) is listed under "My uploads" without a
  status. Currency items expiring within 30 days show "Expires in N days" in amber (as in the
  mock-up), otherwise Current / Expired / Not on file.
- **D-98 — spec 3.1 Output (booking status colours).** Section 3.1 fixes the colours for aircraft
  and credential status only. Booking statuses use the same three colours with a text label:
  Confirmed and Closed green, Standby amber, Cancelled red. Maintenance items: OK green, Due soon
  amber, Overdue / Not recorded red. An open squawk is amber ("Open").
- **D-99 — FR_11, spec 3.1 (confirmations).** Cancelling a booking asks "Cancel this booking?"
  inline (Yes, cancel it / No, keep it) instead of a browser dialog. Every completed action shows
  a green confirmation (role `status`) with the API's message; every error shows what was
  blocked and why, then "What you can do next:". "Report squawk" in My Bookings opens the
  aircraft page, which has the squawk form (one form for FR_22). The UI's "today" is the app's
  clock (real time + demo offset) when the Demo tools are on, otherwise the browser's clock.
- **D-100 — test fix, `status-labels.spec.js` (not a requirement change).** The credentials test
  logged out and at once opened the login page, while the app was itself navigating to the
  login page after logging out; this failed now and then (`net::ERR_ABORTED`). The test now waits
  for the login page after "Log out" before logging in again, as the FR_01 logout test already
  did. No assertion changed.
- **D-101 — FR_14 (Endorsement Reviews).** The CFI opens the uploaded file from a link labelled
  "Open uploaded file": `GET /api/endorsements/pending` returns the document id but not its file
  name, and the API is not changed in Phase 3. The step-3 browser test was written expecting
  the file name; its expected link text was changed to "Open uploaded file" before the page
  existed (no behaviour required by the spec changed). The CFI types the certificate number for
  every approval (FR_14 "enters a CFI certificate number"); the stored number of the CFI account
  is not exposed by the API, so it is not pre-filled. Reject takes an optional note.
- **D-102 — FR_05, FR_07, FR_19, Table 1 (Administrator and maintenance).** Table 1 gives
  Maintenance only to the Mechanic, but AGENTS.md §6 and the API let Administrators record
  inspection data and maintenance blocks. → The Maintenance page is in the Mechanic's menu; an
  Administrator reaches it from the "Maintenance" button on Aircraft & Rates (the Administrator's
  menu is unchanged). For an Administrator the page has **no Ground / Return to service
  buttons** (FR_19: only a Mechanic). "Return to service" is shown only while the aircraft is
  grounded; if an inspection is still overdue the page says it stays grounded and what to do.
- **D-103 — FR_07 (Finding: gap).** No FR or API route lets anyone edit or delete a maintenance
  block. → The Maintenance page adds blocks and lists the next two weeks' blocks; removing one is
  not built. A block over a confirmed booking is refused and the message names the booking (QR_02).
- **D-104 — FR_02, FR_25 (admin pages).** Users lists every account and creates accounts with a
  role drop-down of exactly the four FR_02 roles (a CFI certificate number field appears for
  CFI). No FR asks to edit or delete accounts or reset passwords, so those are not built.
  Aircraft & Rates adds, edits and removes aircraft; on edit the tail number is read-only (it
  identifies the aircraft) and the current Hobbs can only go up (D-72). Required endorsements are
  check boxes. Remove asks "Yes, remove it / No, keep it"; an aircraft with future bookings is
  refused with the reason and the next step (D-56).
- **D-105 — FR_22 (Squawks page).** The Mechanic's Squawks page lists all open squawks, newest
  first, with a link to the aircraft's Maintenance page (to ground it or record the repair).
  There is still no "close squawk" (D-07).
- **D-106 — Demo tools and Outbox pages (DEMO_PLAN.md §1, not a requirement).** `demo.html` and
  `outbox.html` are linked from the footer of every page (and the login page) when the Demo tools
  API exists, i.e. not in production; they are not menu items, so Table 1 is unchanged. Any
  logged-in role can open them (the demo is run with several accounts). The Demo tools page
  shows the simulated date and the offset, has +1 hour / +1 day / +30 days / Reset to real time
  (each runs the daily jobs and shows how many reminders and grounding notices were sent), Run
  daily jobs now, and Reset demo data with a "Yes, reset all data" step; reset logs everyone
  out, so the page returns to the login page with the confirmation. The Outbox lists every
  stored email newest first (time, to, requirement, subject, body) with a Requirement filter
  (FR_18, FR_23, FR_24).
- **D-107 — DEMO_PLAN.md §3 step 5 (found by the demo walkthrough).** Step 5 says: stop the server,
  `npm start` again, *refresh*: the bookings are still there. The bookings were saved, but the
  sessions were in memory with a random secret, so after a restart a refresh showed the login
  page. → Sessions are now stored in the SQLite database (`src/session-store.js`, a small
  `express-session` store, as AGENTS.md §3 allows) and the cookie secret is generated once and
  kept in the database (`SESSION_SECRET` still overrides it). The store creates its own two
  tables (`sessions`, `session_secret`), so `schema.sql` and the test fixtures are unchanged; no
  API response changed and all 188 API tests pass. A login lasts 365 days of app time, so a
  Demo tools jump (+30 days) does not log anyone out. Reset demo data still logs out the user who
  pressed it; other open sessions keep their user id (the seed recreates the same accounts with
  the same ids).
- **D-108 — DEMO_PLAN.md §3 walkthrough result.** Every step was run in the browser with two
  browser contexts (`tests/e2e/demo-script.spec.js`): 1 login and roles, 2 fleet and details
  (Pat gets 403 for the scan file, the Mechanic opens it), 3 eligibility (Riley blocked 14 CFR
  61.31 → CFI approves → Riley books; Sam blocked 14 CFR 61.23), 4 hold timer, standby and
  automatic confirmation, adding Casey as CFI, 5 restart (needed D-107), 6 closing Jordan's past
  flight (1.5 h × $150 = $225.00), squawk email, grounding N12345 with the FR_24 notice to Pat,
  +1 day FR_18 reminder to Taylor, +1 day twice more → N77001 grounded and Pat notified. Steps 1–4
  and 6 worked without changes; only step 5 needed a fix. Step 7 (run `npm test` in a
  terminal) is not a UI step. Two new browser tests were stabilised while being written (they
  read drop-down options before the page had finished loading); no earlier test changed.
