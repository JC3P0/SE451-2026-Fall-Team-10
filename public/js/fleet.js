// FR_03: fleet list with tail number, make and model, hourly rate and airworthiness status.
import { api, badge, esc, money, page, startPage } from './common.js';

const user = await startPage('Fleet');
const { aircraft } = await api('/aircraft');
const renter = user.role === 'Renter Pilot';

page(`
  <h1>Fleet</h1>
  <div class="box">
    <p class="muted">Tap a tail number for specifications, the maintenance summary and open squawks.</p>
    <div class="table-wrap">
      <table id="fleet-table" class="cards">
        <thead><tr><th>Tail number</th><th>Make and model</th><th>Hourly rate</th><th>Status</th>${renter ? '<th>Book</th>' : ''}</tr></thead>
        <tbody>
          ${aircraft.map((a) => `
            <tr data-tail="${esc(a.tailNumber)}">
              <td data-label="Tail number"><a href="aircraft.html?id=${a.id}"><b>${esc(a.tailNumber)}</b></a></td>
              <td data-label="Make and model">${esc(a.makeModel)}</td>
              <td data-label="Hourly rate">${money(a.hourlyRate)}/hr</td>
              <td data-label="Status">${badge(a.status)}${a.statusReason ? `<div class="hint">${esc(a.statusReason)}</div>` : ''}</td>
              ${renter ? `<td data-label="Book">${a.status === 'Airworthy'
                ? `<a class="btn small" href="schedule.html?aircraft=${a.id}">Book</a>`
                : '<span class="muted">Cannot be booked while grounded (14 CFR 91.409)</span>'}</td>` : ''}
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
    ${aircraft.length ? '' : '<p>No aircraft are listed yet.</p>'}
  </div>`);
