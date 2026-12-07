// Demo tools (KIT DEMO_PLAN.md §1). Development aid, not a spec requirement; only when the
// server is not in production. Moves the simulated date so time-based requirements can be shown
// live: FR_10 holds expire, FR_18 currency reminders, FR_20 automatic grounding, FR_24 notices.
import { $, api, flashNext, page, resetAppNow, show, showError, showOk, startPage } from './common.js';

await startPage(null);

page(`
  <h1>Demo tools</h1>
  <div class="msginfo">Development aid for demonstrating Aero (not part of the specification). Not available in production.</div>
  <div class="cols">
    <section class="box col-main">
      <h2>Simulated date</h2>
      <p style="font-size:20px;margin:6px 0"><b id="sim-now" data-date=""></b></p>
      <p class="muted" id="sim-offset"></p>
      <h3 style="margin-top:14px">Jump ahead</h3>
      <p class="muted">Each jump moves the app's clock and then runs the daily jobs (currency reminders FR_18, automatic grounding
        FR_20 and its notices FR_24). Holds (FR_10) expire 5 minutes after they were made.</p>
      <div class="actions">
        <button type="button" class="btn" data-jump="+1h">+1 hour</button>
        <button type="button" class="btn" data-jump="+1d">+1 day</button>
        <button type="button" class="btn" data-jump="+30d">+30 days</button>
        <button type="button" class="btn" data-jump="reset">Reset to real time</button>
      </div>
      <h3 style="margin-top:18px">Daily jobs</h3>
      <div class="actions"><button type="button" class="btn" id="run-jobs">Run daily jobs now</button></div>
    </section>
    <section class="box col-side">
      <h2>Outbox</h2>
      <p class="muted">Every email or notification the app "sent" (FR_18, FR_23, FR_24). No real email is sent.</p>
      <p id="outbox-count"></p>
      <a class="btn" href="outbox.html">Open the Outbox</a>
      <h2 style="margin-top:20px">Reset demo data</h2>
      <p class="muted">Deletes everything and reloads the demo seed (same as <code>npm run seed</code>), with dates relative to today.
        Everyone is logged out.</p>
      <div class="actions" id="reset-area"><button type="button" class="btn danger" id="reset">Reset demo data</button></div>
    </section>
  </div>`);

function offsetText(ms) {
  if (!ms) return 'Running at real time (no offset).';
  const h = Math.round(Math.abs(ms) / 3600000);
  const d = Math.floor(h / 24);
  const rest = h % 24;
  const parts = [d && `${d} day${d === 1 ? '' : 's'}`, rest && `${rest} hour${rest === 1 ? '' : 's'}`].filter(Boolean);
  return `${ms > 0 ? '+' : '−'}${parts.join(' ')} ahead of real time.`;
}

async function load() {
  let clock;
  try {
    clock = await api('/demo/clock');
  } catch (e) {
    page(`<h1>Demo tools</h1><div class="msg" role="alert">✖ The Demo tools are not available on this server (production mode).
      <span class="next"><b>What you can do next:</b> Run the app with <code>npm start</code> (not in production) to use them.</span></div>`);
    return false;
  }
  const d = new Date(clock.now.replace(' ', 'T'));
  $('#sim-now').dataset.date = clock.now.slice(0, 10);
  $('#sim-now').textContent = `${d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}, ${clock.now.slice(11, 16)}`;
  $('#sim-offset').textContent = offsetText(clock.offsetMs);
  for (const b of document.querySelectorAll('[data-jump]')) b.disabled = !clock.adjustable;
  if (!clock.adjustable) $('#sim-offset').textContent += ' This server uses a fixed clock, so the date cannot be changed.';
  const { emails } = await api('/demo/outbox');
  $('#outbox-count').textContent = `${emails.length} message(s)${emails[0] ? `, latest ${show(emails[0].createdAt)}: "${emails[0].subject}"` : ''}.`;
  return true;
}

document.querySelectorAll('[data-jump]').forEach((b) => b.addEventListener('click', async () => {
  try {
    const res = await api('/demo/clock', { method: 'POST', body: { jump: b.dataset.jump } });
    resetAppNow();
    await load();
    showOk(res.message);
  } catch (e) {
    showError(e);
  }
}));

$('#run-jobs').addEventListener('click', async () => {
  try {
    const res = await api('/demo/run-daily-jobs', { method: 'POST' });
    await load();
    showOk(res.message);
  } catch (e) {
    showError(e);
  }
});

$('#reset-area').addEventListener('click', async (ev) => {
  const id = ev.target.id;
  if (id === 'reset') {
    $('#reset-area').innerHTML = `<span>Delete all data and reload the demo seed?</span>
      <button type="button" class="btn danger" id="reset-yes">Yes, reset all data</button>
      <button type="button" class="btn" id="reset-no">No, keep it</button>`;
  } else if (id === 'reset-no') {
    $('#reset-area').innerHTML = '<button type="button" class="btn danger" id="reset">Reset demo data</button>';
  } else if (id === 'reset-yes') {
    try {
      const res = await api('/demo/reset', { method: 'POST' });
      flashNext(res.message);
      location.href = '/';
    } catch (e) {
      showError(e);
    }
  }
});

await load();
