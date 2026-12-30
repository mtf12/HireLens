// Filters for the applicants table: stage, search text, score range, experience range and skills.

if (typeof module !== 'undefined') Object.assign(globalThis, require('./stages.js'));

const DEFAULT_FILTERS = { stage: 'all', query: '', scoreMin: null, scoreMax: null, expMin: null, expMax: null, skills: '' };

// A number from a form field or the URL, or null when it is empty or not a number.
function toNumberOrNull(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// True when the candidate is in the chosen stage ("all" keeps everyone).
function matchesStage(candidate, stage) {
  if (!stage || stage === 'all') return true;
  return effectiveStage(candidate) === stage;
}

// True when the search text appears in the name, email, phone, title, skills or education.
function matchesQuery(candidate, query) {
  const text = String(query || '').trim().toLowerCase();
  if (!text) return true;
  const c = candidate;
  return [c.full_name, c.email, c.phone, c.current_title, c.skills, c.university, c.degree]
    .filter(Boolean).join(' ').toLowerCase().includes(text);
}

// True when the value is inside the range; an empty range keeps everything, a missing value fails a set range.
function inRange(value, min, max) {
  const low = toNumberOrNull(min);
  const high = toNumberOrNull(max);
  if (low === null && high === null) return true;
  if (value === null || value === undefined) return false;
  if (low !== null && value < low) return false;
  if (high !== null && value > high) return false;
  return true;
}

// The skills typed in the filter box as a clean lowercase list ("Python, SQL" -> ["python", "sql"]).
function splitSkills(text) {
  return String(text || '').split(/[,;\n،]/).map((s) => s.trim().toLowerCase()).filter(Boolean);
}

// True when the candidate lists at least one of the wanted skills.
function matchesSkills(candidate, skillsText) {
  const wanted = splitSkills(skillsText);
  if (!wanted.length) return true;
  const have = String(candidate.skills || '').toLowerCase();
  return wanted.some((skill) => have.includes(skill));
}

// Keep the candidates that pass every filter.
function filterCandidates(candidates, filters) {
  const f = { ...DEFAULT_FILTERS, ...(filters || {}) };
  return (candidates || []).filter((c) =>
    matchesStage(c, f.stage)
    && matchesQuery(c, f.query)
    && inRange(currentScore(c), f.scoreMin, f.scoreMax)
    && inRange(toNumberOrNull(c.years_experience), f.expMin, f.expMax)
    && matchesSkills(c, f.skills));
}

// True when any filter other than the stage is set, so the UI can show a "filters on" dot.
function hasAdvancedFilters(filters) {
  const f = { ...DEFAULT_FILTERS, ...(filters || {}) };
  return [f.scoreMin, f.scoreMax, f.expMin, f.expMax].some((v) => toNumberOrNull(v) !== null) || splitSkills(f.skills).length > 0;
}

if (typeof module !== 'undefined') {
  module.exports = { DEFAULT_FILTERS, toNumberOrNull, matchesStage, matchesQuery, inRange, splitSkills, matchesSkills, filterCandidates, hasAdvancedFilters };
}
