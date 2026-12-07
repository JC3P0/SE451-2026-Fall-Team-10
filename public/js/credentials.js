// Pilot credentials and upload (spec Figure 3): FR_13 upload PDF/JPG/PNG up to 10 MB,
// FR_14 endorsements Pending until a CFI approves them, FR_15 expiration dates, FR_18 due soon.
import { $, api, appNow, badge, esc, page, show, showError, showOk, startPage, ymd } from './common.js';

await startPage('My Credentials', ['Renter Pilot']);
const MAX_BYTES = 10 * 1024 * 1024; // FR_13: 10 MB

const CURRENCY_ROWS = [
  ['medical', 'medical', 'Medical', '61.23'],
  ['flight_review', 'flightReview', 'Flight review', '61.56'],
  ['landings_90_day', 'landings90Day', '90-day takeoffs and landings', '61.57'],
];
const ENDORSEMENTS = [
  ['complex', 'Complex endorsement', '61.31(e)'],
  ['high_performance', 'High-performance endorsement', '61.31(f)'],
  ['tailwheel', 'Tailwheel endorsement', '61.31(i)'],
];
// Upload choices: [value, label, API type, endorsementType, needs expiration date]
const DOC_CHOICES = [
  ['medical', 'Medical certificate', 'medical', null, true],
  ['flight_review', 'Flight review (logbook endorsement)', 'flight_review', null, true],
  ['landings_90_day', '90-day takeoffs and landings (logbook page)', 'landings_90_day', null, true],
  ['complex', 'Complex endorsement', 'endorsement', 'complex', false],
  ['high_performance', 'High-performance endorsement', 'endorsement', 'high_performance', false],
  ['tailwheel', 'Tailwheel endorsement', 'endorsement', 'tailwheel', false],
  ['certificate', 'Pilot certificate', 'certificate', null, false],
];

page(`
  <h1>My Credentials</h1>
  <div class="cols">
    <section class="box col-main">
      <h2>Credentials and currency</h2>
      <div class="table-wrap"><table id="credentials-table" class="cards"></table></div>
      <p class="hint">Pending uploads do not count toward eligibility until a CFI approves them (FR_14).
        You get an email 30 days before a currency item expires (FR_18).</p>
      <h3 style="margin-top:14px">My uploads</h3>
      <div id="uploads"></div>
    </section>
    <section class="box col-side">
      <h2>Upload a Document</h2>
      <form id="upload-form" novalidate>
        <label for="doc-type">Document type</label>
        <select id="doc-type">${DOC_CHOICES.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select>
        <label for="date-signed">Date signed</label>
        <input type="date" id="date-signed">
        <div id="expires-wrap">
          <label for="expires-on">Expiration date (required)</label>
          <input type="date" id="expires-on">
        </div>
        <label for="file">File (PDF, JPG, PNG — max 10 MB)</label>
        <input type="file" id="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png">
        <div class="actions"><button type="submit" class="btn pri" id="upload-btn">Submit for CFI Review</button></div>
        <p class="hint" id="upload-hint"></p>
      </form>
    </section>
  </div>`);

const today = ymd(await appNow());

async function load() {
  const { currency, endorsements, documents } = await api('/credentials');
  const daysLeft = (d) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  const curRows = CURRENCY_ROWS.map(([item, key, label, reg]) => {
    const c = currency[key];
    let text = c.status;
    if (c.status === 'Due soon' && c.expiresOn) text = `Expires in ${daysLeft(c.expiresOn)} days`;
    const colour = { Current: 'ok', 'Due soon': 'warn', Expired: 'bad', 'Not on file': 'bad' }[c.status];
    return tr(item, label, reg, c.expiresOn ? `${c.expiresOn}${c.status === 'Expired' ? ` (${-daysLeft(c.expiresOn)} days ago)` : ''}` : '—', badge(text, colour));
  });
  const endRows = ENDORSEMENTS.map(([type, label, reg]) => {
    const mine = endorsements.filter((e) => e.type === type);
    const best = mine.find((e) => e.status === 'Approved') || mine.find((e) => e.status === 'Pending')
      || mine.find((e) => e.status === 'Rejected');
    const status = !best ? badge('Not on file') : best.status === 'Pending' ? badge('Pending CFI review', 'warn')
      : best.status === 'Approved' ? `${badge('Approved')} <span class="muted">CFI no. ${esc(best.cfiCertificateNumber)}</span>`
        : `${badge('Rejected')}${best.note ? ` <span class="muted">${esc(best.note)}</span>` : ''}`;
    return tr(type, label, reg, '—', status);
  });
  $('#credentials-table').innerHTML = `<thead><tr><th>Item</th><th>Regulation</th><th>Expires</th><th>Status</th></tr></thead>
    <tbody>${[...curRows, ...endRows].join('')}</tbody>`;
  $('#uploads').innerHTML = documents.length
    ? `<ul>${documents.map((d) => `<li><a href="/api/documents/${d.id}/file" target="_blank" rel="noopener">${esc(d.originalName)}</a>
        <span class="muted">— ${esc(labelOf(d))}, ${(d.sizeBytes / 1048576).toFixed(1)} MB, uploaded ${esc(show(d.uploadedAt))}</span></li>`).join('')}</ul>`
    : '<p class="muted">No documents uploaded yet.</p>';
}

function labelOf(d) {
  const key = d.type === 'endorsement' ? d.endorsementType : d.type;
  return (DOC_CHOICES.find(([v]) => v === key) || [null, d.type])[1];
}

function tr(item, label, reg, expires, status) {
  return `<tr data-item="${item}"><td data-label="Item">${esc(label)}</td><td data-label="Regulation">${esc(reg)}</td>
    <td data-label="Expires">${esc(expires)}</td><td data-label="Status">${status}</td></tr>`;
}

function choice() {
  return DOC_CHOICES.find(([v]) => v === $('#doc-type').value);
}

function updateForm() {
  const [, , type, , needsDate] = choice();
  $('#expires-wrap').hidden = !needsDate;
  $('#upload-btn').textContent = type === 'endorsement' ? 'Submit for CFI Review' : 'Upload';
  $('#upload-hint').textContent = type === 'endorsement'
    ? 'The endorsement stays Pending and does not count until a CFI approves it with a CFI certificate number (FR_14).'
    : needsDate ? 'The expiration date you enter is used for the eligibility check (FR_15, FR_16).' : '';
}
$('#doc-type').addEventListener('change', updateForm);
updateForm();

$('#upload-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const [, label, type, endorsementType, needsDate] = choice();
  const file = $('#file').files[0];
  const expiresOn = $('#expires-on').value;
  if (!file) {
    showError('Upload not saved: no file was chosen.', 'Choose a PDF, JPG or PNG file of up to 10 MB.');
    return;
  }
  if (file.size > MAX_BYTES) {
    showError(`Upload not saved: file too large (${(file.size / 1048576).toFixed(1)} MB). Maximum size is 10 MB (FR_13).`,
      'Scan or photograph the page at a lower resolution, or save it as a smaller PDF, and upload it again.');
    return;
  }
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) {
    showError(`Upload not saved: ${file.name} is not a PDF, JPG or PNG file (FR_13).`, 'Save the document as PDF, JPG or PNG and upload it again.');
    return;
  }
  if (needsDate && !expiresOn) {
    showError(`Upload not saved: the expiration date of the ${label.toLowerCase()} is required (FR_15).`, 'Pick the expiration date with the date picker, then upload again.');
    return;
  }
  const fd = new FormData();
  fd.append('type', type);
  if (endorsementType) fd.append('endorsementType', endorsementType);
  if (needsDate) fd.append('expiresOn', expiresOn);
  if ($('#date-signed').value) fd.append('dateSigned', $('#date-signed').value);
  fd.append('file', file);
  try {
    const res = await api('/credentials/uploads', { method: 'POST', body: fd });
    $('#upload-form').reset();
    updateForm();
    await load();
    showOk(res.message || `${label} uploaded.`);
  } catch (e) {
    showError(e, 'Check the file type (PDF, JPG, PNG), its size (10 MB at most) and the dates, then upload again.');
  }
});

await load();
