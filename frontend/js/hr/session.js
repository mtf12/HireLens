// Signing in and out of the HR console with the team access key, and sending requests with that key.

const KEY_STORAGE = 'cv_hr_key';

// The key saved for this tab (sessionStorage forgets it when the tab closes).
function readKey() {
  try { return sessionStorage.getItem(KEY_STORAGE) || ''; } catch { return ''; }
}

// Remember the key for this tab, or forget it when key is empty.
function saveKey(key) {
  try {
    if (key) sessionStorage.setItem(KEY_STORAGE, key);
    else sessionStorage.removeItem(KEY_STORAGE);
  } catch { return; }
}

// Call an HR endpoint with the x-hr-key header.
function hrApi(path, options = {}) {
  return api(path, { ...options, headers: { ...(options.headers || {}), 'x-hr-key': hr.key } });
}

// Send JSON to an HR endpoint.
function hrPost(path, payload) {
  return postJson(path, payload, { 'x-hr-key': hr.key });
}

// Sign out when the server rejected the key; returns true when it did.
function expiredIf403(res) {
  if (res.status !== 403) return false;
  sessionExpired();
  return true;
}

// The text for a change that was not saved: the server is offline, the public demo refused it, or the given message.
function notSavedText(res, key) {
  if (res.status === 0) return t('common.offline');
  return t(res.data && res.data.error === 'demo_read_only' ? 'demo.readOnly' : key);
}

// Check the key against an HR endpoint: true, false, or null when the server can't be reached.
async function checkKey() {
  const res = await hrApi('/candidates?job_id=00000000-0000-0000-0000-000000000000');
  return res.status === 0 ? null : res.ok;
}

// Show one of the top views (session check, sign-in, dashboard).
function showOnly(view) {
  for (const id of ['boot-view', 'login-view', 'dash-view']) show($(id), id === view);
  show($('logout-btn'), view === 'dash-view');
}

// The value sent in the x-hr-key header: "username:password".
function accessKey(user, password) {
  return user + ':' + password;
}

// Check the username and password typed in the sign-in form and open the dashboard if they are valid.
async function login(event) {
  event.preventDefault();
  const notice = $('login-notice');
  const user = $('hr-user').value.trim();
  const password = $('hr-key').value.trim();
  if (!user || !password) {
    setNotice(notice, 'error', t('login.enterKey'));
    return $(user ? 'hr-key' : 'hr-user').focus();
  }
  hr.key = accessKey(user, password);
  setButtonLoading($('login-btn'), true, t('login.signingIn'));
  const valid = await checkKey();
  setButtonLoading($('login-btn'), false, t('login.signIn'));
  if (valid === null) return setNotice(notice, 'error', t('common.offline'));
  if (!valid) {
    setNotice(notice, 'error', t('login.badKey'));
    return $('hr-key').select();
  }
  saveKey(hr.key);
  enterDashboard();
}

// Forget the key and everything loaded with it, and show the sign-in form.
function logout(message = '') {
  saveKey('');
  hr.key = '';
  hr.job = null;
  hr.jobs = [];
  hr.candidates = [];
  hr.selected.clear();
  $('hr-key').value = '';
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  showOnly('login-view');
  setNotice($('login-notice'), 'error', message);
  $($('hr-user').value ? 'hr-key' : 'hr-user').focus();
}

// Sign out with a message, used whenever the server rejects the key.
function sessionExpired() {
  logout(t('login.expired'));
}

// Show the dashboard and load the positions, reopening the position saved in the address bar.
function enterDashboard() {
  clearNotice($('login-notice'));
  showOnly('dash-view');
  loadViewFromHash();
  showEmptyState();
  loadHrJobs();
}

// Skip the sign-in form when this tab still has a valid key.
async function restoreSession() {
  hr.key = readKey();
  if (!hr.key) return showOnly('login-view');
  showOnly('boot-view');
  const valid = await checkKey();
  if (valid) return enterDashboard();
  if (valid === null) {
    showOnly('login-view');
    return setNotice($('login-notice'), 'error', t('common.offline'));
  }
  sessionExpired();
}

// Show or hide the characters of the access key.
function toggleKeyVisibility() {
  const input = $('hr-key');
  const visible = input.type === 'password';
  input.type = visible ? 'text' : 'password';
  $('toggle-key').setAttribute('aria-pressed', String(visible));
  $('toggle-key').setAttribute('aria-label', t(visible ? 'login.hideKey' : 'login.showKey'));
}
