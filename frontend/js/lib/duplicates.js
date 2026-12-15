// Spotting applicants who applied to more than one position.

// How many positions the candidate applied to, or null when it is one or unknown (no badge then).
function duplicateCount(candidate) {
  const n = Number(candidate && candidate.application_count);
  return Number.isFinite(n) && n > 1 ? Math.floor(n) : null;
}

if (typeof module !== 'undefined') {
  module.exports = { duplicateCount };
}
