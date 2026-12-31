// Candidate stages: the pipeline order and how a candidate's current stage is worked out.

const STAGE_KEYS = ['new', 'screened', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'];

// The AI result of a candidate ({ status, score, reason, outdated, cv_truncated, run_id }), or null when it was not screened yet.
function aiResult(candidate) {
  if (!candidate) return null;
  const screenings = candidate.screenings;
  const first = Array.isArray(screenings) ? screenings[0] : screenings;
  if (first && first.status) return first;
  if (candidate.status) return { status: candidate.status, score: candidate.score, reason: candidate.reason };
  return null;
}

// The AI score as a whole number from 0 to 100, or null when there is none.
function aiScore(candidate) {
  const result = aiResult(candidate);
  const n = result && result.score !== '' && result.score != null ? Number(result.score) : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
}

// True when the position changed after the AI result, so the result no longer answers today's requirements.
function isOutdated(candidate) {
  return Boolean((aiResult(candidate) || {}).outdated);
}

// Historical scores stay visible, but only current scores count toward ranking and filters.
function currentScore(candidate) {
  return isOutdated(candidate) ? null : aiScore(candidate);
}

// The stage the AI result points to: new, shortlisted, rejected or screened. An outdated result points to nothing, so it is new again.
function aiStage(candidate) {
  const result = aiResult(candidate);
  if (!result || isOutdated(candidate)) return 'new';
  const status = String(result.status).toLowerCase();
  if (status === 'accepted') return 'shortlisted';
  if (status === 'rejected') return 'rejected';
  return 'screened';
}

// A stage saved by HR, in today's names ("accepted" becomes "shortlisted", "pending" or unknown becomes null).
function normalizeStage(stage) {
  const value = String(stage || '').trim().toLowerCase();
  if (value === 'accepted') return 'shortlisted';
  return STAGE_KEYS.includes(value) ? value : null;
}

// The stage shown for a candidate: the one HR chose, or else the one the AI result maps to.
function effectiveStage(candidate) {
  return normalizeStage(candidate && candidate.stage) || aiStage(candidate);
}

// True while HR has the applicant in the interview stage; after that a saved appointment is only history.
function inInterviewStage(candidate) {
  return normalizeStage(candidate && candidate.stage) === 'interview';
}

// How many candidates are in each stage, plus "all".
function countStages(candidates) {
  const counts = { all: 0 };
  for (const key of STAGE_KEYS) counts[key] = 0;
  for (const candidate of candidates || []) {
    counts.all += 1;
    counts[effectiveStage(candidate)] += 1;
  }
  return counts;
}

if (typeof module !== 'undefined') {
  module.exports = { STAGE_KEYS, aiResult, aiScore, currentScore, isOutdated, aiStage, normalizeStage, effectiveStage, inInterviewStage, countStages };
}
