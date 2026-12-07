// Squawks (Mechanic menu, Table 1): FR_22 open squawks across the fleet (FR_23: mechanics are
// emailed when one is reported). Closing a squawk is not in any FR (DECISIONS.md D-07).
import { api, badge, esc, page, show, startPage } from './common.js';

await startPage('Squawks', ['Mechanic', 'Administrator']);
const [{ squawks }, { aircraft }] = await Promise.all([api('/squawks'), api('/aircraft')]);
const statusOf = new Map(aircraft.map((a) => [a.id, a.status]));

page(`
  <h1>Squawks</h1>
  <div class="box">
    <p class="muted">Open discrepancies reported by pilots, newest first. To ground an aircraft or record the repair, open it on the
      Maintenance page.</p>
    <div class="table-wrap"><table id="squawks-table" class="cards">
      ${squawks.length ? `<thead><tr><th>Aircraft</th><th>Reported</th><th>Reported by</th><th>Description</th><th>Status</th><th></th></tr></thead>
      <tbody>${[...squawks].sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)).map((q) => `<tr data-squawk-id="${q.id}">
        <td data-label="Aircraft"><a href="aircraft.html?id=${q.aircraftId}">${esc(q.tailNumber)}</a></td>
        <td data-label="Reported">${esc(show(q.reportedAt))}</td>
        <td data-label="Reported by">${esc(q.reportedByName)}</td>
        <td data-label="Description">${esc(q.description)}</td>
        <td data-label="Status">${badge(q.status)}${statusOf.get(q.aircraftId) === 'Grounded' ? ' <span class="muted">(aircraft grounded)</span>' : ''}</td>
        <td data-label=""><a class="btn small" href="maintenance.html?aircraft=${q.aircraftId}">Maintenance</a></td>
      </tr>`).join('')}</tbody>` : '<tbody><tr><td>No open squawks.</td></tr></tbody>'}
    </table></div>
  </div>`);
