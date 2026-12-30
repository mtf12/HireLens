// Sorting the applicants table by score, applied date, name or experience.

if (typeof module !== 'undefined') Object.assign(globalThis, require('./stages.js'));

const SORT_FIELDS = ['score', 'applied', 'name', 'experience'];

// The value a candidate is sorted by for one field, or null when it has none.
function sortValue(candidate, field) {
  if (field === 'score') return currentScore(candidate);
  if (field === 'applied') {
    const time = Date.parse(candidate.created_at || '');
    return Number.isFinite(time) ? time : null;
  }
  if (field === 'name') return String(candidate.full_name || '').trim().toLowerCase() || null;
  if (field === 'experience') {
    const years = candidate.years_experience;
    return years === null || years === undefined || years === '' || !Number.isFinite(Number(years)) ? null : Number(years);
  }
  return null;
}

// Compare two sort values; strings use the alphabet, numbers their size.
function compareValues(a, b) {
  if (typeof a === 'string' && typeof b === 'string') return a.localeCompare(b);
  return a - b;
}

// A sorted copy of the list; candidates without a value always go last, ties keep their order.
function sortCandidates(candidates, field, dir) {
  const key = SORT_FIELDS.includes(field) ? field : 'score';
  const sign = dir === 'asc' ? 1 : -1;
  return (candidates || [])
    .map((candidate, index) => ({ candidate, index, value: sortValue(candidate, key) }))
    .sort((a, b) => {
      if (a.value === null && b.value === null) return a.index - b.index;
      if (a.value === null) return 1;
      if (b.value === null) return -1;
      return sign * compareValues(a.value, b.value) || a.index - b.index;
    })
    .map((item) => item.candidate);
}

// The next sort after a header click: same field flips the direction, a new field starts at its natural direction.
function nextSort(current, field) {
  if (current && current.field === field) return { field, dir: current.dir === 'asc' ? 'desc' : 'asc' };
  return { field, dir: field === 'name' ? 'asc' : 'desc' };
}

if (typeof module !== 'undefined') {
  module.exports = { SORT_FIELDS, sortValue, sortCandidates, nextSort };
}
