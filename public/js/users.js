// Users (Administrator menu, Table 1): FR_02 only an Administrator creates accounts, each with
// exactly one of the four roles. There is no self-sign-up.
import { $, api, esc, page, showError, showOk, startPage } from './common.js';

await startPage('Users', ['Administrator']);
const ROLES = ['Renter Pilot', 'CFI', 'Mechanic', 'Administrator'];

page(`
  <h1>Users</h1>
  <div class="cols">
    <section class="box col-main">
      <h2>Accounts</h2>
      <div class="table-wrap"><table id="users-table" class="cards"></table></div>
    </section>
    <section class="box col-side">
      <h2>Create an account</h2>
      <form id="user-form" novalidate autocomplete="off">
        <label for="u-name">Name</label><input id="u-name" type="text">
        <label for="u-email">Email</label><input id="u-email" type="email">
        <label for="u-password">Password</label><input id="u-password" type="password" autocomplete="new-password">
        <label for="u-role">Role</label>
        <select id="u-role"><option value="">Choose a role…</option>${ROLES.map((r) => `<option value="${r}">${r}</option>`).join('')}</select>
        <div id="cert-wrap" hidden>
          <label for="u-cert">CFI certificate number</label><input id="u-cert" type="text">
        </div>
        <div class="actions"><button type="submit" class="btn pri">Create account</button></div>
        <p class="hint">Each account has exactly one role (FR_02). Give the new user their password in person.</p>
      </form>
    </section>
  </div>`);

async function load() {
  const { users } = await api('/users');
  $('#users-table').innerHTML = `<thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
    <tbody>${users.map((u) => `<tr data-user-id="${u.id}"><td data-label="Name">${esc(u.name)}</td>
      <td data-label="Email">${esc(u.email)}</td><td data-label="Role">${esc(u.role)}</td></tr>`).join('')}</tbody>`;
}

$('#u-role').addEventListener('change', () => {
  $('#cert-wrap').hidden = $('#u-role').value !== 'CFI';
});

$('#user-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const name = $('#u-name').value.trim();
  const email = $('#u-email').value.trim();
  const password = $('#u-password').value;
  const role = $('#u-role').value;
  const missing = [!name && 'name', !email && 'email', !password && 'password', !role && 'role'].filter(Boolean);
  if (missing.length) {
    showError(`Account not created: the ${missing.join(', ')} ${missing.length > 1 ? 'are' : 'is'} missing (FR_02).`, 'Fill in every field and choose one role.');
    return;
  }
  const body = { name, email, password, role };
  if (role === 'CFI' && $('#u-cert').value.trim()) body.cfiCertificateNumber = $('#u-cert').value.trim();
  try {
    const res = await api('/users', { method: 'POST', body });
    $('#user-form').reset();
    $('#cert-wrap').hidden = true;
    await load();
    showOk(res.message);
  } catch (e) {
    showError(e, e.status === 409 ? 'Use a different email address; each person has one account.' : 'Correct the form and try again.');
  }
});

await load();
