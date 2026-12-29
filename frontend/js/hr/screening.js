// AI screening: start it, follow its progress by polling /candidates, and re-screen one applicant.

const POLL_EVERY = 3000;
const POLL_LIMIT = 8 * 60 * 1000;

// Wait a number of milliseconds.
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Enable "Screen with AI" only when there are applicants and no screening is running.
function syncScreenButton() {
  if (!hr.job) return;
  $('screen-btn').disabled = hr.screeningJobs.has(hr.job.id) || hr.loading || !hr.candidates.length;
}

// How many applicants in the list already have an AI result.
function countScreened(list) {
  return list.filter((c) => aiResult(c) !== null).length;
}

// Show the progress bar: "12 of 40 screened" (an empty total shows a moving bar).
function setScreeningProgress(done, total) {
  show($('screen-progress'), true);
  const bar = $('screen-progress-fill');
  bar.classList.toggle('busy', !total);
  bar.style.width = total ? Math.min(100, (done / total) * 100) + '%' : '';
  $('screen-progress-text').textContent = total ? t('screen.progress', { done: Math.min(done, total), total }) : t('screen.starting');
}

// Hide the progress bar.
function hideScreeningProgress() {
  show($('screen-progress'), false);
}

// Why a screening did not start: another one is running, or the AI service or its limits.
function screenErrorText(res) {
  return t(res.data && res.data.error === 'screening_busy' ? 'screen.busy' : 'screen.error');
}

// Screen the applicants who have no AI result yet.
async function screenAll() {
  const job = hr.job;
  if (!job || hr.screeningJobs.has(job.id)) return;
  hr.screeningJobs.add(job.id);
  syncScreenButton();
  setScreeningProgress(0, 0);
  const baseline = countScreened(hr.candidates);
  const res = await hrPost('/screen', { job_id: job.id, only_unscreened: true });
  if (expiredIf403(res)) return hr.screeningJobs.delete(job.id);
  if (!res.ok) return endScreening(job, 'error', screenErrorText(res));
  if (res.data && res.data.started) {
    const total = Number(res.data.total) || 0;
    if (!total) return endScreening(job, 'info', t('screen.nothing'));
    return pollScreening(job, total, baseline);
  }
  endScreening(job, 'success', t('screen.finished'));
}

// Poll the applicants every 3 seconds until the new results are in, or stop after 8 minutes.
async function pollScreening(job, total, baseline) {
  const started = Date.now();
  let done = 0;
  while (done < total && Date.now() - started < POLL_LIMIT) {
    if (hr.job && hr.job.id === job.id) setScreeningProgress(done, total);
    await sleep(POLL_EVERY);
    if (!hr.key) return hr.screeningJobs.delete(job.id);
    const result = await fetchCandidates(job.id);
    if (!result.ok) continue;
    done = countScreened(result.list) - baseline;
    if (hr.job && hr.job.id === job.id) showFreshCandidates(result.list);
  }
  if (done >= total) endScreening(job, 'success', t('screen.finishedCount', { n: total }));
  else endScreening(job, 'error', t('screen.timeout', { done: Math.max(0, done), total }));
}

// Swap in a fresh applicants list (from polling) and redraw.
function showFreshCandidates(list) {
  if (JSON.stringify(list) === JSON.stringify(hr.candidates)) return;
  hr.candidates = list;
  pruneSelection();
  renderCandidatesUi();
}

// Finish a screening run: say how it went and reload when the position is still open.
async function endScreening(job, kind, message) {
  hr.screeningJobs.delete(job.id);
  toast(message, kind);
  if (!hr.job || hr.job.id !== job.id) return;
  hideScreeningProgress();
  await loadCandidates();
}

// Ask the AI to screen one applicant again and wait for the new result.
async function rescreenCandidate(candidate, button) {
  const job = hr.job;
  const before = JSON.stringify(aiResult(candidate));
  setButtonLoading(button, true, t('drawer.rescreening'));
  const res = await hrPost('/screen', { job_id: job.id, candidate_id: candidate.id });
  if (expiredIf403(res)) return;
  if (!res.ok) {
    if (button.isConnected) setButtonLoading(button, false, t('drawer.rescreen'));
    return toast(screenErrorText(res), 'error');
  }
  if (res.data && res.data.started) await waitForNewResult(job, candidate.id, before);
  else if (hr.job && hr.job.id === job.id) showFreshCandidates((await fetchCandidates(job.id)).list);
  if (button.isConnected) setButtonLoading(button, false, t('drawer.rescreen'));
  toast(t('screen.rescreened', { name: candidate.full_name || '' }));
}

// Poll until one applicant's AI result changes (at most 8 minutes).
async function waitForNewResult(job, candidateId, before) {
  const started = Date.now();
  while (Date.now() - started < POLL_LIMIT && hr.key) {
    await sleep(POLL_EVERY);
    const result = await fetchCandidates(job.id);
    const fresh = result.list.find((c) => String(c.id) === String(candidateId));
    if (fresh && JSON.stringify(aiResult(fresh)) !== before) {
      if (hr.job && hr.job.id === job.id) showFreshCandidates(result.list);
      return;
    }
  }
}
