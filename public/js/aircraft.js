// Aircraft details and airworthiness (spec Figure 2): FR_03 status, FR_04 specifications,
// FR_05 maintenance summary, FR_06 logbook scans (staff only), FR_22 squawks.
import { $, act, api, badge, esc, money, page, show, showError, showOk, startPage } from './common.js';

const user = await startPage('Fleet');
const id = new URLSearchParams(location.search).get('id');
const staff = ['Mechanic', 'Administrator'].includes(user.role);

const ITEMS = [
  ['annual', 'Annual inspection'],
  ['hundredHour', '100-hour inspection'],
  ['elt', 'ELT battery'],
  ['transponder', 'Transponder check'],
  ['pitotStatic', 'Pitot-static / altimeter (IFR)'],
];
const ENDORSE = { complex: 'Complex', high_performance: 'High-performance', tailwheel: 'Tailwheel' };

async function load() {
  let a;
  try {
    ({ aircraft: a } = await api(`/aircraft/${encodeURIComponent(id)}`));
  } catch (e) {
    page(`<h1>Aircraft details</h1><div class="msg" role="alert">✖ ${esc(e.message)}<span class="next"><b>What you can do next:</b> Go back to the <a href="fleet.html">Fleet</a> list and choose an aircraft.</span></div>`);
    return;
  }
  const m = a.maintenance;
  const s = a.specs;
  const due = (key, it) => (key === 'hundredHour'
    ? (it.dueHobbs == null ? 'Not recorded' : `Hobbs ${Number(it.dueHobbs).toFixed(1)}`)
    : it.dueDate || 'Not recorded');
  const remaining = (key, it) => (key === 'hundredHour'
    ? (it.hoursRemaining == null ? '—' : `${Number(it.hoursRemaining).toFixed(1)} hrs`)
    : (it.daysRemaining == null ? '—' : it.daysRemaining < 0 ? `${-it.daysRemaining} days overdue` : `${it.daysRemaining} days`));

  page(`
    <div class="cols">
      <section class="box col-narrow" id="aircraft-summary">
        <h1>${esc(a.tailNumber)}</h1>
        <p>${esc(a.makeModel)}<br>${money(a.hourlyRate)}/hr (Hobbs)</p>
        <p>${badge(a.status)}</p>
        ${a.statusReason ? `<p class="bad">${esc(a.statusReason)}</p>` : ''}
        <h3>Specifications</h3>
        <table class="kv">
          <tr><td>Seats</td><td>${esc(s.seats ?? '—')}</td></tr>
          <tr><td>Useful load</td><td>${s.usefulLoadLb != null ? `${esc(s.usefulLoadLb)} lb` : '—'}</td></tr>
          <tr><td>Fuel</td><td>${s.usableFuelGal != null ? `${esc(s.usableFuelGal)} gal usable` : '—'}</td></tr>
          <tr><td>Cruise</td><td>${s.cruiseKtas != null ? `${esc(s.cruiseKtas)} KTAS` : '—'}</td></tr>
          <tr><td>Avionics</td><td>${esc(s.avionics || '—')}</td></tr>
          <tr><td>Endorsements</td><td>${a.requiredEndorsements.length
            ? a.requiredEndorsements.map((e) => `${ENDORSE[e]} (14 CFR 61.31)`).join(', ') : 'None required'}</td></tr>
          <tr><td>Current Hobbs</td><td>${Number(a.currentHobbs).toFixed(1)}</td></tr>
        </table>
        ${user.role === 'Renter Pilot' ? `<div class="actions">${a.status === 'Airworthy'
          ? `<a class="btn pri" href="schedule.html?aircraft=${a.id}">Book this aircraft</a>`
          : '<span class="muted">This aircraft cannot be booked while it is grounded (14 CFR 91.409). Choose another aircraft from the Fleet.</span>'}</div>` : ''}
      </section>
      <div class="stack col-main">
        <section class="box" id="maintenance-box">
          <h2>Maintenance Summary (14 CFR Part 91)</h2>
          <div class="table-wrap">
            <table id="maintenance-table" class="cards">
              <thead><tr><th>Item</th><th>Regulation</th><th>Due</th><th>Remaining</th><th>Status</th></tr></thead>
              <tbody>${ITEMS.map(([key, label]) => {
                const it = m[key];
                return `<tr data-item="${key === 'hundredHour' ? 'hundred_hour' : key === 'pitotStatic' ? 'pitot_static' : key}">
                  <td data-label="Item">${label}</td><td data-label="Regulation">${esc(it.regulation.replace('14 CFR ', ''))}</td>
                  <td data-label="Due">${esc(due(key, it))}</td><td data-label="Remaining">${esc(remaining(key, it))}</td>
                  <td data-label="Status">${badge(it.status)}</td></tr>`;
              }).join('')}</tbody>
            </table>
          </div>
          <p class="hint">The aircraft is grounded automatically when the annual inspection date passes or the 100-hour
            inspection time is reached (FR_20). ${m.updatedAt ? `Last updated by ${esc(m.updatedByName || 'staff')}, ${esc(show(m.updatedAt))}.` : ''}
            Full logbook scans: staff only (FR_06).</p>
        </section>
        ${staff ? `<section class="box" id="logbook-box"><h2>Logbook scans (staff only)</h2><div id="logbook">Loading…</div></section>` : ''}
        <section class="box" id="squawk-box">
          <h2>Open Squawks</h2>
          ${a.openSquawks.length ? `<div class="table-wrap"><table id="squawk-table" class="cards">
            <thead><tr><th>Date</th><th>Reported by</th><th>Description</th><th>Status</th></tr></thead>
            <tbody>${a.openSquawks.map((q) => `<tr><td data-label="Date">${esc(show(q.reportedAt))}</td>
              <td data-label="Reported by">${esc(q.reportedByName)}</td><td data-label="Description">${esc(q.description)}</td>
              <td data-label="Status">${badge(q.status)}</td></tr>`).join('')}</tbody></table></div>`
            : '<p class="muted">No open squawks.</p>'}
          <form id="squawk-form">
            <label for="squawk-text">Report a squawk (discrepancy) for ${esc(a.tailNumber)}</label>
            <textarea id="squawk-text" rows="3" placeholder="What did you notice? e.g. Right landing light inoperative"></textarea>
            <div class="actions"><button type="submit" class="btn">Report a Squawk</button></div>
          </form>
        </section>
      </div>
    </div>`);

  // FR_22, FR_23: report a squawk (the mechanics are emailed by the server).
  $('#squawk-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const description = $('#squawk-text').value.trim();
    if (!description) {
      showError('Squawk not reported: the description is empty.', 'Describe the problem you noticed, then press Report a Squawk.');
      return;
    }
    const res = await act(() => api(`/aircraft/${a.id}/squawks`, { method: 'POST', body: { description } }));
    if (res) {
      const msg = res.message;
      await load();
      showOk(msg);
    }
  });

  if (staff) loadLogbook(a.id);
}

// FR_06: full logbook scans for Mechanics and Administrators only.
async function loadLogbook(aircraftId) {
  try {
    const { pages } = await api(`/aircraft/${aircraftId}/logbook`);
    $('#logbook').innerHTML = pages.length
      ? `<ul>${pages.map((p) => `<li><a href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.originalName)}</a>
          <span class="muted">(${Math.round(p.sizeBytes / 1024)} KB, ${esc(show(p.uploadedAt))})</span></li>`).join('')}</ul>`
      : '<p class="muted">No logbook scans uploaded yet.</p>';
    if (user.role === 'Mechanic') $('#logbook').insertAdjacentHTML('beforeend', '<p class="hint">Upload new scans on the <a href="maintenance.html">Maintenance</a> page.</p>');
  } catch (e) {
    $('#logbook').textContent = e.message;
  }
}

await load();
if (location.hash === '#squawk') $('#squawk-text')?.focus();
