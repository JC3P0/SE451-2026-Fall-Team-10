// Shared front-end code: API calls, the role-based top navigation (spec Table 1), status labels
// and messages (spec 3.1). Plain ES module, no build step (AGENTS.md §3).

/** Spec Table 1: menu items by role, in order. */
export const MENU_ITEMS = {
  Fleet: 'fleet.html',
  Schedule: 'schedule.html',
  'My Bookings': 'bookings.html',
  'My Credentials': 'credentials.html',
  'Endorsement Reviews': 'reviews.html',
  Maintenance: 'maintenance.html',
  Squawks: 'squawks.html',
  Users: 'users.html',
  'Aircraft & Rates': 'aircraft-admin.html',
};
export const MENUS = {
  'Renter Pilot': ['Fleet', 'Schedule', 'My Bookings', 'My Credentials'],
  CFI: ['Fleet', 'Schedule', 'My Bookings', 'Endorsement Reviews'],
  Mechanic: ['Fleet', 'Maintenance', 'Squawks'],
  Administrator: ['Fleet', 'Schedule', 'Users', 'Aircraft & Rates'],
};

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Escape text for HTML. */
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Error thrown by api() for a non-2xx answer; keeps the status and the JSON body. */
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `Request failed (${status}).`);
    this.status = status;
    this.body = body || {};
  }
}

/** Call the JSON API. Sends `body` as JSON (or FormData as is). Throws ApiError. */
export async function api(path, { method = 'GET', body } = {}) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, opts);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data ?? {};
}

// ---------------------------------------------------------------- messages (spec 3.1)

/** Show a confirmation (role=status) at the top of the page. */
export function showOk(message) {
  const f = flashBox();
  f.className = 'msgok';
  f.setAttribute('role', 'status');
  f.innerHTML = `✔ ${esc(message)}`;
  f.hidden = false;
}

/** Show an error (role=alert): what was blocked and why, plus what to do next. */
export function showError(errOrMessage, nextStep) {
  const f = flashBox();
  f.className = 'msg';
  f.setAttribute('role', 'alert');
  f.innerHTML = errorHtml(errOrMessage, nextStep);
  f.hidden = false;
  f.scrollIntoView({ block: 'nearest' });
}

export function clearFlash() {
  const f = flashBox();
  f.hidden = true;
  f.removeAttribute('role');
  f.innerHTML = '';
}

/** HTML for an error: the message, then "What you can do next: ...". */
export function errorHtml(errOrMessage, nextStep) {
  const body = errOrMessage instanceof ApiError ? errOrMessage.body : {};
  const message = errOrMessage instanceof Error ? errOrMessage.message : String(errOrMessage);
  const next = nextStep ?? body.nextStep ?? defaultNextStep(errOrMessage);
  return `✖ ${esc(message)}${next ? `<span class="next"><b>What you can do next:</b> ${esc(next)}</span>` : ''}`;
}

function defaultNextStep(err) {
  if (!(err instanceof ApiError)) return null;
  if (err.status === 401) return 'Log in again.';
  if (err.status === 403) return 'Ask an Administrator if you need this permission.';
  if (err.status === 404) return 'Reload the page; the item may have been removed.';
  if (err.status >= 500) return 'Try again; if it keeps failing, tell the Administrator.';
  return 'Correct the highlighted entry and try again.';
}

function flashBox() {
  let f = $('#flash');
  if (!f) {
    f = document.createElement('div');
    f.id = 'flash';
    f.hidden = true;
    ($('main') || document.body).prepend(f);
  }
  return f;
}

/** Keep a confirmation for the next page (e.g. after login). */
export function flashNext(message) {
  try {
    sessionStorage.setItem('aero.flash', message);
  } catch {
    /* storage unavailable: skip */
  }
}
function showStoredFlash() {
  try {
    const m = sessionStorage.getItem('aero.flash');
    if (m) {
      sessionStorage.removeItem('aero.flash');
      showOk(m);
    }
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------- status labels (spec 3.1 Output)

const COLOUR_OF = {
  // green = Airworthy / Approved / OK
  Airworthy: 'ok', Approved: 'ok', OK: 'ok', Current: 'ok', Confirmed: 'ok', Closed: 'ok', Available: 'ok',
  // amber = Due soon / Pending
  'Due soon': 'warn', Pending: 'warn', 'Pending CFI review': 'warn', Standby: 'warn', Open: 'warn',
  // red = Grounded / Expired / Not on file
  Grounded: 'bad', Expired: 'bad', 'Not on file': 'bad', Overdue: 'bad', 'Not recorded': 'bad', Rejected: 'bad',
  Cancelled: 'bad', Busy: 'bad',
};

/** A status badge: always text plus colour, never colour alone. */
export function badge(text, colour) {
  const c = colour || COLOUR_OF[text] || 'warn';
  return `<span class="badge b-${c}">${esc(text)}</span>`;
}

// ---------------------------------------------------------------- dates and times

/** 'YYYY-MM-DDTHH:MM' -> Date (local). */
export function parseLocal(s) {
  const [d, t = '00:00'] = s.split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [h, mi] = t.split(':').map(Number);
  return new Date(y, m - 1, day, h, mi);
}
const p2 = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
export const hm = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const localDT = (d) => `${ymd(d)}T${hm(d)}`;
export function addMinutes(s, mins) {
  return localDT(new Date(parseLocal(s).getTime() + mins * 60000));
}
export function addDaysYmd(date, n) {
  const d = parseLocal(`${date}T12:00`);
  d.setDate(d.getDate() + n);
  return ymd(d);
}
/** '2027-02-02T10:00' -> '2027-02-02 10:00' */
export const show = (s) => (s ? s.slice(0, 16).replace('T', ' ') : '');
export function longDate(date) {
  return parseLocal(`${date}T12:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}
/** All 48 half-hour times of a day (FR_08: 30-minute increments). */
export const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${p2(Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`);
export const money = (n) => (n == null ? '' : `$${Number(n).toFixed(2)}`);

/**
 * The app's "now" (real time plus the demo offset, DEMO_PLAN.md §1) as a Date. Uses the Demo
 * tools clock when it is available; otherwise (production) the browser's clock.
 */
let nowCache = null;
export async function appNow() {
  if (!nowCache) {
    try {
      const c = await api('/demo/clock');
      nowCache = { server: parseLocal(c.now.slice(0, 16)).getTime() + Number(c.now.slice(17, 19) || 0) * 1000, at: Date.now() };
    } catch {
      nowCache = { server: Date.now(), at: Date.now() };
    }
  }
  return new Date(nowCache.server + (Date.now() - nowCache.at));
}

// ---------------------------------------------------------------- page start-up

/**
 * Every logged-in page calls this: loads the user (or goes to the login page), draws the top
 * navigation for the user's role (Table 1) and the footer. Returns the user.
 * @param {string} [menuItem] the Table 1 item this page belongs to (marked as current)
 * @param {string[]} [roles] roles allowed to use the page (others see an explanation)
 */
export async function startPage(menuItem, roles) {
  let user;
  try {
    ({ user } = await api('/auth/me'));
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      location.replace('/');
      return new Promise(() => {}); // stop here while the browser navigates
    }
    throw e;
  }
  drawNav(user, menuItem);
  await drawFooter();
  showStoredFlash();
  if (roles && !roles.includes(user.role)) {
    $('main').innerHTML = `<h1>${esc(menuItem || 'Not available')}</h1><div class="msg" role="alert">✖ This page is not available to the ${esc(user.role)} role (spec Table 1).<span class="next"><b>What you can do next:</b> Use the items in the menu above.</span></div>`;
    return new Promise(() => {});
  }
  return user;
}

function drawNav(user, current) {
  const header = document.createElement('header');
  header.className = 'topnav';
  const items = MENUS[user.role] || [];
  header.innerHTML = `
    <a class="brand" href="fleet.html">✈ Aero</a>
    <nav id="menu" aria-label="Main menu">
      ${items.map((i) => `<a href="${MENU_ITEMS[i]}"${i === current ? ' aria-current="page"' : ''}>${esc(i)}</a>`).join('')}
    </nav>
    <div class="user"><span id="whoami">${esc(user.name)} (${esc(user.role)})</span>
      <button type="button" class="btn small" id="logout">Log out</button></div>`;
  document.body.prepend(header);
  $('#logout').addEventListener('click', async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch {
      /* already logged out */
    }
    flashNext('You have been logged out.');
    location.href = '/';
  });
}

/** Footer with the Demo tools link (DEMO_PLAN.md §1), only when the Demo tools API exists. */
export async function drawFooter() {
  const footer = document.createElement('footer');
  footer.innerHTML = 'Aero — aircraft rental and scheduling (SE 451, Fall 2026)';
  document.body.append(footer);
  try {
    await api('/demo/clock');
    footer.innerHTML += ' · <a href="demo.html">Demo tools</a> · <a href="outbox.html">Outbox</a>';
  } catch {
    /* production: no demo tools */
  }
}

/** Run an async action, showing its confirmation or its error (spec 3.1). */
export async function act(fn) {
  try {
    const res = await fn();
    if (res?.message) showOk(res.message);
    return res;
  } catch (e) {
    showError(e);
    return null;
  }
}

/** Fill a <select> with options [{ value, label, disabled }]. */
export function fillSelect(sel, options, selected) {
  sel.innerHTML = options
    .map((o) => `<option value="${esc(o.value)}"${o.disabled ? ' disabled' : ''}${String(o.value) === String(selected) ? ' selected' : ''}>${esc(o.label)}</option>`)
    .join('');
}

export const ENDORSEMENT_LABELS = { complex: 'Complex', high_performance: 'High-performance', tailwheel: 'Tailwheel' };

/** Replace the page content below the message area. */
export function page(html) {
  const m = $('main');
  const f = flashBox();
  m.innerHTML = html;
  m.prepend(f);
}

/** Forget the cached app clock (after a Demo tools jump). */
export function resetAppNow() {
  nowCache = null;
}
