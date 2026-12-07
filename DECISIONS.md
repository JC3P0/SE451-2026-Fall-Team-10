# DECISIONS.md — interpretations of the Aero specification

Every assumption or interpretation made while building Aero (Phases 1–4), for the project
report. Interpretations already fixed by the team (KIT `AGENTS.md` §6) are applied and are not
repeated here unless the tests needed more detail.

How this file is organised:
1. **Spec findings** (next section): every place where the spec v1.0 is unclear, incomplete,
   untestable or contradicts itself, its mock-ups or the owner interview, with a suggested
   revision. Each finding lists the decision entries (D-nn) it comes from.
2. **Decision log** (D-01 … D-111): every decision in the order it was made. Each entry starts
   with the requirement(s) it affects and ends with an *Affects / Spec revision* line: **No**
   (an implementation or test detail; the spec is fine), or **Yes → S-n** (see that finding).

---

## Spec findings — recommended revisions to spec v1.0

These are the findings for the report. "Suggested wording" is new text the team could put in
spec v1.1; it describes what Aero now does unless the finding says the team must decide.

| # | Requirement(s) | Finding | Revise? |
|---|---|---|---|
| S-1 | FR_16, DP5, Figure 1 | Blocking on expired 90-day landings is stricter than 14 CFR 61.57 and contradicts the mock-up's warning | Yes (team decision needed) |
| S-2 | FR_14, Section 2.1, App. A Q4/Q12 | Who may approve endorsements: CFI only (FR_14) or also admins (2.1, owner) | Yes |
| S-3 | QR_01, SR3, FR_14, FR_15 | QR_01 requires "CFI-approved" credentials; FRs approve only endorsements | Yes |
| S-4 | FR_19, FR_08, App. A Q12 | Owner says admins can do anything; FRs restrict grounding and booking | Yes (clarify) |
| S-5 | FR_06, App. A Q7 | Owner wants renters to see logbooks; FR_06 makes scans staff-only | Confirm with owner |
| S-6 | FR_20, FR_05, Figure 2, DP2 | Which items ground an aircraft; missing data | Yes |
| S-7 | FR_22, App. A Q8 | Nobody can close a squawk | Yes (new FR) |
| S-8 | FR_09 | Standby "instead" also for maintenance blocks can never be confirmed | Yes |
| S-9 | FR_12, Section 2.1/2.2 | "Available" CFI is undefined | Yes |
| S-10 | Section 2.1/2.6, App. A Q16 | Payment is "crucial" but has no FR | Yes |
| S-11 | FR_02, Section 2.1/2.2 | Plane Owner user has no FR and no role | Yes |
| S-12 | FR_08, FR_09, App. A Q1/Q3/Q9/Q11/Q14 | Owner wishes with no FR | Yes (scope note) |
| S-13 | FR_23 | "the Mechanic" (singular) | Yes |
| S-14 | QR_02, QR_03 | Fit criteria that cannot be tested before operation, or are vague | Yes |
| S-15 | FR_18, FR_23, FR_24, AS8 | Notifications depend on an email service; FR_24 does not say how | Yes |
| S-16 | FR_07, FR_08, FR_11, FR_15, FR_20, FR_24 | Undefined terms: time zone, "date passes", "future booking" | Yes (definitions) |
| S-17 | FR_16, QR_01 | Whether currency/annual must last for the whole booked flight; missing items | Yes |
| S-18 | FR_13, FR_15 | Upload types do not include the flight review or 90-day landings records | Yes |
| S-19 | FR_07, FR_09, QR_02 | Maintenance blocks: no FR says who creates, edits or removes them | Yes (new FR) |
| S-20 | FR_18 | "30 days before" needs a daily job; tolerance not stated | Yes |
| S-21 | FR_21, FR_26 | Only the ending Hobbs is entered; flights closed out of order are mis-billed (bug B-1) | Yes |
| S-22 | Table 1, Figures 1–3 | Mock-ups and menus show things no FR asks for | Yes (figures) |
| S-23 | FR_02 | No FR to edit, deactivate or reset an account | Yes (new FR) |
| S-24 | Section 3.1 Output | Colours are defined only for aircraft and credential status | Optional |

### S-1 — FR_16 vs DP5 and Figure 1: expired 90-day landings (D-01)
FR_16 blocks any expired currency item, but DP5 / 14 CFR 61.57 only stops a pilot from carrying
passengers, and Figure 1 shows "90-day landings: 1 of 3 – no passengers" as a warning. Aero follows
FR_16 (it blocks). **Team decision needed**; if the regulation should win, suggested wording:
> FR_16: The system shall block a booking when the pilot lacks an approved endorsement required by
> the aircraft (complex, high-performance, or tailwheel) or holds an expired medical or flight
> review. When the pilot's 90-day takeoffs and landings are expired, the system shall allow the
> booking and display that passengers may not be carried (14 CFR 61.57).

### S-2 — FR_14 vs Section 2.1 and Appendix A Q4/Q12: who approves (D-02, D-101)
FR_14 needs "a CFI" and a CFI certificate number; Section 2.1 gives the Admin view "verify
endorsements" and the owner says club admins verify uploads. Aero lets only CFIs approve.
Suggested wording:
> FR_14: The system shall count an uploaded endorsement toward eligibility only after a user with
> the CFI role approves it and enters his or her CFI certificate number.
and remove "verify endorsements" from the Admin/Staff view in Section 2.1.

### S-3 — QR_01 vs FR_14/FR_15: "CFI-approved" currency items (D-03; QR_01 Partial)
QR_01 says a booking is refused for a pilot who lacks "any required, current, CFI-approved
credential", but only endorsements are approved by a CFI (FR_14). A pilot's own medical, flight
review and 90-day-landings dates count as soon as they are uploaded. Either add an FR or soften
QR_01. Suggested wording (option A, keeps Aero as built):
> QR_01: The system shall not confirm a booking for a grounded aircraft, for a pilot who lacks a
> CFI-approved endorsement required by the aircraft, or for a pilot whose medical, flight review,
> or 90-day takeoffs and landings is expired or not on file.
(Option B, stricter: add "FR_15a: The system shall count an uploaded medical, flight review, or
90-day takeoffs and landings record toward eligibility only after a CFI approves it.")

### S-4 — Administrator powers vs Appendix A Q12 (D-04)
The owner says admins "can do anything any other user can do"; FR_19 ("only a Mechanic") and
FR_08 ("a renter") say otherwise. Aero follows the FRs. Suggested addition to Section 2.2,
Admin/Staff: "Administrators manage accounts, aircraft and rates (FR_02, FR_25). They do not book
aircraft, ground aircraft or approve endorsements, which are reserved for renters (FR_08),
Mechanics (FR_19) and CFIs (FR_14)."

### S-5 — FR_06 vs Appendix A Q7: renters and logbook scans (D-05)
The owner wants renters to see the logbooks, with only ownership papers staff-only. FR_06 is
clear and Aero follows it, so the spec is consistent; **confirm with the owner**. If he wants
renters to see scans: "FR_06: The system shall allow only Mechanics and Administrators to view
ownership documents such as the bill of sale; all users may view scanned maintenance logbook pages."

### S-6 — FR_20 vs Figure 2: which inspections ground an aircraft (D-06, D-51)
FR_20 names only the annual and 100-hour inspection; Figure 2 says the aircraft is grounded "when
any item reaches 0 remaining" (ELT, transponder, pitot-static too). FR_20 also does not say what
happens when no inspection data has been entered. Aero grounds only for annual/100-hour and for
missing annual/100-hour data. Suggested wording:
> FR_20: The system shall automatically ground an aircraft when its annual inspection date has
> passed, its 100-hour inspection time is reached, or no annual or 100-hour inspection has been
> recorded. ELT, transponder and pitot-static items that are overdue shall be shown as Overdue.
and change the note in Figure 2 to match (or add those items to FR_20 if they should ground).

### S-7 — FR_22: closing a squawk (D-07, D-105)
Appendix A Q8 asks who may clear a squawk; no FR answers it, so squawks stay Open forever.
Suggested new requirement:
> FR_22a: The system shall allow only a Mechanic to close an open squawk by entering the
> corrective action taken.

### S-8 — FR_09: standby behind a maintenance block (D-08, D-32, D-78, D-94; FR_09 Partial)
"Instead, it shall offer a standby booking … confirmed … if the confirmed booking is canceled"
also applies to overlaps with a maintenance block, where no booking can be cancelled. The FR also
does not say what happens if the waiting pilot is no longer eligible. Suggested wording:
> FR_09: The system shall not confirm a booking that overlaps a confirmed booking or maintenance
> block on the same aircraft. When the overlap is only with confirmed bookings, it shall offer a
> standby booking. When a confirmed booking is canceled, the system shall confirm the standby
> bookings for that time automatically, in the order requested, skipping any whose pilot is no
> longer eligible (FR_16) or whose time is no longer free.

### S-9 — FR_12: what "available" means (D-09; FR_12 Partial)
Section 2.1/2.2 describe CFIs "adjusting availability" and accepting or declining instruction
requests, but no FR lets a CFI record availability, so "available" can only mean "not already
booked". Suggested wording (as built): "FR_12: The system shall allow a renter to add to a
booking a CFI who has no other confirmed booking during the same time period." If availability
hours are wanted, add: "FR_12a: The system shall allow a CFI to enter the times he or she is
available to instruct."

### S-10 — Payment has no FR (D-10)
Section 2.1 ("pay"), 2.6 (payment processor) and the owner (Q16: "functioning payment") call
payment crucial, but no FR requires it; FR_26 only calculates the charge. Either add "FR_27: The
system shall let a renter pay the FR_26 charge by card through an external payment processor
without storing card data", or state in Section 2.1 that payment is out of scope for version 1.

### S-11 — Plane Owner user (D-11)
Section 2.1/2.2 describe a Plane Owner view, but FR_02 has only four roles. Remove the Plane
Owner from Sections 2.1 and 2.2 for version 1, or add the role to FR_02 with its own FRs.

### S-12 — Owner wishes that are in no FR (D-12, D-31, D-78)
Seaplane type ratings (Q3), booking horizon about 1 year and booking length up to about 3 weeks
(Q9), the overnight minimum charge (Q9), wet rates with fuel receipts (Q11), weather and text
notifications (Q14), and a booking confirmation email (Q1) are not built. Add a "Not in version 1"
list to Section 2.4 or 2.6 so the owner sees they were left out on purpose. If the booking limits
are wanted: "FR_08a: A booking shall start no more than 12 months ahead and last no more than 21
days."

### S-13 — FR_23: "the Mechanic" (D-13)
There can be several Mechanic accounts. Suggested wording: "FR_23: The system shall email every
user with the Mechanic role when a squawk is reported."

### S-14 — Fit criteria that are untestable or vague (D-14, D-63, D-91; QR_02, QR_03 Partial)
- QR_02 "during the first 3 months of operation, 0 double bookings" can only be checked after
  operation. Suggested testable replacement: "A database check run after the load test and
  after every acceptance-test session finds 0 overlapping confirmed bookings (Aero also refuses
  them with database triggers)." Keep the 3-month figure as an operational target.
- QR_02 "within 1 second" does not say whether the requests must arrive or finish within 1 s;
  Aero's test does both.
- QR_03 needs 10 real renter pilots and a 1-month survey (Environment). The click criterion does
  not say what counts; suggested: "… in 5 or fewer clicks or taps, counted from the first page
  after login; choosing from a drop-down counts as 2; typing is not counted." Also note the owner
  said the 3-minute target suits experienced users (Q15).

### S-15 — Notifications need a delivery channel (D-15, D-55; FR_18, FR_23, FR_24 Partial)
FR_18 and FR_23 say "email", FR_24 says only "notify". Aero writes every email to an outbox
table (AS8 is not available), so nothing is delivered. Suggested wording: "FR_24: The system
shall email every renter with a future booking on an aircraft when that aircraft is grounded."
The acceptance test for FR_18/FR_23/FR_24 should check delivery through the real email service.

### S-16 — Undefined terms (D-20, D-21, D-34)
Add to Section 1.2: **Booking time** — local time at the airport, in 30-minute steps; a booking
covers its start up to (not including) its end. **Due / expiration date** — the item is valid
through the end of that day. **Future booking** — a booking whose start time has not yet passed.

### S-17 — Eligibility for the whole flight; missing credentials (D-40, D-41)
FR_16 and FR_20 check "expired" and "passes", but not whether an item expires during the
booked flight, nor what happens when nothing is on file. Aero checks the whole flight and treats
"not on file" as not current. Suggested addition to FR_16: "… or holds a currency item that is
expired, not on file, or expires before the booked flight ends."

### S-18 — FR_13: which documents can be uploaded (D-42)
FR_13 lists certificate, medical and endorsement, but FR_15 needs flight-review and 90-day
landings dates too. Suggested wording: "FR_13: The system shall allow a pilot to upload a
certificate, medical, flight review, 90-day takeoffs and landings record, or endorsement as a
PDF, JPG, or PNG file of up to 10 MB."

### S-19 — Maintenance blocks (D-80, D-103, D-102)
FR_07 and FR_09 use maintenance blocks, but no FR says who creates, edits or removes them (the
team decided Mechanics and Administrators create them). Suggested new requirement: "FR_19a: The
system shall allow Mechanics and Administrators to add, change and remove maintenance blocks on
an aircraft's calendar; a block may not overlap a confirmed booking (QR_02)."

### S-20 — FR_18: when the reminder must go out (D-44, D-82, D-110; FR_18 Partial)
"30 days before" needs the system to run a job every day. Aero runs its daily jobs on start-up,
on every login and from Demo tools (no timers, AGENTS.md §5), so on a day with no login the
reminder is late. Suggested wording: "FR_18: The system shall email a pilot once when any of his
or her currency items is 30 days or fewer from expiring, no later than one day after the 30-day
point." (and add a daily scheduled job to the design).

### S-21 — FR_21 / FR_26: starting Hobbs (D-53, D-57, D-111; bug B-1)
FR_21 asks only for the ending Hobbs, so the starting Hobbs must be taken from the aircraft's
meter, which is wrong when flights are closed out of order (bug B-1, now fixed by letting the
renter enter the starting Hobbs too). FR_26 does not say which rate applies if the rate changes.
Suggested wording:
> FR_21: The system shall require the renter to enter the ending Hobbs time, and the starting Hobbs
> time when it differs from the aircraft's last recorded Hobbs, when closing a booking, and shall
> reject readings that overlap another closed booking on the same aircraft.
> FR_26: The system shall calculate the rental charge as the recorded Hobbs hours (ending minus
> starting Hobbs) multiplied by the aircraft's hourly rate when the booking is closed.

### S-22 — Table 1 and Figures 1–3 (D-96, D-97, D-102)
- Table 1 gives Maintenance only to the Mechanic, but Administrators also record inspection data
  and blocks; suggested: add "Maintenance" to the Administrator's menu items.
- Figure 3 has an "Endorsing CFI" drop-down and "R. Nguyen has been notified", and a "Private
  Pilot – ASEL" certificate row with status Approved; no FR asks for either. Remove them from the
  mock-up, or add "FR_14a: The system shall notify the CFI chosen by the pilot when an
  endorsement is uploaded."

### S-23 — Account management (D-104)
FR_02 lets an Administrator create accounts, but there is no FR to change a role, deactivate an
account or reset a password. Suggested: "FR_02a: The system shall allow only an Administrator to
change an account's role, deactivate an account, and reset its password."

### S-24 — Section 3.1 colours for booking status (D-98)
Optional: add "Booking status (Confirmed, Standby, Cancelled, Closed) uses the same three colours
with a text label."

---

## Decision log

Format: **D-nn — requirement(s)**: what was unclear → what we decided (tests).
*Affects / Spec revision* names the requirement and points to a finding above.

### Phase 1 (tests first)

#### Findings recorded in Phase 1 (now summarised in the Spec findings section above)

- **D-01 — FR_16, Figure 1, DP5 (Finding).** The booking mock-up shows "90-day landings: 1 of 3
  – no passengers" as a warning, but FR_16 blocks any expired currency item. DP5 / 14 CFR
  61.57 only restricts carrying passengers, so blocking every booking is stricter than the
  regulation. → The team's decision: FR_16 wins; expired (or missing) 90-day landings block the
  booking with 14 CFR 61.57. (`eligibility.test.js` FR_16 "expired 90-day landings", QR_01.)
  *Affects:* FR_16 (DP5, Figure 1). *Spec revision:* Yes → S-1.
- **D-02 — FR_14 vs Section 2.1 and Appendix A Q4/Q12 (Finding).** FR_14 says an endorsement
  counts after "a CFI approves it and enters a CFI certificate number". Section 2.1 says the
  Admin view can "verify endorsements" and the owner (Q4, Q12) says club owners/admins verify
  uploads. → Only users with role CFI can approve or reject; Administrators get 403, because
  they may not hold a CFI certificate number. (FR_14 "Renter, Mechanic or Administrator cannot approve".)
  *Affects:* FR_14. *Spec revision:* Yes → S-2.
- **D-03 — FR_15, SR3, QR_01 (Finding).** SR3 and QR_01 speak of "CFI-approved" credentials,
  but FR_14 only requires CFI approval for *endorsements*. Nothing says who confirms a medical,
  flight-review or 90-day-landings date. → A pilot's upload of one of these documents sets its
  expiration date immediately (assumption AS1: pilots upload true copies); only endorsements
  need CFI approval. The team may want to revisit this.
  *Affects:* FR_15, QR_01. *Spec revision:* Yes → S-3 (QR_01 Partial).
- **D-04 — FR_19 and FR_14 vs Appendix A Q12 (Finding).** The owner said admins "can do
  anything any other user can do", but FR_19 says "only a Mechanic" grounds/returns aircraft.
  → FR_19 wins: Administrators get 403 on ground/return-to-service. Likewise only Renter
  Pilots create bookings (FR_08 "allow a renter to book"); Mechanics and Administrators get
  403. (FR_19 "Administrator cannot ground", FR_08 "only Renter Pilots create bookings".)
  *Affects:* FR_19, FR_08. *Spec revision:* Yes → S-4.
- **D-05 — FR_06 vs Appendix A Q7 (Finding).** The owner wants renters to "easily view the
  maintenance logs" with only ownership documents staff-only, but FR_06 makes full scanned
  logbook pages staff-only. → FR_06 wins: Renters and CFIs see only the FR_05 summary.
  *Affects:* FR_06. *Spec revision:* Confirm with the owner → S-5.
- **D-06 — FR_20 vs Figure 2 and DP2 (Finding).** FR_20 grounds automatically only for the
  annual and 100-hour inspections, while the mock-up says "Aircraft is automatically grounded
  when any item reaches 0 remaining" and also lists ELT (91.207), transponder (91.413) and
  pitot-static (91.411). → Only annual and 100-hour ground the aircraft (FR_20). Other items
  show status "Overdue" in the summary but do not ground it. (FR_05 "Due soon / Overdue".)
  *Affects:* FR_20, FR_05. *Spec revision:* Yes → S-6.
- **D-07 — FR_22 (Finding: gap).** No requirement lets anyone close or clear a squawk
  (Appendix A Q8 asks "who is allowed to clear a squawk" but no FR answers it). → Squawks are
  stored with status Open; closing squawks is not built in v1 (AGENTS §8: no features the spec
  does not ask for). Mechanics can list them (`GET /api/squawks`, Table 1 "Squawks" menu).
  *Affects:* FR_22. *Spec revision:* Yes → S-7.
- **D-08 — FR_09 (Finding).** "It shall not confirm a booking that overlaps a confirmed booking
  or maintenance block … Instead, it shall offer a standby booking, which is confirmed … if the
  confirmed booking is canceled." A standby on a maintenance block can never be confirmed by a
  cancellation. → Standby is offered (`standbyOffered: true`) only when the conflict is with
  confirmed bookings. Maintenance blocks and other users' holds return 409 without a standby
  offer. (FR_09 "overlaps a maintenance block", FR_10 tests.)
  *Affects:* FR_09. *Spec revision:* Yes → S-8 (FR_09 Partial).
- **D-09 — FR_12 vs Section 2.1/2.2 (Finding).** The CFI view mentions "accept/decline student
  instruction requests" and "adjusting availability", but FR_12 only says a renter can add a CFI
  "who is available". → A CFI is available when they have no overlapping confirmed booking (as
  CFI or as pilot). No CFI accept/decline step and no CFI availability calendar in v1.
  *Affects:* FR_12. *Spec revision:* Yes → S-9 (FR_12 Partial).
- **D-10 — Payment (Finding).** Section 2.1/2.6 and Appendix A Q16 call payment crucial, but no
  FR requires it. → Not built (AGENTS §5). FR_26 only calculates and stores the charge.
  *Affects:* none (Sections 2.1, 2.6; FR_26). *Spec revision:* Yes → S-10.
- **D-11 — Plane Owner (Finding).** Section 2.1/2.2 describe a Plane Owner user with no FR and
  not in FR_02. → Not built (team decision, AGENTS §6). Creating a "Plane Owner" account → 400.
  *Affects:* FR_02. *Spec revision:* Yes → S-11.
- **D-12 — Appendix A Q3, Q9, Q11, Q14 (Finding: not in FRs).** Seaplane type ratings, booking
  horizon (~1 year) and maximum length (~3 weeks), the overnight minimum charge, wet-rate fuel
  reimbursement, weather notifications, and text-message notifications are mentioned by the
  owner but are in no FR. → Not built and not enforced.
  *Affects:* FR_08 (and owner wishes with no FR). *Spec revision:* Yes → S-12.
- **D-13 — FR_23 (Finding: wording).** "Email the Mechanic" is singular; there can be several
  Mechanic accounts. → Every user with role Mechanic gets the email. (FR_23 test.)
  *Affects:* FR_23. *Spec revision:* Yes → S-13.
- **D-14 — QR_02 second fit criterion and QR_03 (Finding: not testable here).** "0 double
  bookings in the first 3 months of operation" and the 10-pilot usability test / 1-month survey
  need real operation and real users. → Not automated. QR_03's click count is a Phase 3
  Playwright test; the manual usability test is for the team.
  *Affects:* QR_02, QR_03. *Spec revision:* Yes → S-14 (Partial, Environment).
- **D-15 — AS8, Section 2.6.** An external email service is a dependency, but the project must
  run with no external services. → Every email is written to the `outbox` table (AGENTS §5)
  with the requirement ID, and shown on the Demo tools page.
  *Affects:* FR_18, FR_23, FR_24. *Spec revision:* Yes → S-15 (Partial, Environment).

#### Interpretations made to write the tests

##### Dates, times and API shape
- **D-20 — FR_07, FR_08, FR_10.** Times are **local** strings `YYYY-MM-DDTHH:MM` (no time
  zone), stored as text so they compare correctly in SQL. Tests build times with local `Date`
  objects, so they pass in any time zone (the team uses PST; CI may use UTC). The test clock
  starts Monday 2027-02-01 08:00, far from DST changes.
  *Affects:* FR_07, FR_08, FR_10. *Spec revision:* Yes → S-16 (definition).
- **D-21 — FR_05, FR_15, FR_16, FR_20.** A due/expiration date is valid **through the end of
  that day**; it has passed from 00:00 the next day. `daysRemaining` = due date − today in
  calendar days.
  *Affects:* FR_05, FR_15, FR_16, FR_20. *Spec revision:* Yes → S-16 (definition).
- **D-22 — FR_17, spec 3.1.** A booking blocked by a pilot or aircraft rule returns **422**; a
  slot conflict returns **409**. Both use one "blocked" body: `error` (names the tail number
  and, for 422, cites a regulation), `reasons[]` (`code`, `message`, `regulation`, `item`) listing
  **every** failed rule, and `nextStep`. Regulation strings are `"14 CFR 61.31"` etc.; tests
  accept a paragraph suffix (e.g. `61.31(f)` as in the mock-up). Slot conflicts have
  `regulation: null`. See `docs/API.md`.
  *Affects:* FR_17. *Spec revision:* No (implementation detail; the spec is fine).
- **D-23 — FR_02.** Role values are exactly `"Renter Pilot"`, `"CFI"`, `"Mechanic"`,
  `"Administrator"`. Lower-case aliases, empty strings, arrays and unknown roles → 400.
  Emails are unique and case-insensitive (duplicate → 409).
  *Affects:* FR_02. *Spec revision:* No (implementation detail; the spec is fine).
- **D-24 — FR_01.** Wrong password and unknown email both return 401 with the same message
  (no account enumeration). All other `/api` routes return 401 when not logged in; unknown
  routes return 401 before 404, so a self-sign-up path answers 401 or 404.
  *Affects:* FR_01. *Spec revision:* No (implementation detail; the spec is fine).

##### Scheduling
- **D-30 — FR_07.** The week view is Monday 00:00 to the next Monday 00:00. The calendar shows
  confirmed and closed bookings and maintenance blocks; cancelled bookings and standby
  requests are not shown. `GET /api/schedule` returns every aircraft for the booking grid.
  *Affects:* FR_07. *Spec revision:* No (implementation detail; the spec is fine).
- **D-31 — FR_08.** A start time earlier than now → 400 (start equal to now is allowed). Only
  minutes :00 and :30 are accepted. No minimum/maximum length (D-12).
  *Affects:* FR_08. *Spec revision:* No (booking limits are in S-12).
- **D-32 — FR_09.** A standby request is stored only if the pilot is eligible at request time
  (an ineligible pilot is blocked with 422, same as a booking). If the requested slot is free,
  a `standby: true` request is simply confirmed. On cancellation, overlapping standby requests
  are tried in `requested_at` order (then id); each is re-checked for eligibility,
  airworthiness and overlap; a request that fails stays `standby` (it is skipped, not deleted).
  *Affects:* FR_09, FR_16. *Spec revision:* Yes → S-8.
- **D-33 — FR_10.** A hold is created by `POST /api/holds`; it is active while `now <= expiresAt`
  (expired when `now > expires_at`, AGENTS §5). Holds do not check pilot eligibility (the booking
  does). A user's own hold never blocks that user, and booking the slot releases it. A user has
  at most one active hold (a new hold releases the old one). Holds on a booked slot, a
  maintenance block or a grounded aircraft are refused. Tests check 4:59 (held) and 5:01 (free).
  *Affects:* FR_10. *Spec revision:* No (implementation detail; the spec is fine).
- **D-34 — FR_11.** "Future booking" = `now < start`. A booking that has started cannot be
  cancelled (400). A renter may also withdraw their own standby request. No cancellation
  policy (Q9) is enforced.
  *Affects:* FR_11. *Spec revision:* Yes → S-16 (define "future booking").
- **D-35 — FR_12.** The CFI can be chosen when booking or added later. A busy CFI → 409
  `CFI_UNAVAILABLE`, and nothing is stored. Bookings where the user is the CFI appear in that
  CFI's "My Bookings" with `myRole: "cfi"`.
  *Affects:* FR_12. *Spec revision:* No (implementation detail; the spec is fine).
- **D-36 — QR_02, FR_09.** A Mechanic/Admin maintenance block that overlaps a confirmed
  booking is refused (409), because QR_02 forbids storing an overlapping booking and block.
  *Affects:* QR_02, FR_09. *Spec revision:* No (follows from QR_02).

##### Eligibility
- **D-40 — FR_16 (safety interpretation).** Date-based rules are checked against the **flight**,
  not only today: a currency item or annual inspection that expires before the booking ends
  blocks that booking (codes `MEDICAL`, … `ANNUAL_OVERDUE`). The 100-hour rule and manual
  grounding use the current state (future Hobbs time is unknown). Rationale: QR_01 says never
  confirm a booking for a pilot who lacks a current credential. (FR_16 "expires before the
  booked flight", FR_20 "after the annual due date", QR_01 scenarios.)
  *Affects:* FR_16, FR_20, QR_01. *Spec revision:* Yes → S-17.
- **D-41 — FR_16.** A currency item that is not on file counts as not current and blocks
  ("Not on file", spec 3.1 Output colours). A Pending or Rejected endorsement does not count.
  *Affects:* FR_16. *Spec revision:* Yes → S-17.
- **D-42 — FR_13.** Allowed files: extension `.pdf/.jpg/.jpeg/.png` **and** MIME type
  `application/pdf`, `image/jpeg`, `image/png`. 10 MB = 10,485,760 bytes; exactly 10 MB is
  accepted; larger → 400 or 413. Upload types are `certificate`, `medical`, `endorsement`
  (FR_13) plus `flight_review` and `landings_90_day` so FR_15 dates can be supplied. Renter
  Pilots and CFIs may upload. The owner, any CFI and Administrators can open a document; other
  renters cannot.
  *Affects:* FR_13, FR_15. *Spec revision:* Yes → S-18.
- **D-43 — FR_15.** A medical, flight-review or 90-day-landings upload must include
  `expiresOn` (400 otherwise). A newer upload replaces the stored date. Labels: Current, Due
  soon (≤ 30 days), Expired, Not on file.
  *Affects:* FR_15. *Spec revision:* No (implementation detail; the spec is fine).
- **D-44 — FR_18.** "30 days before" = a reminder is sent when 0 < (expiration − today) ≤ 30
  days and none was sent yet for that user + item + expiration date. So it goes out on day 30,
  and a reminder missed because the job did not run is still sent once. Endorsements do not
  expire, so they get no reminder. `runDailyJobs()` also runs on every login (AGENTS §5).
  *Affects:* FR_18. *Spec revision:* Yes → S-20.

##### Airworthiness and billing
- **D-50 — FR_19.** Grounding requires a non-blank reason (shown as `statusReason`). Returning
  to service clears only the manual grounding; an overdue annual/100-hour keeps the aircraft
  Grounded until a Mechanic records the new inspection.
  *Affects:* FR_19. *Spec revision:* No (implementation detail; the spec is fine).
- **D-51 — FR_20.** 100-hour limit reached when current Hobbs − last 100-hour Hobbs ≥ 100.0.
  An aircraft with no annual date or no last-100-hour Hobbs on record is Grounded ("not
  recorded") until a Mechanic enters them. Maintenance "Due soon" = ≤ 30 days or ≤ 10.0 hours
  (the mock-up shows 8.4 hours as DUE SOON).
  *Affects:* FR_20, FR_05. *Spec revision:* Yes → S-6.
- **D-52 — FR_05.** Mechanics (and Administrators) enter inspection dates and the last
  100-hour Hobbs; a last-100-hour Hobbs above the current Hobbs is rejected (400). The current
  Hobbs changes only when a flight is closed (or when an Administrator creates the aircraft).
  *Affects:* FR_05. *Spec revision:* No (implementation detail; the spec is fine).
- **D-53 — FR_21.** Only the booking's pilot closes it, only after it has started, and only
  once. Starting Hobbs = the aircraft's current Hobbs at closing. Ending Hobbs must be a number
  ≥ the current Hobbs (equal is allowed: 0.0 hours).
  *Affects:* FR_21. *Spec revision:* Yes → S-21 (superseded in part by D-111).
- **D-54 — FR_22.** Any logged-in user may report a squawk (FR_22 names renters; the menus give
  Mechanics a Squawks page). Description must not be blank.
  *Affects:* FR_22. *Spec revision:* No (implementation detail; the spec is fine).
- **D-55 — FR_24.** "Future booking" = confirmed or standby booking with `start > now`. Grounding
  does not cancel bookings (the renter decides; not in any FR). Each grounding episode
  notifies each renter once: manual grounding notifies immediately; automatic grounding is
  notified by the close that caused it or by `runDailyJobs()`, never twice
  (`grounding_events` table).
  *Affects:* FR_24. *Spec revision:* Yes → S-15, S-16.
- **D-56 — FR_25.** Removing an aircraft is a soft delete (bookings and charges keep their
  history). An aircraft with a future confirmed/standby booking cannot be removed (409),
  because FR_11 only lets renters cancel their own bookings. Required fields: tail number,
  make/model, hourly rate (≥ 0). Tail numbers are unique, case-insensitive.
  *Affects:* FR_25. *Spec revision:* No (implementation detail; the spec is fine).
- **D-57 — FR_26.** Charge = (ending − starting Hobbs) × the hourly rate **at closing**,
  rounded to the nearest cent, stored as integer cents (`charge_cents`).
  *Affects:* FR_26. *Spec revision:* Yes → S-21 (state which rate applies).

##### Test infrastructure
- **D-60 — AGENTS §5.** `createApp` takes an extra optional `uploadDir` so tests can use a
  temporary folder, and exposes `app.locals.db`, `app.locals.clock` and
  `app.locals.runDailyJobs()`.
  *Affects:* none (AGENTS.md §5 createApp). *Spec revision:* No (test infrastructure, not a requirement).
- **D-61 — Fixtures.** Test fixtures insert users, aircraft, credentials, bookings and blocks
  directly into the database (so they do not depend on unimplemented routes or the demo seed).
  This makes `src/db/schema.sql` part of the test contract. Fixtures hash passwords with bcrypt
  cost 4 for speed; the app must use cost ≥ 10.
  *Affects:* all (test fixtures). *Spec revision:* No (test infrastructure, not a requirement).
- **D-62 — QR_01.** "At least one invalid booking per Part 61 and Part 91 rule in Table 2" is
  covered by 25 scenarios (each endorsement missing/pending/rejected/wrong, each currency item
  expired/missing/expiring before the flight, grounded, annual overdue or expiring before the
  flight, 100-hour reached/exceeded, and combinations), each tried 3 times = 75 invalid
  requests. 50 valid requests use 5 aircraft and 3 pilots, including edge cases (currency and
  annual valid through the flight day, 0.1 hours left before the 100-hour inspection, a
  pending endorsement next to an approved one).
  *Affects:* QR_01. *Spec revision:* No (the fit criterion is met as written).
- **D-63 — QR_02.** The load test runs on a real HTTP port with a temporary database file and
  100 logged-in renters. "Offered a standby booking" = HTTP 409 with `standbyOffered: true`.
  The fit criterion says the requests arrive within 1 second; the test also asserts each round
  of 100 parallel requests *completes* within 1 second (TEST_PLAN.md) and logs the time.
  *Affects:* QR_02. *Spec revision:* Yes → S-14.
- **D-64 — Phase 1 stubs.** Every API route, and every unknown `/api` path, returns 501 in
  Phase 1, and `runDailyJobs()` throws, so every test is red for the right reason. Phase 2
  replaces the catch-all with 401/404.
  *Affects:* none (Phase 1 stubs). *Spec revision:* No (test infrastructure, not a requirement).

### Phase 2 (build)

- **D-70 — FR_05.** When a maintenance item (annual, ELT, transponder, pitot-static, last
  100-hour Hobbs) has not been recorded, its summary fields are `null` (API.md) and its
  `status` is `"Not recorded"`, so the page can still show a text label (spec 3.1 Output).
  A missing annual or 100-hour record also grounds the aircraft (D-51).
  *Affects:* FR_05. *Spec revision:* No (implementation detail; the spec is fine).
- **D-71 — FR_25.** Tail numbers are trimmed and stored in upper case (`n12345` → `N12345`),
  matching the case-insensitive uniqueness rule (D-56). A removed (soft-deleted) aircraft
  keeps its tail number, so re-adding the same tail returns 409; the message says it belongs
  to a removed aircraft.
  *Affects:* FR_25. *Spec revision:* No (implementation detail; the spec is fine).
- **D-72 — FR_25, DP8.** An Administrator may correct `currentHobbs` with `PUT /api/aircraft/:id`,
  but never to a lower value (a Hobbs meter never counts down, DP8) → 400. Admin edits to
  inspection fields are recorded as a maintenance update (who/when), like the Mechanic's.
  *Affects:* FR_25 (DP8). *Spec revision:* No (implementation detail; the spec is fine).
- **D-73 — FR_25.** "Future booking" for the remove check = a confirmed or standby booking
  whose end is after now, so a flight in progress also prevents removal.
  *Affects:* FR_25. *Spec revision:* No (implementation detail; the spec is fine).
- **D-74 — FR_26 (schema).** `bookings` gets one new nullable column, `hourly_rate_cents`, to
  store the rate used when the booking is closed (API.md returns `hourlyRate` = "rate used",
  and the rate can change later, D-57). It is added to `schema.sql`, and `src/db/index.js`
  adds it with `ALTER TABLE` to a database created before it. Test fixtures are unaffected.
  *Affects:* FR_26. *Spec revision:* No (implementation detail; the spec is fine).
- **D-75 — FR_16, FR_17 (build order).** The Group 3 tests for eligibility book through
  `POST /api/bookings`, so the whole create-booking path (input checks, eligibility, CFI and
  slot conflicts, standby, one `BEGIN IMMEDIATE` transaction) was built in Group 3. Group 4
  adds holds, calendars, cancellation with standby promotion and CFI changes.
  *Affects:* FR_16, FR_17. *Spec revision:* No (implementation detail; the spec is fine).
- **D-76 — FR_16, FR_17.** A blocked booking's `error` lists the message of every failed rule
  (each one names the aircraft or credential and ends with its regulation), so the single
  sentence shown to the user is complete. `nextStep` combines one step per kind of failure.
  An eligibility `check` for a currency item reports its credentials-page `status` (Current,
  Due soon, Expired, Not on file) and `ok: false` also when it expires before the flight ends.
  *Affects:* FR_16, FR_17. *Spec revision:* No (implementation detail; the spec is fine).
- **D-77 — FR_10, FR_19.** A hold on a grounded aircraft (manual or automatic) returns **422**
  with the airworthiness reasons, because the airworthiness rule is the real reason (API.md
  allows 422 or 409). A hold that conflicts with a booking, block or another hold returns 409
  with the blocked body.
  *Affects:* FR_10, FR_19. *Spec revision:* No (implementation detail; the spec is fine).
- **D-78 — FR_09.** When standby requests are promoted, a request is also skipped (stays
  `standby`) if its start time has already passed, or if its chosen CFI has meanwhile become
  busy (FR_12). Other renters' active holds do not stop a promotion: the standby request was
  made first. The promoted renter is not emailed, because no FR requires a booking
  confirmation email (Appendix A Q1 asks for one; listed with D-12 as owner wishes not in an FR).
  *Affects:* FR_09, FR_12. *Spec revision:* Yes → S-8, S-12 (booking confirmation email).
- **D-79 — FR_12.** A CFI can be added (or replaced) on the renter's own `confirmed` or
  `standby` booking that has not ended. The CFI is checked against the booking's whole period.
  *Affects:* FR_12. *Spec revision:* No (implementation detail; the spec is fine).
- **D-80 — FR_07, D-36.** A maintenance block follows the booking time rules: 30-minute steps,
  end after start, and it cannot start in the past. A block may overlap another block.
  Standby requests that overlap a new block are kept; they can only be promoted if the block
  is gone (they never are confirmed on top of a block).
  *Affects:* FR_07. *Spec revision:* Yes → S-19.
- **D-81 — FR_19, FR_24.** Grounding an aircraft that a Mechanic has already grounded only
  updates the reason; renters are not emailed again (same grounding episode). Each manual
  grounding is recorded in `grounding_events` (cause `manual`), ended by return to service.
  *Affects:* FR_19, FR_24. *Spec revision:* No (implementation detail; the spec is fine).
- **D-82 — FR_20, FR_24.** Automatic grounding episodes (`annual`, `hundred_hour`) are kept in
  step whenever the aircraft changes: after a flight is closed, after maintenance data or an
  aircraft is edited, and by `runDailyJobs()`. A new episode notifies renters with future
  bookings once; an episode ends when the inspection is recorded. A missing annual or
  100-hour record counts as an episode too (D-51), so an aircraft added without inspection
  data notifies anyone who somehow has a booking on it. `runDailyJobs()` returns
  `groundingNotices` = number of renter emails sent.
  *Affects:* FR_20, FR_24. *Spec revision:* Yes → S-20 (timing).
- **D-83 — FR_21, FR_26.** `endingHobbs` may be a JSON number or a numeric string (from an HTML
  form); blank, non-numeric and negative values → 400. Hobbs hours are rounded to hundredths
  before multiplying by the rate, so floating-point noise (1234.7 − 1233.4) never changes the
  charge; the charge is then rounded to the nearest cent.
  *Affects:* FR_21, FR_26. *Spec revision:* No (implementation detail; the spec is fine).
- **D-84 — FR_23, FR_24, FR_18.** Email texts: each names the aircraft or credential, the reason
  or date, the regulation where there is one, and what the user can do next (spec 3.1). The
  FR_24 email says the booking was kept, not cancelled. `GET /api/squawks` leaves out squawks
  of removed aircraft.
  *Affects:* FR_18, FR_23, FR_24. *Spec revision:* No (implementation detail; the spec is fine).
- **D-85 — QR_02 (defence in depth).** Besides the `BEGIN IMMEDIATE` transactions (which make
  the QR_02 tests pass), `schema.sql` adds three SQLite triggers that refuse to store an
  overlapping confirmed/closed booking, a standby promoted onto an overlap, or a maintenance
  block over a booking ("The system shall never store …"). If a trigger ever fires, the API
  answers 409 instead of 500. Test fixtures never insert overlaps, so no test changed. The
  transactions were also checked outside the test suite with 8 separate processes (separate
  SQLite connections, one database file) sending 200 requests for one slot, 3 times: exactly 1
  confirmed each time.
  *Affects:* QR_02. *Spec revision:* No (implementation detail; the spec is fine).
- **D-86 — Demo tools and seed (DEMO_PLAN.md, not a requirement).** The seed is built relative to
  the clock's "today". `npm start` seeds when `data/aero.db` does not exist **or has no users**
  (e.g. an empty file). The running app uses real time + `settings.demo_offset_ms` (ignored when
  `NODE_ENV=production`); jumps add 1 hour / 24 hours / 30 × 24 hours. Reset demo data runs
  on the live server (empties every table and `data/uploads`, reseeds at real time, runs the
  daily jobs) and logs the caller out because user ids change. `GET /api/demo/accounts` is the
  only API route besides login that needs no session (login page "Demo accounts", not in
  production). Seeded N55555 is grounded with no future bookings, so no FR_24 email is in the
  seed outbox; the outbox starts empty.
  *Affects:* none (Demo tools, seed). *Spec revision:* No (demo aid from DEMO_PLAN.md, not a requirement).

### Phase 3 (user interface)

- **D-90 — Playwright set-up (TEST_PLAN.md "Browser tests").** `npm run test:e2e` starts the app
  with `tests/e2e/start-server.js` on port 3100 (`E2E_PORT` to change it) with a **temporary**
  database and upload folder, so `data/aero.db` is never touched. To allow this, `src/server.js`
  reads two optional environment variables, `AERO_DB_PATH` and `AERO_UPLOAD_DIR` (defaults
  unchanged: `data/aero.db`, `data/uploads`). No API behaviour changed. Every browser test
  first logs in as the admin through the API and calls `POST /api/demo/reset`, so each test
  starts from the DEMO_PLAN.md seed. The tests run one at a time (one shared database). Seed
  dates are relative to today, so tests that book use **tomorrow**, which has the seeded
  bookings and the N24680 maintenance block, whatever time of day the tests run.
  *Affects:* none (Playwright set-up). *Spec revision:* No (test infrastructure, not a requirement).
- **D-91 — QR_03 click count (Finding: the fit criterion does not say what counts).** Counting
  starts on the first page shown after login ("a logged-in renter") and stops when the
  **Confirm Booking** button is visible and enabled. Each click or tap = 1; choosing from a
  native drop-down = 2 (open + choose); scrolling and typing are not counted (the path needs no
  typing). The measured path goes to **tomorrow** (one "Next day" click), which is the
  worst case: a booking for later today needs one click less. Measured at 1280×800 (mouse)
  and 360×740 (touch), the two viewports in TEST_PLAN.md.
  *Affects:* QR_03. *Spec revision:* Yes → S-14.
- **D-92 — Playwright browser download.** Where `npx playwright install chromium` cannot
  download its browser (it failed in the AI's sandbox: the download host is blocked), the
  config accepts an already installed Chromium through the optional `PW_CHROMIUM_PATH`
  environment variable. On a normal Mac, `npx playwright install chromium` once is enough
  and the variable is not needed.
  *Affects:* none (Playwright browser download). *Spec revision:* No (test infrastructure, not a requirement).
- **D-93 — FR_10, FR_16, Figure 1 (booking panel).** Tapping an open time on the Schedule grid
  fills in the booking panel (aircraft, start, a 1-hour end, or 30 minutes if the next half hour
  is taken), **holds the slot for 5 minutes** (countdown shown) and runs the eligibility check.
  **Confirm Booking is enabled only when the pilot is eligible and the slot is held**, so the
  check always runs before a booking can be confirmed (Figure 1). If the pilot is not eligible,
  the hold is released at once and the panel shows "Booking blocked: …" with every reason, its
  regulation and what to do next (FR_17). When the hold runs out the renter selects the time
  again. Leaving the page releases the hold.
  *Affects:* FR_10, FR_16 (Figure 1). *Spec revision:* No (implementation detail; the spec is fine).
- **D-94 — FR_09 (standby in the UI).** Tapping a booked time (or choosing an overlapping time in
  the panel) shows "… is already booked …" and a **Request Standby** button, only when the API
  offers standby (`standbyOffered`) and the pilot is eligible. A slot that another renter is
  holding shows why ("being held by another renter until hh:mm") and no standby (D-08).
  *Affects:* FR_09. *Spec revision:* No (follows D-08 / S-8).
- **D-95 — FR_07, spec 3.1 Screen format.** The day grid shows every aircraft from 06:00 to 22:00
  in 30-minute rows; the week view shows one aircraft (chosen from a drop-down) for Monday to
  Sunday. Other times can still be chosen with the panel's drop-downs (00:00–23:30). On a phone
  the grid scrolls sideways inside its box ("Swipe the grid sideways…"); the page itself never
  scrolls sideways, and the booking panel stacks below the grid. Grounded aircraft, maintenance
  blocks and past times are shown with a text label ("Grounded", "Maintenance") and cannot be
  selected (`aria-disabled`).
  *Affects:* FR_07, Section 3.1. *Spec revision:* No (implementation detail; the spec is fine).
- **D-96 — FR_13, FR_14, Figure 3 (Finding).** The upload mock-up has an "Endorsing CFI"
  drop-down and "R. Nguyen has been notified", but no FR says a particular CFI reviews an upload
  or is notified (FR_14: any CFI approves it; FR_23 is the only "email on upload-like" rule and
  it is for squawks). → The form has no CFI drop-down; every CFI sees pending uploads under
  Endorsement Reviews. No email is sent.
  *Affects:* FR_13, FR_14 (Figure 3). *Spec revision:* Yes → S-22.
- **D-97 — FR_15, Figure 3 (Finding).** Figure 3 lists "Private Pilot - ASEL, 61.103, Approved",
  but no FR stores, approves or checks the pilot certificate (FR_16 checks endorsements and the
  three currency items). → The status table shows the three currency items (FR_15) and the three
  endorsements (FR_16). An uploaded certificate (FR_13) is listed under "My uploads" without a
  status. Currency items expiring within 30 days show "Expires in N days" in amber (as in the
  mock-up), otherwise Current / Expired / Not on file.
  *Affects:* FR_15 (Figure 3). *Spec revision:* Yes → S-22.
- **D-98 — spec 3.1 Output (booking status colours).** Section 3.1 fixes the colours for aircraft
  and credential status only. Booking statuses use the same three colours with a text label:
  Confirmed and Closed green, Standby amber, Cancelled red. Maintenance items: OK green, Due soon
  amber, Overdue / Not recorded red. An open squawk is amber ("Open").
  *Affects:* Section 3.1. *Spec revision:* Optional → S-24.
- **D-99 — FR_11, spec 3.1 (confirmations).** Cancelling a booking asks "Cancel this booking?"
  inline (Yes, cancel it / No, keep it) instead of a browser dialog. Every completed action shows
  a green confirmation (role `status`) with the API's message; every error shows what was
  blocked and why, then "What you can do next:". "Report squawk" in My Bookings opens the
  aircraft page, which has the squawk form (one form for FR_22). The UI's "today" is the app's
  clock (real time + demo offset) when the Demo tools are on, otherwise the browser's clock.
  *Affects:* FR_11, Section 3.1. *Spec revision:* No (implementation detail; the spec is fine).
- **D-100 — test fix, `status-labels.spec.js` (not a requirement change).** The credentials test
  logged out and at once opened the login page, while the app was itself navigating to the
  login page after logging out; this failed now and then (`net::ERR_ABORTED`). The test now waits
  for the login page after "Log out" before logging in again, as the FR_01 logout test already
  did. No assertion changed.
  *Affects:* none (test fix). *Spec revision:* No (test infrastructure, not a requirement).
- **D-101 — FR_14 (Endorsement Reviews).** The CFI opens the uploaded file from a link labelled
  "Open uploaded file": `GET /api/endorsements/pending` returns the document id but not its file
  name, and the API is not changed in Phase 3. The step-3 browser test was written expecting
  the file name; its expected link text was changed to "Open uploaded file" before the page
  existed (no behaviour required by the spec changed). The CFI types the certificate number for
  every approval (FR_14 "enters a CFI certificate number"); the stored number of the CFI account
  is not exposed by the API, so it is not pre-filled. Reject takes an optional note.
  *Affects:* FR_14. *Spec revision:* Yes → S-2.
- **D-102 — FR_05, FR_07, FR_19, Table 1 (Administrator and maintenance).** Table 1 gives
  Maintenance only to the Mechanic, but AGENTS.md §6 and the API let Administrators record
  inspection data and maintenance blocks. → The Maintenance page is in the Mechanic's menu; an
  Administrator reaches it from the "Maintenance" button on Aircraft & Rates (the Administrator's
  menu is unchanged). For an Administrator the page has **no Ground / Return to service
  buttons** (FR_19: only a Mechanic). "Return to service" is shown only while the aircraft is
  grounded; if an inspection is still overdue the page says it stays grounded and what to do.
  *Affects:* FR_05, FR_07, FR_19 (Table 1). *Spec revision:* Yes → S-19, S-22.
- **D-103 — FR_07 (Finding: gap).** No FR or API route lets anyone edit or delete a maintenance
  block. → The Maintenance page adds blocks and lists the next two weeks' blocks; removing one is
  not built. A block over a confirmed booking is refused and the message names the booking (QR_02).
  *Affects:* FR_07. *Spec revision:* Yes → S-19.
- **D-104 — FR_02, FR_25 (admin pages).** Users lists every account and creates accounts with a
  role drop-down of exactly the four FR_02 roles (a CFI certificate number field appears for
  CFI). No FR asks to edit or delete accounts or reset passwords, so those are not built.
  Aircraft & Rates adds, edits and removes aircraft; on edit the tail number is read-only (it
  identifies the aircraft) and the current Hobbs can only go up (D-72). Required endorsements are
  check boxes. Remove asks "Yes, remove it / No, keep it"; an aircraft with future bookings is
  refused with the reason and the next step (D-56).
  *Affects:* FR_02, FR_25. *Spec revision:* Yes → S-23.
- **D-105 — FR_22 (Squawks page).** The Mechanic's Squawks page lists all open squawks, newest
  first, with a link to the aircraft's Maintenance page (to ground it or record the repair).
  There is still no "close squawk" (D-07).
  *Affects:* FR_22. *Spec revision:* Yes → S-7.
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
  *Affects:* none (Demo tools / Outbox pages). *Spec revision:* No (demo aid from DEMO_PLAN.md, not a requirement).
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
  *Affects:* none (DEMO_PLAN.md §3 step 5; sessions). *Spec revision:* No (demo aid from DEMO_PLAN.md, not a requirement).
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
  *Affects:* all (DEMO_PLAN.md §3 walkthrough). *Spec revision:* No (demo aid from DEMO_PLAN.md, not a requirement).

### Phase 4 (verification and documentation)

- **D-109 — all FR_01–FR_26, QR_01–QR_03 (verification method).** Phase 3 marked a requirement
  Met when its tests passed. Phase 4 asked whether the tests prove the **wording** of the spec;
  where they prove a weaker version, the requirement is now Partial with its cause (Spec, Agent or
  Environment) in `REQUIREMENTS_STATUS.md`. The clean run was done from a fresh `npm ci` of the
  committed code in the AI's Linux sandbox. Two sandbox-only work-arounds were used, with no change
  to the repo: `better-sqlite3` was compiled against the local Node headers
  (`npm_config_nodedir`), because the sandbox cannot download them, and Playwright used an
  installed Chromium through `PW_CHROMIUM_PATH` (D-92). Result before the B-1 fix: 188/188 API,
  44/44 browser tests.
  *Affects:* all requirements (status only). *Spec revision:* No (findings are S-1 … S-24).
- **D-110 — FR_18, FR_24 (Finding: daily jobs only run on start-up, login and Demo tools).**
  AGENTS.md §5 says time rules are evaluated when data is read and `runDailyJobs()` runs on
  start-up, on every login and from Demo tools, with no timers. Booking rules are therefore always
  up to date (an aircraft whose annual has passed is unbookable at once, QR_01), but the FR_18
  reminder and the FR_24 notice for an annual-date grounding are only written when the job runs.
  Logins last until the browser is closed (D-107), so on a day when nobody logs in they are late
  (a missed reminder is still sent once later, D-44). → Not changed in Phase 4 (a timer would go
  against AGENTS.md §5 and add a feature). FR_18 and FR_24 are Partial; a daily scheduled job is
  recommended for a real deployment.
  *Affects:* FR_18, FR_24. *Spec revision:* Yes → S-20.
- **D-111 — FR_21, FR_26 (bug B-1, found and fixed in Phase 4).** *Bug:* closing a booking took
  the starting Hobbs from the aircraft's current Hobbs, so flights on one aircraft had to be
  closed in the order flown. Found with an API probe: Jordan flew 1000.0 → 1001.5 and Pat flew
  1001.5 → 1003.0; Pat closed first and was charged 3.0 h ($300 at $100/h) for a 1.5 h flight,
  and Jordan's true ending Hobbs 1001.5 was then refused as "below the current Hobbs 1003.0". The
  seed data has exactly this risk (Jordan's past flight waits to be closed). Reported at Phase 4
  checkpoint 1 and fixed after the team typed `continue`.
  *Test first:* three new API tests in `tests/airworthiness.test.js`
  (describe "FR_21 / FR_26 Flights on one aircraft closed out of order (bug B-1)"): out-of-order
  closing charges each renter only their own hours; a later flight cannot be closed without its
  starting Hobbs while an earlier flight is open; readings that overlap a neighbouring closed flight
  are refused. All three failed before the fix (Pat's starting Hobbs was recorded as 1000.0; the
  close without a starting Hobbs returned 200) and pass after it. No existing test changed.
  *Fix:* `POST /api/bookings/:id/close` takes an optional `startingHobbs`
  (`src/services/bookings.js` `closeBooking`, `src/routes/bookings.js`). Left out, the starting
  Hobbs is the aircraft's current Hobbs, as before. It is **required** (400 that says why) when an
  earlier booking on the aircraft is still open or a later booking is already closed. The readings
  must be in order (start ≤ end), start at or after the previous closed flight's ending Hobbs,
  end at or before the next closed flight's starting Hobbs, and, when no later flight is closed,
  end at or after the current Hobbs (DP8). The aircraft's current Hobbs becomes the highest
  reading, so the 100-hour rule (FR_20) still uses the meter's real value. The My Bookings close
  form has a new optional "Starting Hobbs" field, blank by default (`public/js/bookings.js`), and
  `docs/API.md` describes the field. After the fix: 191/191 API and 44/44 browser tests pass.
  A booking that was never flown (a no-show that nobody cancelled) stays open, so later renters
  on that aircraft must type their starting Hobbs until it is cancelled; no FR covers no-shows
  (S-12).
  *Affects:* FR_21, FR_26 (and FR_20 through the current Hobbs). *Spec revision:* Yes → S-21.
