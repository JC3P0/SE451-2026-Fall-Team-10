// My Bookings: FR_08 list, FR_09 standby status, FR_11 cancel own future booking, FR_12 add a CFI,
// FR_21 close with ending Hobbs, FR_26 charge, FR_22 report a squawk (on the aircraft page).
import { $, act, api, appNow, badge, esc, fillSelect, localDT, money, page, show, showError, showOk, startPage } from './common.js';

const user = await startPage('My Bookings', ['Renter Pilot', 'CFI']);
const STATUS = { confirmed: 'Confirmed', standby: 'Standby', cancelled: 'Cancelled', closed: 'Closed' };

page(`
  <h1>My Bookings</h1>
  <div class="box">
    <p class="muted">${user.role === 'CFI'
      ? 'Bookings where you fly as the pilot or where a renter added you as CFI (FR_12).'
      : 'Your bookings and standby requests. Cancel a future booking, add a CFI, or close a flight with the ending Hobbs time to see the charge.'}</p>
    <div class="table-wrap"><table id="bookings-table" class="cards"></table></div>
    <p id="none" class="muted" hidden>You have no bookings yet. <a href="schedule.html">Book an aircraft on the Schedule.</a></p>
  </div>`);

async function load() {
  const { bookings } = await api('/bookings/mine');
  const now = localDT(await appNow());
  $('#none').hidden = bookings.length > 0;
  // Upcoming first (soonest at the top), then past and finished ones (most recent first).
  const active = (b) => ['confirmed', 'standby'].includes(b.status) && b.end > now;
  const list = [...bookings.filter(active).sort((a, b) => a.start.localeCompare(b.start)),
    ...bookings.filter((b) => !active(b)).sort((a, b) => b.start.localeCompare(a.start))];
  $('#bookings-table').innerHTML = !bookings.length ? '' : `
    <thead><tr><th>Aircraft</th><th>Start</th><th>End</th><th>${user.role === 'CFI' ? 'Pilot / CFI' : 'CFI'}</th><th>Status</th><th>Hobbs and charge</th><th>Actions</th></tr></thead>
    <tbody>${list.map((b) => row(b, now)).join('')}</tbody>`;
}

function row(b, now) {
  const mine = b.myRole === 'pilot';
  const future = now < b.start;
  const started = now >= b.start;
  const actions = [];
  if (mine && future && ['confirmed', 'standby'].includes(b.status)) {
    actions.push(`<button type="button" class="btn small danger" data-act="cancel">${b.status === 'standby' ? 'Withdraw standby' : 'Cancel booking'}</button>`);
  }
  if (mine && ['confirmed', 'standby'].includes(b.status) && b.end > now) {
    actions.push(`<button type="button" class="btn small" data-act="cfi">${b.cfiId ? 'Change CFI' : 'Add CFI'}</button>`);
  }
  if (mine && b.status === 'confirmed' && started) {
    actions.push(`<button type="button" class="btn small pri" data-act="close">Close flight</button>`);
  }
  actions.push(`<a class="btn small" href="aircraft.html?id=${b.aircraftId}#squawk">Report squawk</a>`);
  const people = user.role === 'CFI'
    ? `${esc(b.pilotName)}${b.cfiName ? ` / CFI ${esc(b.cfiName)}` : ''}${b.myRole === 'cfi' ? ' <span class="muted">(you are the CFI)</span>' : ''}`
    : esc(b.cfiName || '—');
  const charge = b.status === 'closed'
    ? `${Number(b.startHobbs).toFixed(1)} → ${Number(b.endHobbs).toFixed(1)} = ${Number(b.hobbsHours).toFixed(1)} h × ${money(b.hourlyRate)}/hr = <b>${money(b.charge)}</b>`
    : b.status === 'confirmed' && started ? '<span class="warn">Waiting for ending Hobbs (FR_21)</span>' : '—';
  return `<tr data-booking-id="${b.id}" data-aircraft-id="${b.aircraftId}">
    <td data-label="Aircraft"><a href="aircraft.html?id=${b.aircraftId}">${esc(b.tailNumber)}</a></td>
    <td data-label="Start">${esc(show(b.start))}</td><td data-label="End">${esc(show(b.end))}</td>
    <td data-label="${user.role === 'CFI' ? 'Pilot / CFI' : 'CFI'}">${people}</td>
    <td data-label="Status">${badge(STATUS[b.status] || b.status)}</td>
    <td data-label="Hobbs and charge">${charge}</td>
    <td data-label="Actions"><div class="actions" style="margin-top:0">${actions.join('')}</div><div class="action-area"></div></td></tr>`;
}

$('#bookings-table').addEventListener('click', async (ev) => {
  const btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  const tr = btn.closest('tr');
  const id = tr.dataset.bookingId;
  const area = tr.querySelector('.action-area');
  const what = btn.dataset.act;

  if (what === 'cancel') {
    // FR_11: cancel with a confirmation step (no browser dialog).
    area.innerHTML = `<div class="inline-form"><span>Cancel this booking? Standby requests for this time are then confirmed in order (FR_09).</span>
      <button type="button" class="btn small danger" data-act="cancel-yes">Yes, cancel it</button>
      <button type="button" class="btn small" data-act="dismiss">No, keep it</button></div>`;
  } else if (what === 'cancel-yes') {
    const res = await act(() => api(`/bookings/${id}/cancel`, { method: 'POST' }));
    if (res) {
      const n = res.promoted?.length || 0;
      await load();
      showOk(`${res.message}${n ? ` ${n} standby request${n > 1 ? 's were' : ' was'} confirmed automatically (FR_09).` : ''}`);
    }
  } else if (what === 'dismiss') {
    area.innerHTML = '';
  } else if (what === 'cfi') {
    // FR_12: only CFIs available for the whole booking can be chosen.
    const { booking } = await api(`/bookings/${id}`);
    const { cfis } = await api(`/cfis?start=${booking.start}&end=${booking.end}`);
    area.innerHTML = `<div class="inline-form"><label class="sr" for="cfi-${id}" style="margin:0">CFI</label>
      <select id="cfi-${id}"></select>
      <button type="button" class="btn small pri" data-act="cfi-save">Add CFI</button>
      <button type="button" class="btn small" data-act="dismiss">Cancel</button></div>`;
    fillSelect(area.querySelector('select'), cfis.map((c) => ({
      value: c.id, label: c.available || c.id === booking.cfiId ? c.name : `${c.name} (busy)`, disabled: !c.available && c.id !== booking.cfiId,
    })), booking.cfiId ?? (cfis.find((c) => c.available) || {}).id);
  } else if (what === 'cfi-save') {
    const cfiId = Number(area.querySelector('select').value);
    const res = await act(() => api(`/bookings/${id}/cfi`, { method: 'POST', body: { cfiId } }));
    if (res) {
      await load();
      showOk(res.message);
    }
  } else if (what === 'close') {
    // FR_21: the ending Hobbs time is required. D-111 (bug B-1): the starting Hobbs is optional and
    // blank by default (the aircraft's current Hobbs is used); the API asks for it when flights on
    // this aircraft are closed out of order.
    const { aircraft } = await api(`/aircraft/${tr.dataset.aircraftId}`);
    const cur = Number(aircraft.currentHobbs).toFixed(1);
    area.innerHTML = `<div class="inline-form">
      <label for="start-hobbs-${id}" style="margin:0">Starting Hobbs (optional; blank = current ${cur})</label>
      <input id="start-hobbs-${id}" name="startingHobbs" type="number" step="0.1" min="0" inputmode="decimal" value="">
      <label for="hobbs-${id}" style="margin:0">Ending Hobbs (current ${cur})</label>
      <input id="hobbs-${id}" name="endingHobbs" type="number" step="0.1" min="0" inputmode="decimal" value="${cur}">
      <button type="button" class="btn small pri" data-act="close-save">Close and calculate charge</button>
      <button type="button" class="btn small" data-act="dismiss">Cancel</button></div>`;
    area.querySelector('input[name="endingHobbs"]').focus();
  } else if (what === 'close-save') {
    const value = area.querySelector('input[name="endingHobbs"]').value.trim();
    const starting = area.querySelector('input[name="startingHobbs"]').value.trim();
    if (!value) {
      showError('Flight not closed: the ending Hobbs time is required (FR_21).', 'Read the Hobbs meter in the aircraft and enter it, e.g. 1201.5.');
      return;
    }
    const res = await act(() => api(`/bookings/${id}/close`, { method: 'POST', body: { endingHobbs: Number(value), ...(starting ? { startingHobbs: Number(starting) } : {}) } }));
    if (res) {
      await load();
      const grounded = res.aircraft?.status === 'Grounded'
        ? ` ${res.booking.tailNumber} has now reached its 100-hour inspection and was grounded automatically (FR_20, 14 CFR 91.409).` : '';
      showOk(`${res.message}${grounded}`);
    }
  }
});

await load();
