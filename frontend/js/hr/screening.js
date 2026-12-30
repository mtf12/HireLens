// AI screening: start it, follow its run by polling /candidates, and re-screen one applicant.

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

// How many applicants in the list have a result saved by this screening run.
function countFromRun(list, run) {
  return list.filter((c) => (aiResult(c) || {}).run_id === run).length;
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

// Screen the applicants who have no AI result for the position as it is now.
async function screenAll() {
  const job = hr.job;
  if (!job || hr.screeningJobs.has(job.id)) return;
  hr.screeningJobs.add(job.id);
  syncScreenButton();
  setScreeningProgress(0, 0);
  try {
    const end = await runScreening(job, {}, {
      nothing: () => ['info', t('screen.nothing')],
      done: (total) => ['success', t('screen.finishedCount', { n: total })],
      timeout: (done, total) => ['error', t('screen.timeout', { done, total })],
    }, setScreeningProgress);
    if (end) toast(end[1], end[0]);
  } finally {
    hr.screeningJobs.delete(job.id);
    if (hr.job && hr.job.id === job.id) {
      hideScreeningProgress();
      loadCandidates();
    }
  }
}

// Ask the AI to screen one applicant again and wait for the new result.
async function rescreenCandidate(candidate, button) {
  const name = candidate.full_name || '';
  setButtonLoading(button, true, t('drawer.rescreening'));
  try {
    const end = await runScreening(hr.job, { candidate_id: candidate.id }, {
      nothing: () => ['error', t('screen.notFound')],
      done: () => ['success', t('screen.rescreened', { name })],
      timeout: () => ['error', t('screen.notConfirmed', { name })],
    });
    if (end) toast(end[1], end[0]);
  } finally {
    if (button.isConnected) setButtonLoading(button, false, t('drawer.rescreen'));
  }
}

// Start a screening and follow it to its end. Returns [kind, message] for the toast, or null after signing out.
// It is a success only when every result of this run was seen in the list.
async function runScreening(job, request, texts, onProgress = () => {}) {
  const res = await hrPost('/screen', { job_id: job.id, ...request });
  if (expiredIf403(res)) return null;
  const { started, total, run } = res.data || {};
  if (!res.ok || !started) return ['error', screenErrorText(res)];
  if (!total) return texts.nothing();
  const { outcome, done } = await followRun(job, run, total, onProgress);
  if (outcome === 'cancelled') return null;
  if (outcome === 'done') return texts.done(total);
  return outcome === 'offline' ? ['error', t('screen.lost')] : texts.timeout(done, total);
}

// Poll the applicants every 3 seconds until the run has saved all its results, for at most 8 minutes.
// The outcome is 'done', 'timeout', 'offline' (the last request failed too) or 'cancelled' (signed out).
async function followRun(job, run, total, onProgress) {
  const { key } = hr;
  const started = Date.now();
  let done = 0;
  let online = true;
  while (run && Date.now() - started < POLL_LIMIT) {
    if (hr.job && hr.job.id === job.id) onProgress(done, total);
    await sleep(POLL_EVERY);
    if (hr.key !== key) return { outcome: 'cancelled', done };
    const result = await fetchCandidates(job.id);
    if (hr.key !== key || expiredIf403(result)) return { outcome: 'cancelled', done };
    online = result.ok;
    if (!online) continue;
    done = countFromRun(result.list, run);
    if (hr.job && hr.job.id === job.id) showFreshCandidates(result.list);
    if (done >= total) return { outcome: 'done', done };
  }
  return { outcome: online ? 'timeout' : 'offline', done };
}

// Swap in a fresh applicants list (from polling) and redraw.
function showFreshCandidates(list) {
  if (JSON.stringify(list) === JSON.stringify(hr.candidates)) return;
  hr.candidates = list;
  pruneSelection();
  renderCandidatesUi();
}
