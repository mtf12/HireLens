// Shared helpers used by both pages (careers and HR console).

const API = window.CV_CONFIG.API_BASE.replace(/\/$/, '');

const $ = (id) => document.getElementById(id);

// Build a DOM element. Text always goes through textContent, so data coming
// from the database (names, job titles, AI reasons) can never inject HTML.
//   el('button', { class: 'ghost', text: 'Save', onclick: save })
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

// Call `make` n times and return the results, e.g. a few loading placeholders.
function times(n, make) {
  return Array.from({ length: n }, make);
}

// A small spinning circle for loading states.
function spinner() {
  return el('span', { class: 'spinner', 'aria-hidden': 'true' });
}

// ---------- Talking to n8n ----------

// Call an n8n webhook. Never throws: a network failure comes back as status 0.
async function api(path, options = {}) {
  try {
    // ngrok's free plan shows a warning page to browsers unless this header is sent.
    const headers = { 'ngrok-skip-browser-warning': 'true', ...(options.headers || {}) };
    const res = await fetch(API + path, { ...options, headers });
    let data = null;
    try { data = await res.json(); } catch { /* empty or non-JSON body */ }
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

// n8n answers [{}] when a query has no rows, so keep only real records.
function rows(data) {
  return (Array.isArray(data) ? data : []).filter((r) => r && r.id);
}

// ---------- Showing and hiding things ----------

function show(node, visible) {
  node.hidden = !visible;
}

// Notices are the coloured message boxes (info, success, warn, error).
// An empty message hides the box.
function setNotice(node, kind, message) {
  node.className = 'notice ' + kind;
  node.textContent = message;
  node.hidden = !message;
}

// Hide a notice box.
function clearNotice(node) {
  setNotice(node, 'info', '');
}

// An info notice with a spinner, for "please wait" messages.
function setLoadingNotice(node, message) {
  node.className = 'notice info';
  node.replaceChildren(spinner(), message);
  node.hidden = false;
}

// Swap a button's label for a spinner while its request is running.
function setButtonLoading(button, loading, label) {
  button.disabled = loading;
  if (loading) button.replaceChildren(spinner(), label);
  else button.textContent = label;
}

// ---------- Jobs cache (so positions show instantly) ----------

const JOBS_CACHE_KEY = 'cv_jobs_cache';

// Read the last saved list of positions (empty list if none or storage is blocked).
function readJobsCache() {
  try { return JSON.parse(localStorage.getItem(JOBS_CACHE_KEY)) || []; } catch { return []; }
}

// Save the list of positions so the next page load can show it right away.
function saveJobsCache(jobs) {
  try { localStorage.setItem(JOBS_CACHE_KEY, JSON.stringify(jobs)); } catch { /* storage blocked */ }
}

// ---------- Light / dark mode ----------
// The <head> of every page sets data-theme before the first paint (no flash).
// Until the visitor picks one, the page follows the system setting.

const THEME_KEY = 'cv_theme';

// The mode the visitor picked earlier, or null if they never picked one.
function savedTheme() {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}

// Switch the page to light or dark and keep the toggle button and browser bar in step.
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const button = $('theme-btn');
  if (button) button.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#000000' : '#f5f5f7';
}

// Flip between light and dark and remember the choice.
function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, next); } catch { /* storage blocked */ }
  applyTheme(next);
}

// Put the switch at the right end of the header.
(function setupTheme() {
  const host = document.querySelector('.top .top-actions');
  if (host) {
    host.prepend(el('button', { type: 'button', class: 'icon-btn theme-btn', id: 'theme-btn', onclick: toggleTheme },
      el('span', { class: 'theme-icon', 'aria-hidden': 'true' })));
  }
  const system = matchMedia('(prefers-color-scheme: dark)');
  applyTheme(savedTheme() || (system.matches ? 'dark' : 'light'));
  system.addEventListener('change', (e) => { if (!savedTheme()) applyTheme(e.matches ? 'dark' : 'light'); });
})();

// ---------- Job categories ----------
// Positions have no department field, so the category is guessed from the title.
// It only picks an icon and a colour; nothing depends on it being right.

const JOB_CATEGORIES = [
  { key: 'engineering', label: 'Engineering', match: /engineer|developer|software|front.?end|back.?end|full.?stack|devops|machine learning|\bml\b|\bai\b|data|\bqa\b|test/i },
  { key: 'design', label: 'Design', match: /design|\bux\b|\bui\b|creative/i },
  { key: 'support', label: 'Customer Support', match: /customer|support|service|help.?desk|call cent/i },
  { key: 'marketing', label: 'Sales & Marketing', match: /market|sales|growth|content|seo|social|brand/i },
  { key: 'finance', label: 'Finance', match: /financ|account|audit|payroll/i },
  { key: 'people', label: 'People', match: /\bhr\b|human resources|recruit|talent|people/i },
];

// Find the category of a position from its title (General when nothing matches).
function jobCategory(title) {
  return JOB_CATEGORIES.find((c) => c.match.test(title || '')) || { key: 'general', label: 'General' };
}

// The coloured icon square for a position. size: '' (cards), 'lg' (page headers) or 'sm' (HR sidebar).
function jobIcon(job, size = '') {
  return el('div', { class: 'job-icon cat-' + jobCategory(job.title).key + (size ? ' ' + size : ''), 'aria-hidden': 'true' });
}

// Count a number up from 0, so figures arrive with a little motion (skipped for reduced motion).
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// Animate a number from 0 up to `value`.
function countTo(node, value) {
  if (reduceMotion || !value) { node.textContent = String(value); return; }
  const start = performance.now();
  const duration = 600;
  const step = (now) => {
    const t = Math.min(1, (now - start) / duration);
    node.textContent = String(Math.round(value * (1 - Math.pow(1 - t, 3))));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Replay an element's entrance animation (e.g. when HR switches positions).
function replayEnter(node) {
  node.classList.remove('enter');
  void node.offsetWidth;
  node.classList.add('enter');
}

// ---------- Reveal on scroll ----------
// Cards fade and slide in the first time they scroll into view.
// Skipped when the visitor asked for reduced motion or the browser can't observe.

const revealObserver = 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches
  ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('in');
      revealObserver.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -40px 0px' })
  : null;

// Fade and slide the given elements in when they first scroll into view.
function reveal(nodes) {
  if (!revealObserver) return;
  [...nodes].forEach((node, i) => {
    if (node.dataset.revealed) return;
    node.dataset.revealed = '1';
    node.classList.add('reveal');
    node.style.transitionDelay = Math.min(i, 6) * 70 + 'ms';
    // Once it has arrived, hand the element back to its normal styles (hover effects etc.).
    node.addEventListener('transitionend', () => {
      node.classList.remove('reveal', 'in');
      node.style.transitionDelay = '';
    }, { once: true });
    revealObserver.observe(node);
  });
}

// ---------- Toasts ----------
// Short confirmations that slide up at the bottom and go away on their own.
// Errors stay as notices on the page, because the user needs to read and act on them.

const toastHost = el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
document.body.append(toastHost);

// Show a short message at the bottom of the screen for 4 seconds.
function toast(message, kind = 'success') {
  const item = el('div', { class: 'toast ' + kind }, el('span', { class: 'toast-dot', 'aria-hidden': 'true' }), message);
  toastHost.append(item);
  requestAnimationFrame(() => requestAnimationFrame(() => item.classList.add('show')));
  setTimeout(() => {
    item.classList.remove('show');
    setTimeout(() => item.remove(), 400);
  }, 4000);
}

// ---------- Confirm dialog ----------
// An in-page replacement for confirm(). Resolves true only when the action button is pressed;
// Cancel, Esc and a click outside all resolve false. Cancel has focus, so Enter is safe.

function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    let dialog;
    const finish = (ok) => {
      dialog.close();
      dialog.remove();
      resolve(ok);
    };
    const cancel = el('button', { type: 'button', class: 'ghost', text: 'Cancel', onclick: () => finish(false) });
    dialog = el('dialog', { class: 'confirm-dialog', 'aria-labelledby': 'confirm-title', 'aria-describedby': 'confirm-text' },
      el('div', { class: 'dialog-body' },
        el('h2', { id: 'confirm-title', class: 'confirm-title', text: title }),
        el('p', { id: 'confirm-text', class: 'hint', text: message }),
      ),
      el('div', { class: 'dialog-foot' },
        cancel,
        el('button', { type: 'button', class: danger ? 'danger-solid' : '', text: confirmLabel, onclick: () => finish(true) }),
      ),
    );
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) finish(false); });
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}
