// Maintenance (Mechanic menu, Table 1). FR_05 inspection due dates and last 100-hour Hobbs,
// FR_19 ground / return to service (Mechanic only), FR_24 renters notified, FR_07/FR_09
// maintenance blocks (Mechanic and Administrator), FR_06 logbook scans (staff only).
import { maintenanceTable } from './maint-table.js';
import { $, HALF_HOURS, addDaysYmd, api, appNow, badge, esc, fillSelect, page, show, showError, showOk, startPage, ymd } from './common.js';

const user = await startPage('Maintenance', ['Mechanic', 'Administrator']);
const mechanic = user.role === 'Mechanic';
const MAX_BYTES = 10 * 1024 * 1024;
let { aircraft: fleet } = await api('/aircraft');
const params = new URLSearchParams(location.search);
let current = params.get('aircraft') || String(fleet[0]?.id ?? '');
const today = ymd(await appNow());

page(`
  <h1>Maintenance</h1>
  <div class="box">
    <label for="ac-select" style="margin-top:0">Aircraft</label>
    <select id="ac-select"></select>
  </div>
  <div class="cols">
    <div class="stack col-main">
      <section class="box">
        <h2 id="ac-title"></h2>
        <div id="ac-status"></div>
        <h3 style="margin-top:12px">Maintenance Summary (14 CFR Part 91)</h3>
        <div id="summary"></div>
        <p class="hint">The aircraft is grounded automatically when the annual date passes or the 100-hour time is reached (FR_20).</p>
      </section>
      ${mechanic ? `<section class="box" id="ground-box">
        <h2>Airworthiness (FR_19)</h2>
        <div id="ground-controls"></div>
      </section>` : `<section class="box"><h2>Airworthiness</h2><p class="muted">Only a Mechanic can ground an aircraft or return it to
        service (FR_19). Administrators can record inspection data and maintenance blocks.</p></section>`}
      <section class="box" id="logbook-box">
        <h2>Logbook scans (staff only, FR_06)</h2>
        <div id="logbook-list"></div>
        <form id="logbook-form" novalidate>
          <label for="logbook-file">Logbook scan (PDF, JPG, PNG — max 10 MB)</label>
          <input type="file" id="logbook-file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png">
          <div class="actions"><button type="submit" class="btn">Upload scan</button></div>
        </form>
      </section>
    </div>
    <div class="stack col-side">
      <section class="box">
        <h2>Inspection data (FR_05)</h2>
        <form id="maint-form" novalidate>
          <label for="annual-due">Annual inspection due</label><input type="date" id="annual-due">
          <label for="last100">Last 100-hour inspection (Hobbs)</label>
          <input type="number" id="last100" step="0.1" min="0" inputmode="decimal">
          <p class="hint" id="hobbs-hint"></p>
          <label for="elt-due">ELT battery due</label><input type="date" id="elt-due">
          <label for="xpdr-due">Transponder check due</label><input type="date" id="xpdr-due">
          <label for="pitot-due">Pitot-static check due</label><input type="date" id="pitot-due">
          <div class="actions"><button type="submit" class="btn pri">Save maintenance data</button></div>
        </form>
      </section>
      <section class="box">
        <h2>Maintenance block (FR_07)</h2>
        <p class="muted">Blocks the aircraft on the schedule so it cannot be booked (FR_09).</p>
        <form id="block-form" novalidate>
          <div class="row2">
            <div><label for="b-start-date">Block start date</label><input type="date" id="b-start-date"></div>
            <div><label for="b-start-time">Block start time</label><select id="b-start-time"></select></div>
          </div>
          <div class="row2">
            <div><label for="b-end-date">Block end date</label><input type="date" id="b-end-date"></div>
            <div><label for="b-end-time">Block end time</label><select id="b-end-time"></select></div>
          </div>
          <label for="b-reason">Block reason</label><input type="text" id="b-reason" placeholder="e.g. Oil change">
          <div class="actions"><button type="submit" class="btn pri">Add maintenance block</button></div>
        </form>
        <h3 style="margin-top:12px">Upcoming blocks</h3>
        <div id="blocks"></div>
      </section>
    </div>
  </div>`);

fillSelect($('#b-start-time'), HALF_HOURS.map((t) => ({ value: t, label: t })), '08:00');
fillSelect($('#b-end-time'), HALF_HOURS.map((t) => ({ value: t, label: t })), '12:00');
$('#b-start-date').value = addDaysYmd(today, 1);
$('#b-end-date').value = addDaysYmd(today, 1);

function drawSelect() {
  fillSelect($('#ac-select'), fleet.map((a) => ({ value: a.id, label: `${a.tailNumber} - ${a.makeModel}` })), current);
}

async function load() {
  const url = new URL(location.href);
  url.searchParams.set('aircraft', current);
  history.replaceState(null, '', url);
  const { aircraft: a } = await api(`/aircraft/${current}`);
  const m = a.maintenance;
  $('#ac-title').textContent = `${a.tailNumber} — ${a.makeModel}`;
  $('#ac-status').innerHTML = `${badge(a.status)} ${a.statusReason ? `<span class="bad">${esc(a.statusReason)}</span>` : ''}
    <p class="muted" style="margin-top:6px">Current Hobbs ${Number(a.currentHobbs).toFixed(1)}${m.updatedAt
      ? ` · inspection data last updated by ${esc(m.updatedByName || 'staff')}, ${esc(show(m.updatedAt))}` : ''}</p>`;
  $('#summary').innerHTML = maintenanceTable(m);
  $('#annual-due').value = m.annual.dueDate || '';
  $('#elt-due').value = m.elt.dueDate || '';
  $('#xpdr-due').value = m.transponder.dueDate || '';
  $('#pitot-due').value = m.pitotStatic.dueDate || '';
  $('#last100').value = m.hundredHour.lastHobbs == null ? '' : Number(m.hundredHour.lastHobbs).toFixed(1);
  $('#last100').max = a.currentHobbs;
  $('#hobbs-hint').textContent = `Hours remaining = last 100-hour Hobbs + 100 − current Hobbs (${Number(a.currentHobbs).toFixed(1)}).`;

  if (mechanic) {
    $('#ground-controls').innerHTML = `
      <label for="ground-reason">Reason for grounding</label>
      <textarea id="ground-reason" rows="2" placeholder="e.g. Left mag rough"></textarea>
      <div class="actions">
        <button type="button" class="btn danger" id="ground-btn">Ground aircraft</button>
        ${a.status === 'Grounded' ? '<button type="button" class="btn pri" id="rts-btn">Return to service</button>' : ''}
      </div>
      <p class="hint">Grounding notifies every renter with a future booking on this aircraft (FR_24); their bookings are kept.</p>`;
    $('#ground-btn').addEventListener('click', ground);
    $('#rts-btn')?.addEventListener('click', returnToService);
  }
  await Promise.all([loadBlocks(a), loadLogbook()]);
}

async function loadBlocks(a) {
  const [w1, w2] = await Promise.all([
    api(`/aircraft/${a.id}/calendar?view=week&date=${today}`),
    api(`/aircraft/${a.id}/calendar?view=week&date=${addDaysYmd(today, 7)}`),
  ]);
  const now = `${today}T00:00`;
  const blocks = [...w1.maintenanceBlocks, ...w2.maintenanceBlocks].filter((b) => b.end > now);
  $('#blocks').innerHTML = blocks.length
    ? `<ul>${blocks.map((b) => `<li>${esc(show(b.start))} – ${esc(show(b.end))}${b.reason ? `: ${esc(b.reason)}` : ''}</li>`).join('')}</ul>`
    : '<p class="muted">No maintenance blocks in the next two weeks.</p>';
}

async function loadLogbook() {
  const { pages } = await api(`/aircraft/${current}/logbook`);
  $('#logbook-list').innerHTML = pages.length
    ? `<ul>${pages.map((p) => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.originalName)}</a>
        <span class="muted">(${Math.max(1, Math.round(p.sizeBytes / 1024))} KB, ${esc(show(p.uploadedAt))})</span></li>`).join('')}</ul>`
    : '<p class="muted">No logbook scans uploaded yet.</p>';
}

async function refreshFleet() {
  ({ aircraft: fleet } = await api('/aircraft'));
  drawSelect();
}

// FR_19, FR_24
async function ground() {
  const reason = $('#ground-reason').value.trim();
  if (!reason) {
    showError('Not grounded: a reason for grounding is required (FR_19).', 'Describe the discrepancy (e.g. "Left mag rough"), then press Ground aircraft.');
    $('#ground-reason').focus();
    return;
  }
  try {
    const res = await api(`/aircraft/${current}/ground`, { method: 'POST', body: { reason } });
    await refreshFleet();
    await load();
    showOk(res.message);
  } catch (e) {
    showError(e);
  }
}

async function returnToService() {
  try {
    const res = await api(`/aircraft/${current}/return-to-service`, { method: 'POST' });
    await refreshFleet();
    await load();
    if (res.aircraft.status === 'Airworthy') showOk(res.message);
    else showError(res.message, 'Record the new inspection under Inspection data; the aircraft becomes airworthy when no inspection is overdue (14 CFR 91.409).');
  } catch (e) {
    showError(e);
  }
}

// FR_05
$('#maint-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const body = {};
  for (const [id, key] of [['#annual-due', 'annualDue'], ['#elt-due', 'eltDue'], ['#xpdr-due', 'transponderDue'], ['#pitot-due', 'pitotStaticDue']]) {
    if ($(id).value) body[key] = $(id).value;
  }
  if ($('#last100').value.trim() !== '') body.last100HourHobbs = Number($('#last100').value);
  try {
    const res = await api(`/aircraft/${current}/maintenance`, { method: 'PUT', body });
    await refreshFleet();
    await load();
    showOk(res.message + (res.aircraft.status === 'Grounded' ? ` ${res.aircraft.tailNumber} is still grounded: ${res.aircraft.statusReason}` : ''));
  } catch (e) {
    showError(e, 'Correct the date or the Hobbs time (it cannot be above the current Hobbs) and save again.');
  }
});

// FR_07, FR_09, QR_02
$('#block-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const start = `${$('#b-start-date').value}T${$('#b-start-time').value}`;
  const end = `${$('#b-end-date').value}T${$('#b-end-time').value}`;
  if (!$('#b-start-date').value || !$('#b-end-date').value) {
    showError('Block not saved: choose the start and end dates.', 'Use the date pickers, then press Add maintenance block.');
    return;
  }
  if (end <= start) {
    showError('Block not saved: the end must be after the start.', 'Choose a later end time.');
    return;
  }
  const reason = $('#b-reason').value.trim();
  try {
    const res = await api(`/aircraft/${current}/maintenance-blocks`, { method: 'POST', body: reason ? { start, end, reason } : { start, end } });
    await load();
    showOk(res.message);
  } catch (e) {
    showError(e, e.status === 409 ? 'Choose a time that does not overlap a confirmed booking, or ask the renter to cancel it first.' : undefined);
  }
});

// FR_06
$('#logbook-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const file = $('#logbook-file').files[0];
  if (!file) {
    showError('Scan not uploaded: no file was chosen.', 'Choose a PDF, JPG or PNG file of up to 10 MB.');
    return;
  }
  if (file.size > MAX_BYTES) {
    showError(`Scan not uploaded: file too large (${(file.size / 1048576).toFixed(1)} MB). Maximum size is 10 MB.`, 'Scan the page at a lower resolution and upload it again.');
    return;
  }
  const fd = new FormData();
  fd.append('file', file);
  try {
    const res = await api(`/aircraft/${current}/logbook`, { method: 'POST', body: fd });
    $('#logbook-form').reset();
    await loadLogbook();
    showOk(res.message);
  } catch (e) {
    showError(e, 'Upload a PDF, JPG or PNG file of up to 10 MB.');
  }
});

$('#ac-select').addEventListener('change', (ev) => {
  current = ev.target.value;
  load();
});

drawSelect();
await load();
