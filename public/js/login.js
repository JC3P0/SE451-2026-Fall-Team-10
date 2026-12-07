// FR_01: login page, with the demo accounts list (DEMO_PLAN.md §1, not in production).
import { $, api, ApiError, esc, flashNext, showError, clearFlash, drawFooter } from './common.js';

async function init() {
  // Already logged in? Go straight to the fleet.
  try {
    await api('/auth/me');
    location.replace('fleet.html');
    return;
  } catch {
    /* not logged in: show the form */
  }

  try {
    const stored = sessionStorage.getItem('aero.flash');
    if (stored) {
      sessionStorage.removeItem('aero.flash');
      const f = $('#flash');
      f.className = 'msgok';
      f.setAttribute('role', 'status');
      f.textContent = `✔ ${stored}`;
      f.hidden = false;
    }
  } catch {
    /* ignore */
  }

  // Demo accounts with click-to-fill (only when the Demo tools API exists, i.e. not production).
  try {
    const { password, accounts } = await api('/demo/accounts');
    $('#demo-password').textContent = password;
    $('#demo-accounts').innerHTML = accounts
      .map((a) => `<li><button type="button" data-email="${esc(a.email)}">${esc(a.email)} — ${esc(a.role)} (${esc(a.name)})</button></li>`)
      .join('');
    $('#demo-accounts').addEventListener('click', (ev) => {
      const b = ev.target.closest('button[data-email]');
      if (!b) return;
      $('#email').value = b.dataset.email;
      $('#password').value = password;
      $('#login-form button[type="submit"]').focus();
    });
    $('#demo-box').hidden = false;
    await drawFooter();
  } catch {
    /* production: no demo accounts */
  }

  $('#login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    clearFlash();
    const email = $('#email').value.trim();
    const password = $('#password').value;
    if (!email || !password) {
      showError('Login not possible: enter both your email address and your password.', 'Fill in both fields and press Log in.');
      return;
    }
    try {
      const { message } = await api('/auth/login', { method: 'POST', body: { email, password } });
      flashNext(message);
      location.href = 'fleet.html';
    } catch (e) {
      showError(e, e instanceof ApiError && e.status === 401
        ? 'Check the email address and password and try again. If you forgot your password, ask the Administrator.'
        : undefined);
    }
  });
}

init();
