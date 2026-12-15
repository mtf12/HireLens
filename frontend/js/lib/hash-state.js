// Saving the HR view (position, filters, sort, page) in the URL hash so a refresh keeps it.

const DEFAULT_VIEW = {
  job: '', stage: 'all', sort: 'score', dir: 'desc', page: 1,
  query: '', scoreMin: null, scoreMax: null, expMin: null, expMax: null, skills: '',
};

const HASH_KEYS = {
  job: 'job', stage: 'stage', sort: 'sort', dir: 'dir', page: 'page', query: 'q',
  scoreMin: 'smin', scoreMax: 'smax', expMin: 'emin', expMax: 'emax', skills: 'skills',
};

// Read the view from a hash like "#job=1&stage=interview&page=2"; anything missing gets its default.
function readHashState(hash) {
  const params = new URLSearchParams(String(hash || '').replace(/^#/, ''));
  const view = { ...DEFAULT_VIEW };
  for (const [field, key] of Object.entries(HASH_KEYS)) {
    if (!params.has(key)) continue;
    const raw = params.get(key);
    view[field] = typeof DEFAULT_VIEW[field] === 'number' || DEFAULT_VIEW[field] === null ? numberOrNull(raw) : raw;
  }
  view.page = Math.max(1, Math.floor(view.page || 1));
  view.dir = view.dir === 'asc' ? 'asc' : 'desc';
  return view;
}

// Write the view as a hash, leaving out everything that still has its default value.
function writeHashState(view) {
  const params = new URLSearchParams();
  for (const [field, key] of Object.entries(HASH_KEYS)) {
    const value = view[field];
    if (value === null || value === undefined || value === '' || value === DEFAULT_VIEW[field]) continue;
    params.set(key, String(value));
  }
  const text = params.toString();
  return text ? '#' + text : '';
}

// A number, or null for an empty or broken value.
function numberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

if (typeof module !== 'undefined') {
  module.exports = { DEFAULT_VIEW, readHashState, writeHashState };
}
