// Talking to the n8n webhooks, and the saved list of positions that makes pages open instantly.

const API = window.CV_CONFIG.API_BASE.replace(/\/$/, '');
const JOBS_CACHE_KEY = 'cv_jobs_cache';

// Call an n8n webhook; never throws: a network failure comes back as status 0.
// n8n answers 200 with an empty body when a workflow stops with an error, so that counts as a failure too.
async function api(path, options = {}) {
  try {
    const headers = { 'ngrok-skip-browser-warning': 'true', ...(options.headers || {}) };
    const res = await fetch(API + path, { ...options, headers });
    let data = null;
    try { data = await res.json(); } catch { data = null; }
    if (res.ok && data === null) return { ok: false, status: 0, data: null };
    return { ok: res.ok, status: res.status, data };
  } catch {
    return { ok: false, status: 0, data: null };
  }
}

// Send JSON with a POST request; extra headers (like the HR key) are added on top.
function postJson(path, payload, headers = {}) {
  return api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
}

// n8n answers [{}] when a query has no rows, so keep only real records.
function rows(data) {
  return (Array.isArray(data) ? data : []).filter((row) => row && row.id);
}

// Read the last saved list of positions (empty list if none or storage is blocked).
function readJobsCache() {
  try { return JSON.parse(localStorage.getItem(JOBS_CACHE_KEY)) || []; } catch { return []; }
}

// Save the list of positions so the next page load can show it right away.
function saveJobsCache(jobs) {
  try { localStorage.setItem(JOBS_CACHE_KEY, JSON.stringify(jobs)); } catch { return; }
}
