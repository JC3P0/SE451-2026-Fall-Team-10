# Aero API contract (Phase 1)

This is the contract the Phase 1 tests in `tests/` are written against. Phase 2 implements
exactly this. If the contract has to change, change this file, the tests, and `DECISIONS.md`
together.

## Conventions

### Base, format, sessions
- All routes are under `/api`. Request and response bodies are JSON, except file uploads
  (`multipart/form-data`, file field `file`) and file downloads.
- Authentication is a session cookie set by `POST /api/auth/login` (`express-session`).
- JSON uses camelCase. Database columns use snake_case.

### Roles
Exactly these strings (FR_02): `"Renter Pilot"`, `"CFI"`, `"Mechanic"`, `"Administrator"`.

### Dates and times (DECISIONS D-03)
- Booking, hold and block times are **local** date-times `"YYYY-MM-DDTHH:MM"` with no time
  zone, e.g. `"2027-02-02T10:00"`. Minutes must be `00` or `30` (FR_08).
- A booking covers `[start, end)`: touching end-to-start is not an overlap.
- Dates are `"YYYY-MM-DD"`. A due date or expiration date is valid **through the end of that
  day**; it has "passed" from 00:00 the next day.
- Audit timestamps (`createdAt`, `expiresAt`, ...) are `"YYYY-MM-DDTHH:MM:SS"` local.
- Money: dollars as JSON numbers rounded to cents (`247.5`). Stored as integer cents.
- "Now" always comes from the injected clock (`clock.now()`).

### Status codes
| Code | Meaning |
|---|---|
| 200 / 201 | OK / created. Responses for completed actions include a `message` string (spec 3.1). |
| 204 | allowed for `DELETE` |
| 400 | invalid input: `{ "error": "..." }` |
| 401 | not logged in (every route except `POST /api/auth/login`), or bad login |
| 403 | logged in but the role/owner is not allowed |
| 404 | unknown resource or unknown `/api` route (after the 401 check) |
| 409 | conflict: slot taken/held, duplicate email/tail, busy CFI, ... |
| 413 | allowed instead of 400 for an upload over 10 MB |
| 422 | booking **blocked** by an eligibility or airworthiness rule (FR_16, FR_17, QR_01) |
| 501 | Phase 1 stub only |

Every error body has `error` (a human-readable sentence).

### Blocked-booking body (FR_17, spec 3.1 "Error and other messages")
Returned with **422** for rule violations and **409** for slot conflicts:
```json
{
  "blocked": true,
  "error": "Booking blocked: N24680 requires a High-Performance endorsement (14 CFR 61.31).",
  "reasons": [
    { "code": "ENDORSEMENT", "item": "high_performance",
      "message": "N24680 requires an approved High-Performance endorsement. Yours is Pending CFI review.",
      "regulation": "14 CFR 61.31" }
  ],
  "nextStep": "Upload the endorsement under My Credentials and ask a CFI to approve it.",
  "standbyOffered": false
}
```
- `error` names the aircraft tail number (what was blocked) and, for 422, cites at least one
  regulation (why).
- `reasons` lists **every** failed rule, not only the first.
- `nextStep` is always a non-empty sentence (what the user can do next).
- `standbyOffered` is present on 409 responses (true only when the conflict is with confirmed
  bookings; see FR_09).
- No `booking` key is present on a blocked response.

| `code` | When | `regulation` | HTTP |
|---|---|---|---|
| `ENDORSEMENT` | a required endorsement (`item` = type) is missing, Pending or Rejected | `14 CFR 61.31` | 422 |
| `MEDICAL` | medical expired, not on file, or expires before the flight ends | `14 CFR 61.23` | 422 |
| `FLIGHT_REVIEW` | same, for the flight review | `14 CFR 61.56` | 422 |
| `LANDINGS_90_DAY` | same, for 90-day takeoffs and landings | `14 CFR 61.57` | 422 |
| `GROUNDED` | grounded by a Mechanic (FR_19) | `14 CFR 91.409` | 422 |
| `ANNUAL_OVERDUE` | annual due date passed, or passes before the flight ends (FR_20) | `14 CFR 91.409` | 422 |
| `HUNDRED_HOUR_OVERDUE` | current Hobbs − last 100-hour Hobbs ≥ 100.0 (FR_20) | `14 CFR 91.409` | 422 |
| `OVERLAP` | overlaps a confirmed booking on the same aircraft (FR_09) | `null` | 409 |
| `MAINTENANCE_BLOCK` | overlaps a maintenance block (FR_09) | `null` | 409 |
| `HOLD` | overlaps another user's active hold (FR_10) | `null` | 409 |
| `CFI_UNAVAILABLE` | the chosen CFI has an overlapping booking (FR_12) | `null` | 409 |

Order of checks for `POST /api/bookings`: authentication (401) → role (403) → input (400) →
aircraft exists (404) → eligibility and airworthiness (422, all reasons) → CFI availability
(409) → slot conflicts (409).

### Objects

**User** `{ id, name, email, role }` (never any password or hash).

**Aircraft (list item)**
`{ id, tailNumber, makeModel, hourlyRate, status, statusReason }`
- `status`: `"Airworthy"` or `"Grounded"`. Grounded when grounded by a Mechanic, the annual
  has passed, the 100-hour limit is reached, or the annual / 100-hour data is missing.
- `statusReason`: `null` when airworthy, otherwise a sentence (e.g. "Annual inspection overdue
  since 2027-02-03 (14 CFR 91.409)").

**Aircraft (detail)** = list item plus
```json
{
  "specs": { "seats": 4, "usefulLoadLb": 878, "usableFuelGal": 53, "cruiseKtas": 124, "avionics": "Garmin G1000, IFR" },
  "requiredEndorsements": ["complex", "high_performance", "tailwheel"],
  "currentHobbs": 1000.0,
  "maintenance": {
    "annual":      { "dueDate": "2027-11-28", "daysRemaining": 300, "status": "OK", "regulation": "14 CFR 91.409(a)" },
    "hundredHour": { "lastHobbs": 950.0, "dueHobbs": 1050.0, "hoursRemaining": 50.0, "status": "OK", "regulation": "14 CFR 91.409(b)" },
    "elt":         { "dueDate": "...", "daysRemaining": 200, "status": "OK", "regulation": "14 CFR 91.207" },
    "transponder": { "dueDate": "...", "daysRemaining": 250, "status": "OK", "regulation": "14 CFR 91.413" },
    "pitotStatic": { "dueDate": "...", "daysRemaining": 260, "status": "OK", "regulation": "14 CFR 91.411" },
    "updatedAt": "...", "updatedByName": "..."
  },
  "openSquawks": [ { "id": 1, "description": "...", "status": "Open", "reportedAt": "...", "reportedByName": "Jordan Pilot" } ]
}
```
- `requiredEndorsements` values: `complex`, `high_performance`, `tailwheel` (in that order).
- Maintenance `status`: `"OK"`, `"Due soon"` (≤ 30 days or ≤ 10.0 hours remaining) or
  `"Overdue"` (date passed / hours ≤ 0). `daysRemaining` = due date − today in calendar days
  (negative when passed). `null` fields when the data is not recorded.
- The detail never contains logbook scan links (FR_06).

**Booking**
```json
{ "id": 7, "aircraftId": 2, "tailNumber": "N67890", "pilotId": 5, "pilotName": "Pat Pilot",
  "cfiId": null, "cfiName": null, "start": "2027-02-02T10:00", "end": "2027-02-02T12:00",
  "status": "confirmed", "requestedAt": "2027-02-01T08:00:00",
  "startHobbs": null, "endHobbs": null, "hobbsHours": null, "hourlyRate": null, "charge": null,
  "myRole": "pilot" }
```
- `status`: `confirmed`, `standby`, `cancelled`, `closed`.
- `myRole` (`"pilot"` or `"cfi"`) is included in `GET /api/bookings/mine` and `GET /api/bookings/:id`.
- After closing: `startHobbs`, `endHobbs`, `hobbsHours`, `hourlyRate` (rate used) and `charge`.

**Hold** `{ id, aircraftId, start, end, expiresAt }`

**Squawk** `{ id, aircraftId, tailNumber, description, status, reportedById, reportedByName, reportedAt }`

**Endorsement** `{ id, pilotId, pilotName, type, status, documentId, uploadedAt, reviewedBy, cfiCertificateNumber, reviewedAt, note }`
- `status`: `"Pending"`, `"Approved"`, `"Rejected"`.

**Currency item** `{ expiresOn, status, regulation }`
- `status`: `"Current"`, `"Due soon"` (≤ 30 days), `"Expired"`, `"Not on file"` (`expiresOn: null`).

---

## Accounts and roles

### `POST /api/auth/login` — FR_01
Body `{ email, password }` (email case-insensitive).
→ 200 `{ user, message }` and a session cookie. Also runs `runDailyJobs()`.
→ 401 `{ error }` for wrong password or unknown email (same message for both); no session.
→ 400 or 401 when email or password is missing.

### `POST /api/auth/logout` — FR_01
→ 200 `{ message }`; the session is destroyed.

### `GET /api/auth/me` — FR_01
→ 200 `{ user }`, or 401.

### `GET /api/users` — FR_02 (Administrator)
→ 200 `{ users: [user] }`; others 403.

### `POST /api/users` — FR_02 (Administrator)
Body `{ name, email, password, role, cfiCertificateNumber? }`.
→ 201 `{ user, message }`. Password stored as a bcryptjs hash (cost ≥ 10).
→ 400 missing name/email/password, or `role` not exactly one of the four role strings
  (including missing, empty, arrays, `"Plane Owner"`, lower-case aliases).
→ 409 email already used (case-insensitive). 403 for non-admins.

There is **no** self-sign-up route (`/api/auth/register`, `/api/signup`, ... → 401/404).

### `GET /api/cfis?start=&end=` — FR_12 (any logged-in user)
→ 200 `{ cfis: [{ id, name, available }] }`. `available` is false when the CFI is the CFI
(or pilot) of a confirmed booking that overlaps `[start, end)`. Without `start`/`end` every
CFI is listed with `available: true`.

## Fleet and aircraft

### `GET /api/aircraft` — FR_03 (any role)
→ 200 `{ aircraft: [list item] }`, ordered by tail number, removed aircraft excluded.

### `GET /api/aircraft/:id` — FR_04, FR_05, FR_22 (any role)
→ 200 `{ aircraft: detail }`; 404 if unknown or removed.

### `POST /api/aircraft` — FR_25 (Administrator)
Body: `tailNumber`, `makeModel`, `hourlyRate` (required); `seats`, `usefulLoadLb`,
`usableFuelGal`, `cruiseKtas`, `avionics`, `requiredEndorsements`, `currentHobbs`,
`last100HourHobbs`, `annualDue`, `eltDue`, `transponderDue`, `pitotStaticDue` (optional).
→ 201 `{ aircraft: detail, message }`.
→ 400 missing/empty required field, rate not a number ≥ 0, unknown endorsement, bad date,
  `last100HourHobbs > currentHobbs`. → 409 duplicate tail number (case-insensitive). 403 others.

### `PUT /api/aircraft/:id` — FR_25 (Administrator)
Any subset of the `POST` fields. → 200 `{ aircraft: detail, message }`; same 400/409/403/404.

### `DELETE /api/aircraft/:id` — FR_25 (Administrator)
Soft delete (`removed_at`). → 200 `{ message }` or 204.
→ 409 if the aircraft has a future confirmed or standby booking. 403 others, 404 unknown.

### `PUT /api/aircraft/:id/maintenance` — FR_05, FR_20 (Mechanic, Administrator)
Body: any of `annualDue`, `eltDue`, `transponderDue`, `pitotStaticDue` (`YYYY-MM-DD`),
`last100HourHobbs` (number, ≤ current Hobbs). Records who/when.
→ 200 `{ aircraft: detail, message }`; 400 invalid; 403 Renter/CFI.

### `POST /api/aircraft/:id/ground` — FR_19, FR_24 (Mechanic only)
Body `{ reason }` (required, non-blank).
→ 200 `{ aircraft: detail, notified: <number of renters notified>, message }`.
Writes one FR_24 outbox email to each renter with a future (start > now) confirmed or
standby booking on the aircraft. Bookings are **not** cancelled. 400 no reason, 403 others.

### `POST /api/aircraft/:id/return-to-service` — FR_19 (Mechanic only)
→ 200 `{ aircraft: detail, message }`. Clears the manual grounding only: the aircraft stays
Grounded while an inspection is overdue (FR_20). 403 others.

### `GET /api/aircraft/:id/logbook` — FR_06 (Mechanic, Administrator)
→ 200 `{ pages: [{ id, originalName, mimeType, sizeBytes, uploadedAt, url }] }`,
`url` = `/api/logbook/:pageId/file`. 403 Renter/CFI.

### `POST /api/aircraft/:id/logbook` — FR_06 (Mechanic, Administrator)
Multipart `file` (PDF/JPG/PNG ≤ 10 MB, same rules as FR_13).
→ 201 `{ page, message }`; 400 bad file; 403 others.

### `GET /api/logbook/:pageId/file` — FR_06 (Mechanic, Administrator)
→ 200 the file with its MIME type; 403 Renter/CFI; 404 unknown.

## Scheduling

### `GET /api/aircraft/:id/calendar?view=day|week&date=YYYY-MM-DD` — FR_07 (any role)
→ 200
```json
{ "aircraftId": 2, "view": "week", "from": "2027-02-01T00:00", "to": "2027-02-08T00:00",
  "bookings": [booking], "maintenanceBlocks": [{ "id", "aircraftId", "start", "end", "reason" }] }
```
- `day`: that date 00:00 to next day 00:00. `week`: **Monday** 00:00 of the week containing
  the date to the next Monday 00:00.
- `bookings`: `confirmed` and `closed` bookings overlapping the range, sorted by start
  (cancelled and standby are not shown).
→ 400 for a bad `view` or `date`.

### `GET /api/schedule?view=day|week&date=YYYY-MM-DD` — FR_07 (any role)
→ 200 `{ view, from, to, aircraft: [{ id, tailNumber, makeModel, status, bookings, maintenanceBlocks }] }`
for every (non-removed) aircraft — the booking-screen grid.

### `POST /api/aircraft/:id/maintenance-blocks` — FR_07, FR_09, QR_02 (Mechanic, Administrator)
Body `{ start, end, reason? }` (30-minute rules).
→ 201 `{ block, message }`; 409 if it overlaps a confirmed booking (QR_02); 400; 403 others.

### `POST /api/holds` — FR_10 (Renter Pilot)
Body `{ aircraftId, start, end }` (same time validation as bookings).
→ 201 `{ hold }` with `expiresAt` = now + 5 minutes.
→ 409 (blocked body, `HOLD`/`OVERLAP`/`MAINTENANCE_BLOCK`) if the slot is not free;
  422 or 409 if the aircraft is grounded. No pilot-eligibility check on holds.
A hold is active while `now <= expiresAt`. A user's own active hold never blocks that user.
Creating a new hold releases the user's previous active holds.

### `DELETE /api/holds/:id` — FR_10 (the hold's owner)
→ 200 `{ message }`; 403 someone else's hold; 404 unknown.

### `GET /api/eligibility?aircraftId=&start=&end=` — FR_16, FR_17 (Renter Pilot)
The booking panel's eligibility check (Figure 1). `start`/`end` optional (default: now).
→ 200
```json
{ "eligible": false,
  "checks": [ { "item": "medical", "ok": true, "status": "Current", "message": "...", "regulation": "14 CFR 61.23" },
              { "item": "flight_review", ... }, { "item": "landings_90_day", ... },
              { "item": "high_performance", "ok": false, "status": "Not on file", "message": "...", "regulation": "14 CFR 61.31" },
              { "item": "airworthiness", "ok": true, "status": "Airworthy", "message": "...", "regulation": "14 CFR 91.409" } ],
  "reasons": [ /* same shape as the blocked body */ ] }
```
One check per currency item, one per endorsement the aircraft requires, and `airworthiness`.

### `POST /api/bookings` — FR_08, FR_09, FR_10, FR_12, FR_16, FR_17, QR_01, QR_02 (Renter Pilot)
Body `{ aircraftId, start, end, cfiId?, standby?, holdId? }`.
- 400: missing/invalid `aircraftId`/`start`/`end`, minutes not 00/30, `end <= start`,
  `start < now`. 404: unknown or removed aircraft. 403: role is not Renter Pilot.
- 422: blocked by eligibility/airworthiness (blocked body). Standby requests are checked too.
- 409 `CFI_UNAVAILABLE`, `OVERLAP`, `MAINTENANCE_BLOCK`, `HOLD` (blocked body).
  `standbyOffered: true` only for `OVERLAP` with confirmed bookings and no maintenance block
  or held-slot conflict.
- `standby: true` and the slot overlaps confirmed bookings only → 201 `{ booking }` with
  `status: "standby"`. If the slot is free → confirmed as normal. Maintenance block → 409.
- Otherwise → 201 `{ booking, message }` with `status: "confirmed"`; the user's matching hold
  is released.
- The check-and-insert runs in **one SQLite transaction** (`BEGIN IMMEDIATE`) so concurrent
  requests can never both confirm an overlapping slot (QR_02).

### `GET /api/bookings/mine` — FR_08, FR_11, FR_12
→ 200 `{ bookings: [booking] }`: bookings where the user is the pilot **or** the CFI, with
`myRole`, sorted by start.

### `GET /api/bookings/:id`
→ 200 `{ booking }` for its pilot, its CFI, Mechanics and Administrators; 403 others; 404.

### `POST /api/bookings/:id/cancel` — FR_11, FR_09 (the booking's pilot)
Allowed for `confirmed` or `standby` bookings that have not started (`now < start`).
→ 200 `{ booking, promoted: [booking], message }`. When a confirmed booking is cancelled,
standby requests that overlap it are promoted in `requestedAt` order (then id): each is
re-checked for eligibility/airworthiness (FR_16) and for overlap with confirmed bookings and
maintenance blocks; failures are skipped and stay `standby`. Promotion runs in the same
transaction.
→ 400 already started, cancelled or closed; 403 not the pilot; 404 unknown.

### `POST /api/bookings/:id/cfi` — FR_12 (the booking's pilot)
Body `{ cfiId }`. → 200 `{ booking, message }`.
→ 400 the user is not a CFI; 409 `CFI_UNAVAILABLE`; 403 not the pilot; 404.

### `POST /api/bookings/:id/close` — FR_21, FR_26, FR_20 (the booking's pilot)
Body `{ endingHobbs, startingHobbs? }` (numbers, or numeric strings from a form).
- Allowed for a `confirmed` booking that has started (`now >= start`).
- `startingHobbs` is optional. When it is left out, `startHobbs` = the aircraft's current Hobbs at
  closing (unchanged Phase 2 behaviour). It is **required** (400 otherwise) when an earlier booking
  on the same aircraft is still open (`confirmed`) or a later booking is already `closed`, because
  then the current Hobbs is not where this flight started (bug B-1, DECISIONS.md D-111).
- Checks (400 with the limit in the message): `endingHobbs` a finite number ≥ 0 and ≥ the starting
  Hobbs; when no later flight is closed, `endingHobbs` ≥ the current Hobbs (a Hobbs meter never
  counts down, DP8); the starting Hobbs ≥ the ending Hobbs of the previous closed flight on the
  aircraft; the ending Hobbs ≤ the starting Hobbs of the next closed flight.
- Sets the aircraft's current Hobbs to the highest reading (max(current, `endingHobbs`)), stores
  `charge_cents = round((endHobbs − startHobbs) × hourly_rate_cents)` using the rate **at closing**,
  status `closed`.
- If this reaches the 100-hour limit the aircraft becomes Grounded at once (FR_20) and FR_24
  notifications are sent (once).
→ 200 `{ booking, aircraft: { id, currentHobbs, status }, message }`.
→ 400 missing/blank/non-numeric/negative/out-of-range Hobbs, missing starting Hobbs where it is
  required, not started, or already closed/cancelled; 403 not the pilot; 404.

## Pilot credentials

### `GET /api/credentials` — FR_15, FR_14 (own record)
→ 200
```json
{ "currency": { "medical": currency item, "flightReview": currency item, "landings90Day": currency item },
  "endorsements": [endorsement],
  "documents": [{ "id", "type", "endorsementType", "originalName", "mimeType", "sizeBytes", "dateSigned", "expiresOn", "uploadedAt" }] }
```

### `POST /api/credentials/uploads` — FR_13, FR_14, FR_15 (Renter Pilot, CFI)
Multipart fields: `file`, `type` (`certificate`, `medical`, `flight_review`,
`landings_90_day`, `endorsement`), `endorsementType` (required for `endorsement`:
`complex`, `high_performance`, `tailwheel`), `expiresOn` (required for `medical`,
`flight_review`, `landings_90_day`), `dateSigned` (optional).
- File: extension `.pdf`, `.jpg`, `.jpeg`, `.png` **and** MIME `application/pdf`,
  `image/jpeg`, `image/png`; size ≤ 10 MB = 10,485,760 bytes.
→ 201 `{ document, endorsement?, message }`. An endorsement upload creates an endorsement with
  status `Pending`. A currency upload sets that item's expiration date (replacing the old one).
→ 400 wrong type (message mentions PDF, JPG, PNG), no file, unknown `type`/`endorsementType`,
  missing `expiresOn`; 400 or 413 over 10 MB (message mentions "10 MB"). Nothing is stored on error.

### `GET /api/documents/:id/file` — FR_13, FR_14
→ 200 the file, for its owner, any CFI and Administrators; 403 others; 404.

### `GET /api/endorsements/pending` — FR_14 (CFI)
→ 200 `{ endorsements: [endorsement] }` with status Pending, oldest first. 403 others.

### `POST /api/endorsements/:id/approve` — FR_14 (CFI only)
Body `{ cfiCertificateNumber }` (required, non-blank). → 200 `{ endorsement, message }` with
`status: "Approved"`, `reviewedBy` = CFI's user id. → 400 missing number or not Pending;
403 any other role (including Administrator); 404.

### `POST /api/endorsements/:id/reject` — FR_14 (CFI only)
Body `{ note? }` → 200 `{ endorsement }` with `status: "Rejected"`. 403 others.

## Squawks

### `POST /api/aircraft/:id/squawks` — FR_22, FR_23 (any logged-in user)
Body `{ description }` (non-blank). → 201 `{ squawk, message }`. Writes one FR_23 outbox email
to **every** Mechanic (subject contains the tail number, body contains the description).
→ 400 blank; 404 unknown aircraft.

### `GET /api/squawks` — FR_22 (Mechanic, Administrator)
→ 200 `{ squawks: [squawk] }` open squawks across the fleet. 403 others.

## Notifications and daily jobs

- Email is never sent. Every email is a row in the `outbox` table:
  `to_user_id`, `to_email`, `subject`, `body`, `requirement` (`FR_18`, `FR_23`, `FR_24`), `created_at`.
- `app.locals.runDailyJobs()` (also run on startup, on every login, and from Demo tools):
  - **FR_18**: for each pilot currency item with 0 < (expiresOn − today) ≤ 30 days, send one
    reminder (subject names the item: "Medical", "Flight review", "90-day takeoffs and
    landings"; body contains the expiration date), unless one was already sent for that
    user + item + expiration date (`currency_reminders`). So the reminder goes out on the
    30th day before expiry, or on the first run after that if the job did not run that day.
  - **FR_20/FR_24**: for each aircraft that is automatically grounded (annual passed or
    100-hour reached) and has no open `grounding_events` row, record one and notify renters
    with future bookings once.
- Returns `{ remindersSent, groundingNotices }`.

## `createApp` (AGENTS.md §5)
```js
createApp({ dbPath, clock, uploadDir }) // -> Express app
app.locals = { db, clock, uploadDir, runDailyJobs }
```
`uploadDir` (default `data/uploads`) was added so tests can use a temporary folder.

## Demo tools (DEMO_PLAN.md, not a spec requirement; not tested in Phase 1)
Mounted only when `NODE_ENV !== 'production'`:
`GET /api/demo/clock`, `POST /api/demo/clock` `{ jump: "+1h" | "+1d" | "+30d" | "reset" }`,
`POST /api/demo/run-daily-jobs`, `GET /api/demo/outbox`, `POST /api/demo/reset`.
