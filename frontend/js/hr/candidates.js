// Loading the applicants of the selected position and saving changes to one applicant.

// Fetch the applicants of a position; returns { ok, status, list }.
async function fetchCandidates(jobId) {
  const res = await hrApi('/candidates?job_id=' + encodeURIComponent(jobId));
  return { ok: res.ok, status: res.status, list: res.ok ? rows(res.data) : [] };
}

// Load the applicants of the selected position and draw everything that depends on them.
async function loadCandidates() {
  const jobId = hr.job.id;
  hr.loading = true;
  hr.candidates = [];
  $('refresh-btn').disabled = true;
  renderCandidatesUi();
  const result = await fetchCandidates(jobId);
  if (expiredIf403(result)) return;
  if (!hr.job || hr.job.id !== jobId) return;
  hr.loading = false;
  $('refresh-btn').disabled = false;
  hr.candidates = result.list;
  if (!result.ok) toast(t(result.status === 0 ? 'common.offline' : 'cand.loadError'), 'error');
  pruneSelection();
  renderCandidatesUi(result.ok ? '' : t('cand.loadErrorRow'));
  syncScreenButton();
}

// Redraw everything that shows applicants: dashboard, stage cards, table, selection and drawer.
function renderCandidatesUi(errorText = '') {
  renderDashboard();
  renderStageCards();
  renderTable(errorText);
  renderSelection();
  refreshDrawer();
}

// Merge new fields into a loaded candidate and redraw.
function updateCandidate(id, fields, redraw) {
  const candidate = findCandidate(id);
  if (!candidate) return;
  Object.assign(candidate, fields);
  if (redraw) renderCandidatesUi();
}

// Save fields of one applicant through /candidate-stage; returns true when it worked (hr.lastSave keeps the answer).
async function saveCandidateFields(candidate, fields, { redraw = true } = {}) {
  const res = await hrPost('/candidate-stage', { candidate_id: candidate.id, ...fields });
  hr.lastSave = res;
  if (expiredIf403(res)) return false;
  if (!res.ok || (res.data && res.data.ok === false)) return false;
  const saved = res.data && res.data.candidate ? res.data.candidate : {};
  const stamp = fields.stage ? { stage_changed_at: new Date().toISOString() } : {};
  updateCandidate(candidate.id, { ...fields, ...stamp, ...saved }, redraw);
  return true;
}
