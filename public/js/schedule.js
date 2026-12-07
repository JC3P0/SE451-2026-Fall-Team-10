// Aircraft booking screen (spec Figure 1).
// FR_07 day/week calendar, FR_08 booking in 30-minute steps, FR_09 standby, FR_10 5-minute hold,
// FR_12 add an available CFI, FR_16/FR_17 eligibility check with reason and regulation, QR_03.
import {
  $, $$, ApiError, HALF_HOURS, addDaysYmd, addMinutes, api, appNow, badge, esc, fillSelect, localDT, longDate, page,
  parseLocal, show, showOk, startPage, ymd,
} from './common.js';

const user = await startPage('Schedule', ['Renter Pilot', 'CFI', 'Administrator']);
const renter = user.role === 'Renter Pilot';
const params = new URLSearchParams(location.search);
const { aircraft: fleet } = await api('/aircraft');
const byId = new Map(fleet.map((a) => [String(a.id), a]));

const GRID_FIRST = '06:00'; // the grid shows 06:00-22:00; other times can be chosen in the panel
const GRID_LAST = '21:30';
const GRID_TIMES = HALF_HOURS.filter((t) => t >= GRID_FIRST && t <= GRID_LAST);

const state = {
  date: params.get('date') || ymd(await appNow()),
  view: params.get('view') === 'week' ? 'week' : 'day',
  focus: params.get('aircraft') && byId.has(params.get('aircraft')) ? params.get('aircraft')
    : String((fleet.find((a) => a.status === 'Airworthy') || fleet[0] || {}).id ?? ''),
  columns: [], // [{ key, tail, aircraftId, date, status, bookings, blocks }]
  hold: null, // { id, expiresAt }
  holdOk: false,
  eligible: false,
  standby: false,
  seq: 0,
  timer: null,
};

// ---------------------------------------------------------------- layout

page(`
  <h1>Schedule</h1>
  <div class="cols">
    <section class="box col-main" id="schedule-box">
      <div class="sched-head">
        <h2 id="schedule-date" data-date=""></h2>
        <div class="sched-tools">
          <button type="button" class="btn small" id="prev">◀ Previous day</button>
          <input type="date" id="schedule-pick" aria-label="Go to date">
          <button type="button" class="btn small" id="next">Next day ▶</button>
          <span class="seg" role="group" aria-label="Calendar view">
            <button type="button" class="btn small" id="view-day">Day</button>
            <button type="button" class="btn small" id="view-week">Week</button>
          </span>
        </div>
      </div>
      <div id="week-pick" hidden>
        <label for="week-aircraft">Aircraft shown in the week view</label>
        <select id="week-aircraft"></select>
      </div>
      <p class="hint swipe-hint">Swipe the grid sideways to see more aircraft.</p>
      <div class="table-wrap" id="grid-wrap"><table id="schedule-grid"></table></div>
      <div class="legend">
        <span><span class="sw"></span>Open</span>
        <span><span class="sw" style="background:#ccc"></span>Booked</span>
        <span><span class="sw" style="background:#cfe0f5"></span>Your booking</span>
        <span><span class="sw" style="background:#333"></span>Your selection</span>
        <span><span class="sw" style="background:repeating-linear-gradient(45deg,#f8e3e3,#f8e3e3 3px,#fff 3px,#fff 6px)"></span>Maintenance / grounded — cannot be selected</span>
      </div>
      <p class="hint">Grid shows 06:00–22:00. ${renter ? 'Tap an open time to hold it for 5 minutes; times outside the grid can be chosen in the booking panel.' : ''}</p>
    </section>
    <section class="box col-side" id="booking-panel">
      ${renter ? panelHtml() : `<h3>Bookings</h3><p class="muted">Only renter pilots book aircraft (FR_08). ${user.role === 'CFI'
        ? 'A renter adds you as CFI to a booking (FR_12); your bookings are under My Bookings.' : 'Use this calendar to see bookings and maintenance blocks.'}</p>
        <button type="button" class="btn" id="confirm-booking" disabled hidden>Confirm Booking</button>`}
    </section>
  </div>`);

function panelHtml() {
  return `
    <h3>New Booking</h3>
    <label for="bp-aircraft">Aircraft</label>
    <select id="bp-aircraft"></select>
    <div class="row2">
      <div><label for="bp-start-date">Start date</label><input type="date" id="bp-start-date"></div>
      <div><label for="bp-start-time">Start time</label><select id="bp-start-time"></select></div>
    </div>
    <div class="row2">
      <div><label for="bp-end-date">End date</label><input type="date" id="bp-end-date"></div>
      <div><label for="bp-end-time">End time</label><select id="bp-end-time"></select></div>
    </div>
    <label for="bp-cfi">Add instructor (optional)</label>
    <select id="bp-cfi"><option value="">None</option></select>
    <div class="lbl">Eligibility check</div>
    <ul id="eligibility"><li class="muted" style="padding-left:0">Choose a time on the schedule to run the check.</li></ul>
    <p class="hold" id="hold-box" hidden>Time held for you: <span id="hold-timer">5:00</span> (FR_10)</p>
    <div id="bp-message" class="msginfo">Pick an aircraft and an open time on the schedule.</div>
    <div class="actions">
      <button type="button" class="btn pri" id="confirm-booking" disabled>Confirm Booking</button>
      <button type="button" class="btn" id="request-standby" hidden>Request Standby</button>
      <button type="button" class="btn" id="clear-selection">Clear</button>
    </div>`;
}

// ---------------------------------------------------------------- calendar (FR_07)

async function loadCalendar() {
  const { date, view } = state;
  $('#schedule-date').dataset.date = date;
  $('#schedule-date').textContent = view === 'day' ? longDate(date) : `Week of ${longDate(weekStart(date))}`;
  $('#schedule-pick').value = date;
  $('#prev').textContent = view === 'day' ? '◀ Previous day' : '◀ Previous week';
  $('#next').textContent = view === 'day' ? 'Next day ▶' : 'Next week ▶';
  $('#view-day').setAttribute('aria-pressed', String(view === 'day'));
  $('#view-week').setAttribute('aria-pressed', String(view === 'week'));
  $('#week-pick').hidden = view !== 'week';
  const url = new URL(location.href);
  url.searchParams.set('date', date);
  url.searchParams.set('view', view);
  if (state.focus) url.searchParams.set('aircraft', state.focus);
  history.replaceState(null, '', url);

  if (view === 'day') {
    const s = await api(`/schedule?view=day&date=${date}`);
    state.columns = s.aircraft.map((a) => ({
      key: a.tailNumber, tail: a.tailNumber, aircraftId: a.id, date, status: a.status,
      head: `${esc(a.tailNumber)}<span class="sub">${esc(a.makeModel)}</span>${badge(a.status)}`,
      bookings: a.bookings, blocks: a.maintenanceBlocks,
    }));
  } else {
    const a = byId.get(state.focus) || fleet[0];
    const c = await api(`/aircraft/${a.id}/calendar?view=week&date=${date}`);
    const monday = c.from.slice(0, 10);
    state.columns = Array.from({ length: 7 }, (_, i) => {
      const d = addDaysYmd(monday, i);
      return {
        key: d, tail: a.tailNumber, aircraftId: a.id, date: d, status: a.status,
        head: `${esc(longDate(d).replace(/, \d{4}$/, ''))}<span class="sub">${esc(a.tailNumber)}</span>${badge(a.status)}`,
        bookings: c.bookings, blocks: c.maintenanceBlocks,
      };
    });
  }
  await drawGrid();
}

function weekStart(date) {
  const d = parseLocal(`${date}T12:00`);
  return addDaysYmd(date, -((d.getDay() + 6) % 7));
}

const overlaps = (s1, e1, s2, e2) => s1 < e2 && s2 < e1;

function cellState(col, start, now) {
  const end = addMinutes(start, 30);
  if (col.status === 'Grounded') return ['grounded', 'Grounded'];
  if (col.blocks.some((b) => overlaps(start, end, b.start, b.end))) return ['maint', 'Maintenance'];
  const b = col.bookings.find((x) => overlaps(start, end, x.start, x.end));
  if (b) return b.pilotId === user.id || b.cfiId === user.id ? ['mine', 'Your booking'] : ['booked', 'Booked'];
  if (start < now) return ['past', ''];
  return ['open', ''];
}

async function drawGrid() {
  const cols = state.columns;
  const sel = selection();
  const minWidth = 52 + cols.length * 88;
  const now = localDT(await appNow());
  const rows = [];
  for (const t of GRID_TIMES) {
    const cells = [];
    for (const col of cols) {
      const start = `${col.date}T${t}`;
      const [cls, text] = cellState(col, start, now);
      const selected = sel && String(sel.aircraftId) === String(col.aircraftId) && overlaps(start, addMinutes(start, 30), sel.start, sel.end);
      const disabled = ['grounded', 'maint', 'past'].includes(cls);
      const label = `${col.tail} ${show(start)}: ${text || (cls === 'past' ? 'past' : 'open')}`;
      cells.push(`<td class="slot ${cls}${selected ? ' selected' : ''}" data-tail="${esc(col.tail)}" data-aircraft-id="${col.aircraftId}"
        data-start="${start}" data-state="${cls}" role="button" tabindex="${disabled ? -1 : 0}" aria-disabled="${disabled}"
        aria-label="${esc(label)}">${selected ? 'Selected' : esc(text)}</td>`);
    }
    rows.push(`<tr><td class="time">${t}</td>${cells.join('')}</tr>`);
  }
  $('#schedule-grid').style.minWidth = `${minWidth}px`;
  $('#schedule-grid').innerHTML = `<thead><tr><th class="time">Time</th>${cols
    .map((c) => `<th data-tail="${esc(c.tail)}" data-date="${c.date}">${c.head}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody>`;
}

// ---------------------------------------------------------------- booking panel

function selection() {
  if (!renter) return null;
  const aircraftId = $('#bp-aircraft').value;
  const sd = $('#bp-start-date').value;
  const ed = $('#bp-end-date').value;
  if (!aircraftId || !sd || !ed) return null;
  return { aircraftId, start: `${sd}T${$('#bp-start-time').value}`, end: `${ed}T${$('#bp-end-time').value}` };
}

function setMessage(kind, html) {
  const m = $('#bp-message');
  m.className = kind === 'ok' ? 'msgok' : kind === 'bad' ? 'msg' : 'msginfo';
  if (kind === 'bad') m.setAttribute('role', 'alert');
  else m.removeAttribute('role');
  m.innerHTML = html;
}

/** FR_17: what the user can do next for a list of failed rules (same wording as the API). */
function nextStepFor(reasons) {
  const codes = new Set(reasons.map((r) => r.code));
  const steps = [];
  if (codes.has('ENDORSEMENT')) steps.push('Upload the endorsement under My Credentials and ask a CFI to approve it.');
  const cur = [['MEDICAL', 'medical'], ['FLIGHT_REVIEW', 'flight review'], ['LANDINGS_90_DAY', '90-day takeoffs and landings']]
    .filter(([c]) => codes.has(c)).map(([, l]) => l);
  if (cur.length) steps.push(`Upload your current ${cur.join(', ')} under My Credentials.`);
  if (['GROUNDED', 'ANNUAL_OVERDUE', 'HUNDRED_HOUR_OVERDUE'].some((c) => codes.has(c))) {
    steps.push('Choose another aircraft from the Fleet page, or pick a time after a mechanic returns this one to service.');
  }
  return steps.join(' ') || 'Choose another time or aircraft.';
}

const nextHtml = (text) => `<span class="next"><b>What you can do next:</b> ${esc(text)}</span>`;

function updateButtons(busy = false) {
  $('#confirm-booking').disabled = busy || !(state.eligible && state.holdOk);
  $('#request-standby').hidden = busy || !(state.eligible && state.standby);
}

async function releaseHold() {
  stopTimer();
  if (state.hold) {
    const id = state.hold.id;
    state.hold = null;
    try {
      await api(`/holds/${id}`, { method: 'DELETE' });
    } catch {
      /* already expired or released */
    }
  }
  state.holdOk = false;
}

function stopTimer() {
  clearInterval(state.timer);
  state.timer = null;
  $('#hold-box').hidden = true;
}

function startTimer(expiresAt) {
  stopTimer();
  const end = parseLocal(expiresAt.slice(0, 16)).getTime() + Number(expiresAt.slice(17, 19) || 0) * 1000;
  const tick = async () => {
    const left = Math.max(0, Math.round((end - (await appNow()).getTime()) / 1000));
    $('#hold-timer').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    if (left <= 0) {
      stopTimer();
      state.hold = null;
      state.holdOk = false;
      updateButtons();
      setMessage('info', `Your 5-minute hold has expired (FR_10). ${nextHtml('Select the time again to hold it, then confirm within 5 minutes.')}`);
    }
  };
  $('#hold-box').hidden = false;
  tick();
  state.timer = setInterval(tick, 1000);
}

/**
 * Hold the selected slot (FR_10), run the eligibility check (FR_16/FR_17) and list the CFIs
 * available for that time (FR_12). Confirm is enabled only when the pilot is eligible and the
 * slot is held.
 */
async function evaluate() {
  const seq = ++state.seq;
  const sel = selection();
  state.eligible = false;
  state.standby = false;
  updateButtons(true);
  if (!sel) return;
  const plane = byId.get(String(sel.aircraftId));
  const tail = plane?.tailNumber ?? 'This aircraft';
  if (sel.end <= sel.start) {
    await releaseHold();
    setMessage('bad', `Booking blocked: the end time must be after the start time (FR_08). ${nextHtml('Choose a later end time.')}`);
    updateButtons();
    return;
  }

  // FR_10: hold the slot for 5 minutes (a new hold releases the previous one on the server).
  let holdError = null;
  try {
    const { hold } = await api('/holds', { method: 'POST', body: { aircraftId: Number(sel.aircraftId), start: sel.start, end: sel.end } });
    if (seq !== state.seq) return;
    state.hold = hold;
    state.holdOk = true;
    startTimer(hold.expiresAt);
  } catch (e) {
    if (seq !== state.seq) return;
    await releaseHold();
    holdError = e;
    state.standby = e instanceof ApiError && e.body.standbyOffered === true;
  }

  // FR_16, FR_17: eligibility check for this aircraft and time.
  let elig;
  try {
    elig = await api(`/eligibility?aircraftId=${sel.aircraftId}&start=${sel.start}&end=${sel.end}`);
  } catch (e) {
    if (seq !== state.seq) return;
    setMessage('bad', `${esc(e.message)} ${nextHtml('Choose another time.')}`);
    updateButtons();
    return;
  }
  if (seq !== state.seq) return;
  $('#eligibility').innerHTML = elig.checks.map((c) => `<li class="${c.ok ? 'ok' : 'bad'}" data-item="${esc(c.item)}">
      <span class="st">${esc(checkLabel(c.item))}</span> — ${esc(c.message)}</li>`).join('');
  state.eligible = elig.eligible;

  if (!elig.eligible) {
    state.standby = false;
    await releaseHold(); // FR_10: no point holding a slot the pilot cannot book
    const msgs = elig.reasons.map((r) => r.message).join(' ');
    const what = msgs.includes(tail) ? 'Booking blocked:' : `Booking blocked for ${esc(tail)}:`;
    setMessage('bad', `✖ ${what} ${esc(msgs)} ${nextHtml(nextStepFor(elig.reasons))}`);
  } else if (holdError) {
    const body = holdError instanceof ApiError ? holdError.body : {};
    if (state.standby) {
      setMessage('bad', `✖ ${esc(holdError.message)} You can request standby: it is confirmed automatically, in the order requested, if the booking is cancelled (FR_09).
        ${nextHtml('Press Request Standby, or choose another time or aircraft.')}`);
    } else {
      setMessage('bad', `✖ ${esc(holdError.message)} ${nextHtml(body.nextStep || 'Choose another time or aircraft.')}`);
    }
  } else {
    setMessage('ok', `✔ ${esc(tail)} is available and you are eligible. Confirm within 5 minutes.`);
  }
  updateButtons();

  // FR_12: CFIs available for this period.
  try {
    const { cfis } = await api(`/cfis?start=${sel.start}&end=${sel.end}`);
    if (seq !== state.seq) return;
    const sel2 = $('#bp-cfi');
    fillSelect(sel2, [{ value: '', label: 'None' }, ...cfis.map((c) => ({
      value: c.id, label: c.available ? c.name : `${c.name} (busy)`, disabled: !c.available,
    }))], sel2.value);
  } catch {
    /* keep the list */
  }
}

function checkLabel(item) {
  return {
    medical: 'Medical', flight_review: 'Flight review', landings_90_day: '90-day landings', complex: 'Complex endorsement',
    high_performance: 'High-performance endorsement', tailwheel: 'Tailwheel endorsement', airworthiness: 'Airworthiness',
  }[item] || item;
}

function setPanel(aircraftId, start, end) {
  $('#bp-aircraft').value = String(aircraftId);
  $('#bp-start-date').value = start.slice(0, 10);
  $('#bp-start-time').value = start.slice(11, 16);
  $('#bp-end-date').value = end.slice(0, 10);
  $('#bp-end-time').value = end.slice(11, 16);
}

async function clearSelection(message) {
  state.seq++;
  await releaseHold();
  state.eligible = false;
  state.standby = false;
  $('#eligibility').innerHTML = '<li class="muted" style="padding-left:0">Choose a time on the schedule to run the check.</li>';
  setMessage('info', message || 'Pick an aircraft and an open time on the schedule.');
  updateButtons();
}

async function book(standby) {
  const sel = selection();
  if (!sel) return;
  const cfiId = $('#bp-cfi').value;
  const body = { aircraftId: Number(sel.aircraftId), start: sel.start, end: sel.end };
  if (cfiId) body.cfiId = Number(cfiId);
  if (standby) body.standby = true;
  else if (state.hold) body.holdId = state.hold.id;
  updateButtons(true);
  try {
    const res = await api('/bookings', { method: 'POST', body });
    stopTimer();
    state.hold = null; // released by the server when the booking is stored
    state.holdOk = false;
    const cfi = res.booking.cfiName ? ` Instructor: ${res.booking.cfiName}.` : '';
    await clearSelection(standby ? 'Standby request saved. See it under My Bookings.' : 'Booking saved. See it under My Bookings.');
    showOk(`${res.message}${cfi}`);
    await loadCalendar();
  } catch (e) {
    const b = e instanceof ApiError ? e.body : {};
    state.standby = b.standbyOffered === true;
    state.eligible = state.eligible && e.status !== 422;
    if (e.status === 409 || e.status === 422) state.holdOk = false;
    setMessage('bad', `✖ ${esc(e.message)} ${nextHtml(b.nextStep || 'Choose another time or aircraft.')}`);
    updateButtons();
  }
}

// ---------------------------------------------------------------- events

async function onCellClick(cell) {
  if (!cell) return;
  const st = cell.dataset.state;
  const tail = cell.dataset.tail;
  if (!renter) return;
  if (st === 'grounded') {
    const a = byId.get(cell.dataset.aircraftId);
    await clearSelection(`${esc(tail)} is grounded and cannot be selected (14 CFR 91.409). ${a?.statusReason ? esc(a.statusReason) : ''}
      ${nextHtml('Choose another aircraft.')}`);
    return;
  }
  if (st === 'maint') {
    await clearSelection(`${esc(tail)} has a maintenance block at this time and cannot be selected (FR_09). ${nextHtml('Choose another time or aircraft.')}`);
    return;
  }
  if (st === 'past') {
    await clearSelection(`That time has already passed (FR_08). ${nextHtml('Choose a later time.')}`);
    return;
  }
  if (st === 'mine') {
    await clearSelection(`This is your booking on ${esc(tail)}. ${nextHtml('Manage it under My Bookings.')}`);
    return;
  }
  // Open or booked: select one hour (or 30 minutes if the next half hour is not open).
  const start = cell.dataset.start;
  let end = addMinutes(start, 60);
  const next = $(`#schedule-grid td.slot[data-aircraft-id="${cell.dataset.aircraftId}"][data-start="${addMinutes(start, 30)}"]`);
  if (st === 'open' && next && next.dataset.state !== 'open') end = addMinutes(start, 30);
  setPanel(cell.dataset.aircraftId, start, end);
  await drawGrid();
  await evaluate();
  if (st === 'booked' || st === 'open') await drawGrid();
}

if (renter) {
  fillSelect($('#bp-aircraft'), fleet.map((a) => ({
    value: a.id, label: `${a.tailNumber} - ${a.makeModel} ($${a.hourlyRate}/hr)${a.status === 'Grounded' ? ' - Grounded' : ''}`,
  })), state.focus);
  fillSelect($('#bp-start-time'), HALF_HOURS.map((t) => ({ value: t, label: t })), '10:00');
  fillSelect($('#bp-end-time'), HALF_HOURS.map((t) => ({ value: t, label: t })), '11:00');
  $('#bp-start-date').value = state.date;
  $('#bp-end-date').value = state.date;
  for (const id of ['#bp-aircraft', '#bp-start-date', '#bp-start-time', '#bp-end-date', '#bp-end-time']) {
    $(id).addEventListener('change', async (ev) => {
      // Keep the end after the start when the start moves.
      if ((ev.target.id === 'bp-start-time' || ev.target.id === 'bp-start-date')) {
        const s = `${$('#bp-start-date').value}T${$('#bp-start-time').value}`;
        const e = `${$('#bp-end-date').value}T${$('#bp-end-time').value}`;
        if (e <= s) setPanel($('#bp-aircraft').value, s, addMinutes(s, 60));
      }
      if (ev.target.id === 'bp-aircraft') state.focus = ev.target.value;
      await evaluate();
      await drawGrid();
    });
  }
  $('#confirm-booking').addEventListener('click', () => book(false));
  $('#request-standby').addEventListener('click', () => book(true));
  $('#clear-selection').addEventListener('click', async () => {
    await clearSelection('Selection cleared and the held time released.');
    await drawGrid();
  });
  window.addEventListener('pagehide', () => {
    if (state.hold) fetch(`/api/holds/${state.hold.id}`, { method: 'DELETE', keepalive: true, credentials: 'same-origin' });
  });
}

$('#schedule-grid').addEventListener('click', (ev) => onCellClick(ev.target.closest('td.slot')));
$('#schedule-grid').addEventListener('keydown', (ev) => {
  if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    onCellClick(ev.target.closest('td.slot'));
  }
});
$('#prev').addEventListener('click', () => move(-1));
$('#next').addEventListener('click', () => move(1));
$('#schedule-pick').addEventListener('change', (ev) => {
  if (ev.target.value) {
    state.date = ev.target.value;
    loadCalendar();
  }
});
$('#view-day').addEventListener('click', () => {
  state.view = 'day';
  loadCalendar();
});
$('#view-week').addEventListener('click', () => {
  state.view = 'week';
  loadCalendar();
});
fillSelect($('#week-aircraft'), fleet.map((a) => ({ value: a.id, label: `${a.tailNumber} - ${a.makeModel}` })), state.focus);
$('#week-aircraft').addEventListener('change', (ev) => {
  state.focus = ev.target.value;
  loadCalendar();
});

function move(dir) {
  state.date = addDaysYmd(state.date, dir * (state.view === 'week' ? 7 : 1));
  loadCalendar();
}

await loadCalendar();
