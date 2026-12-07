// Aircraft & Rates (Administrator menu, Table 1): FR_25 add, edit and remove aircraft listings
// and hourly rates (and the required endorsements enforced by FR_16).
import { $, api, badge, esc, money, page, showError, showOk, startPage } from './common.js';

await startPage('Aircraft & Rates', ['Administrator']);
const ENDORSE = [['complex', 'Complex'], ['high_performance', 'High-performance'], ['tailwheel', 'Tailwheel']];

/** The aircraft form, used for "add" and for "edit". */
function formHtml(prefix, a = null) {
  const v = (x) => (x == null ? '' : esc(x));
  const s = a?.specs || {};
  const m = a?.maintenance;
  const req = a?.requiredEndorsements || [];
  return `
    <div class="row2">
      <div><label for="${prefix}-tail">Tail number</label><input id="${prefix}-tail" type="text" value="${v(a?.tailNumber)}"
        ${a ? 'readonly' : ''} placeholder="N12345"></div>
      <div><label for="${prefix}-rate">Hourly rate ($/hr)</label><input id="${prefix}-rate" type="number" min="0" step="0.01" inputmode="decimal" value="${v(a?.hourlyRate)}"></div>
    </div>
    <label for="${prefix}-model">Make and model</label><input id="${prefix}-model" type="text" value="${v(a?.makeModel)}">
    <div class="row2">
      <div><label for="${prefix}-seats">Seats</label><input id="${prefix}-seats" type="number" min="1" step="1" value="${v(s.seats)}"></div>
      <div><label for="${prefix}-load">Useful load (lb)</label><input id="${prefix}-load" type="number" min="0" step="1" value="${v(s.usefulLoadLb)}"></div>
    </div>
    <div class="row2">
      <div><label for="${prefix}-fuel">Usable fuel (gal)</label><input id="${prefix}-fuel" type="number" min="0" step="1" value="${v(s.usableFuelGal)}"></div>
      <div><label for="${prefix}-ktas">Cruise (KTAS)</label><input id="${prefix}-ktas" type="number" min="0" step="1" value="${v(s.cruiseKtas)}"></div>
    </div>
    <label for="${prefix}-avionics">Avionics</label><input id="${prefix}-avionics" type="text" value="${v(s.avionics)}">
    <fieldset style="border:1px solid #bbb;border-radius:4px;margin-top:10px;padding:6px 10px">
      <legend style="font-size:13px;color:#444">Required endorsements (14 CFR 61.31)</legend>
      ${ENDORSE.map(([k, l]) => `<label style="display:inline-flex;gap:6px;align-items:center;margin:4px 14px 4px 0">
        <input type="checkbox" id="${prefix}-e-${k}" value="${k}" ${req.includes(k) ? 'checked' : ''}>${l}</label>`).join('')}
    </fieldset>
    <div class="row2">
      <div><label for="${prefix}-hobbs">Current Hobbs</label><input id="${prefix}-hobbs" type="number" min="${a ? v(a.currentHobbs) : 0}" step="0.1" value="${a ? Number(a.currentHobbs).toFixed(1) : ''}"></div>
      <div><label for="${prefix}-last100">Last 100-hour inspection (Hobbs)</label><input id="${prefix}-last100" type="number" min="0" step="0.1" value="${m?.hundredHour.lastHobbs ?? ''}"></div>
    </div>
    <div class="row2">
      <div><label for="${prefix}-annual">Annual inspection due</label><input id="${prefix}-annual" type="date" value="${v(m?.annual.dueDate)}"></div>
      <div><label for="${prefix}-elt">ELT battery due</label><input id="${prefix}-elt" type="date" value="${v(m?.elt.dueDate)}"></div>
    </div>
    <div class="row2">
      <div><label for="${prefix}-xpdr">Transponder check due</label><input id="${prefix}-xpdr" type="date" value="${v(m?.transponder.dueDate)}"></div>
      <div><label for="${prefix}-pitot">Pitot-static check due</label><input id="${prefix}-pitot" type="date" value="${v(m?.pitotStatic.dueDate)}"></div>
    </div>`;
}

/** Read a form into the API body; only filled-in optional fields are sent. */
function readForm(prefix, isNew) {
  const val = (id) => $(`#${prefix}-${id}`).value.trim();
  const num = (id) => (val(id) === '' ? undefined : Number(val(id)));
  const body = {
    makeModel: val('model'),
    hourlyRate: num('rate'),
    requiredEndorsements: ENDORSE.map(([k]) => k).filter((k) => $(`#${prefix}-e-${k}`).checked),
  };
  if (isNew) body.tailNumber = val('tail');
  for (const [id, key] of [['seats', 'seats'], ['load', 'usefulLoadLb'], ['fuel', 'usableFuelGal'], ['ktas', 'cruiseKtas'],
    ['hobbs', 'currentHobbs'], ['last100', 'last100HourHobbs']]) {
    if (num(id) !== undefined) body[key] = num(id);
  }
  if (val('avionics')) body.avionics = val('avionics');
  for (const [id, key] of [['annual', 'annualDue'], ['elt', 'eltDue'], ['xpdr', 'transponderDue'], ['pitot', 'pitotStaticDue']]) {
    if (val(id)) body[key] = val(id);
  }
  return body;
}

page(`
  <h1>Aircraft &amp; Rates</h1>
  <div class="cols">
    <section class="box col-main">
      <h2>Fleet listings</h2>
      <div class="table-wrap"><table id="aircraft-table" class="cards"></table></div>
      <div id="edit-box" hidden></div>
    </section>
    <section class="box col-side">
      <h2>Add an aircraft</h2>
      <form id="add-form" novalidate>${formHtml('add')}
        <div class="actions"><button type="submit" class="btn pri">Add aircraft</button></div>
        <p class="hint">Without an annual date and a last 100-hour Hobbs the aircraft stays Grounded until they are recorded (FR_20).</p>
      </form>
    </section>
  </div>`);

async function load() {
  const { aircraft } = await api('/aircraft');
  const details = await Promise.all(aircraft.map((a) => api(`/aircraft/${a.id}`).then((r) => r.aircraft)));
  $('#aircraft-table').innerHTML = `<thead><tr><th>Tail number</th><th>Make and model</th><th>Hourly rate</th><th>Endorsements</th><th>Status</th><th>Actions</th></tr></thead>
    <tbody>${details.map((a) => `<tr data-tail="${esc(a.tailNumber)}" data-id="${a.id}">
      <td data-label="Tail number"><a href="aircraft.html?id=${a.id}"><b>${esc(a.tailNumber)}</b></a></td>
      <td data-label="Make and model">${esc(a.makeModel)}</td>
      <td data-label="Hourly rate">${money(a.hourlyRate)}/hr</td>
      <td data-label="Endorsements">${a.requiredEndorsements.length ? a.requiredEndorsements.map((e) => ENDORSE.find(([k]) => k === e)[1]).join(', ') : 'None'}</td>
      <td data-label="Status">${badge(a.status)}</td>
      <td data-label="Actions"><div class="actions" style="margin-top:0">
        <button type="button" class="btn small" data-act="edit">Edit</button>
        <a class="btn small" href="maintenance.html?aircraft=${a.id}">Maintenance</a>
        <button type="button" class="btn small danger" data-act="remove">Remove</button></div>
        <div class="action-area"></div></td></tr>`).join('')}</tbody>`;
  return details;
}
let details = await load();

$('#aircraft-table').addEventListener('click', async (ev) => {
  const btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  const tr = btn.closest('tr');
  const id = tr.dataset.id;
  const area = tr.querySelector('.action-area');
  const a = details.find((x) => String(x.id) === id);
  if (btn.dataset.act === 'edit') {
    const box = $('#edit-box');
    box.innerHTML = `<h2 style="margin-top:16px">Edit ${esc(a.tailNumber)}</h2><form id="edit-form" novalidate>${formHtml('edit', a)}
      <div class="actions"><button type="submit" class="btn pri">Save changes</button>
      <button type="button" class="btn" id="edit-cancel">Cancel</button></div></form>`;
    box.hidden = false;
    box.dataset.id = id;
    box.scrollIntoView({ block: 'start' });
    $('#edit-cancel').addEventListener('click', () => { box.hidden = true; box.innerHTML = ''; });
    $('#edit-form').addEventListener('submit', async (e2) => {
      e2.preventDefault();
      const body = readForm('edit', false);
      if (body.currentHobbs === a.currentHobbs) delete body.currentHobbs;
      try {
        const res = await api(`/aircraft/${box.dataset.id}`, { method: 'PUT', body });
        box.hidden = true;
        box.innerHTML = '';
        details = await load();
        showOk(res.message);
      } catch (err) {
        showError(err, 'Correct the highlighted value (rate a number of at least 0, dates from the picker, Hobbs never lower than now) and save again.');
      }
    });
  } else if (btn.dataset.act === 'remove') {
    area.innerHTML = `<div class="inline-form"><span>Remove ${esc(a.tailNumber)} from the fleet? Its booking history is kept.</span>
      <button type="button" class="btn small danger" data-act="remove-yes">Yes, remove it</button>
      <button type="button" class="btn small" data-act="dismiss">No, keep it</button></div>`;
  } else if (btn.dataset.act === 'remove-yes') {
    try {
      const res = await api(`/aircraft/${id}`, { method: 'DELETE' });
      details = await load();
      showOk(res.message || `${a.tailNumber} was removed from the fleet.`);
    } catch (err) {
      area.innerHTML = '';
      showError(err, err.status === 409
        ? 'The renters must cancel their future bookings first (FR_11); you can ask them, or try again after the last booking has ended.'
        : undefined);
    }
  } else if (btn.dataset.act === 'dismiss') {
    area.innerHTML = '';
  }
});

$('#add-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const body = readForm('add', true);
  const missing = [!body.tailNumber && 'tail number', !body.makeModel && 'make and model', body.hourlyRate === undefined && 'hourly rate'].filter(Boolean);
  if (missing.length) {
    showError(`Aircraft not added: the ${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} required (FR_25).`, 'Fill in the required fields and press Add aircraft.');
    return;
  }
  try {
    const res = await api('/aircraft', { method: 'POST', body });
    $('#add-form').reset();
    details = await load();
    showOk(res.message + (res.aircraft.status === 'Grounded' ? ` It is Grounded until its inspections are recorded: ${res.aircraft.statusReason}` : ''));
  } catch (err) {
    showError(err, err.status === 409 ? 'Use a different tail number.' : 'Correct the form and try again.');
  }
});
