// Outbox (KIT DEMO_PLAN.md §1): every email or notification the app "sent", newest first.
// Stand-in for the email service of spec Section 2.6 (DECISIONS.md D-15). FR_18, FR_23, FR_24.
import { $, api, esc, page, show, startPage } from './common.js';

await startPage(null);
const REQS = {
  FR_18: 'FR_18 — currency reminder (30 days before expiry)',
  FR_23: 'FR_23 — squawk reported (to mechanics)',
  FR_24: 'FR_24 — aircraft grounded (to renters with future bookings)',
};

page(`
  <h1>Outbox</h1>
  <div class="box">
    <p class="muted">No real email is sent: every message the app would email is stored here (development aid, not in production).</p>
    <div class="row2" style="max-width:520px">
      <div><label for="req-filter">Requirement</label>
        <select id="req-filter"><option value="">All messages</option>${Object.entries(REQS).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
    </div>
    <p id="outbox-summary" class="muted" style="margin-top:10px"></p>
    <div class="table-wrap"><table id="outbox-table" class="cards"></table></div>
  </div>`);

let emails = [];

function draw() {
  const filter = $('#req-filter').value;
  const list = emails.filter((m) => !filter || m.requirement === filter);
  $('#outbox-summary').textContent = `${list.length} of ${emails.length} message(s).`;
  $('#outbox-table').innerHTML = list.length
    ? `<thead><tr><th>Sent</th><th>To</th><th>Requirement</th><th>Subject</th><th>Message</th></tr></thead>
      <tbody>${list.map((m) => `<tr data-email-id="${m.id}">
        <td data-label="Sent">${esc(show(m.createdAt))}</td>
        <td data-label="To">${esc(m.to)}</td>
        <td data-label="Requirement">${esc(m.requirement || '—')}</td>
        <td data-label="Subject"><b>${esc(m.subject)}</b></td>
        <td data-label="Message" style="white-space:pre-line">${esc(m.body)}</td></tr>`).join('')}</tbody>`
    : '<tbody><tr><td>No messages yet. Report a squawk, ground an aircraft, or jump ahead on the Demo tools page.</td></tr></tbody>';
}

try {
  ({ emails } = await api('/demo/outbox'));
  draw();
  $('#req-filter').addEventListener('change', draw);
} catch {
  page(`<h1>Outbox</h1><div class="msg" role="alert">✖ The Outbox is not available on this server (production mode).
    <span class="next"><b>What you can do next:</b> Run the app with <code>npm start</code> (not in production) to see it.</span></div>`);
}
