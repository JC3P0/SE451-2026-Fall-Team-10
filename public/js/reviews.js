// FR_14: CFI review of uploaded endorsements. An endorsement counts toward eligibility only after
// a CFI approves it and enters a CFI certificate number.
import { $, ApiError, api, esc, page, show, showError, showOk, startPage } from './common.js';

await startPage('Endorsement Reviews', ['CFI']);
const LABEL = { complex: 'Complex', high_performance: 'High-performance', tailwheel: 'Tailwheel' };
const REG = { complex: '61.31(e)', high_performance: '61.31(f)', tailwheel: '61.31(i)' };

page(`
  <h1>Endorsement Reviews</h1>
  <div class="box">
    <p class="muted">Uploads waiting for review, oldest first. Open the file, check the endorsement, then approve it with your
      CFI certificate number (FR_14) or reject it. Pending uploads do not count toward a pilot's eligibility.</p>
    <div class="table-wrap"><table id="reviews-table" class="cards"></table></div>
  </div>`);

async function load() {
  const { endorsements } = await api('/endorsements/pending');
  $('#reviews-table').innerHTML = !endorsements.length
    ? '<tbody><tr><td>No endorsements are waiting for review.</td></tr></tbody>'
    : `<thead><tr><th>Pilot</th><th>Endorsement</th><th>Uploaded</th><th>File</th><th>Review</th></tr></thead>
      <tbody>${endorsements.map((e) => `<tr data-endorsement-id="${e.id}">
        <td data-label="Pilot">${esc(e.pilotName)}</td>
        <td data-label="Endorsement">${esc(LABEL[e.type] || e.type)} <span class="muted">(14 CFR ${REG[e.type] || '61.31'})</span></td>
        <td data-label="Uploaded">${esc(show(e.uploadedAt))}</td>
        <td data-label="File">${e.documentId ? `<a href="/api/documents/${e.documentId}/file" target="_blank" rel="noopener">Open uploaded file</a>` : '—'}</td>
        <td data-label="Review">
          <label for="cert-${e.id}">CFI certificate number</label>
          <input id="cert-${e.id}" type="text" autocomplete="off" placeholder="e.g. 3456789CFI">
          <div class="actions" style="margin-top:6px"><button type="button" class="btn small pri" data-act="approve">Approve</button></div>
          <label for="note-${e.id}">Note to the pilot (optional)</label>
          <input id="note-${e.id}" type="text" placeholder="Why it is rejected">
          <div class="actions" style="margin-top:6px"><button type="button" class="btn small danger" data-act="reject">Reject</button></div>
        </td></tr>`).join('')}</tbody>`;
}

$('#reviews-table').addEventListener('click', async (ev) => {
  const btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  const tr = btn.closest('tr');
  const id = tr.dataset.endorsementId;
  try {
    let res;
    if (btn.dataset.act === 'approve') {
      const cfiCertificateNumber = $(`#cert-${id}`).value.trim();
      if (!cfiCertificateNumber) {
        showError('Not approved: a CFI certificate number is required to approve an endorsement (FR_14, 14 CFR 61.31).',
          'Type your CFI certificate number in the box, then press Approve.');
        $(`#cert-${id}`).focus();
        return;
      }
      res = await api(`/endorsements/${id}/approve`, { method: 'POST', body: { cfiCertificateNumber } });
    } else {
      const note = $(`#note-${id}`).value.trim();
      res = await api(`/endorsements/${id}/reject`, { method: 'POST', body: note ? { note } : {} });
    }
    await load();
    showOk(res.message);
  } catch (e) {
    showError(e, e instanceof ApiError && e.status === 400 ? 'Reload the page; the endorsement may already have been reviewed.' : undefined);
  }
});

await load();
