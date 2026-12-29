// Apply page (apply.html?job=<id>): load the position, fill in the form (optionally from the CV) and submit.

// Show one of the page states (loading, missing, form, done) and hide the others.
function showApplyView(id) {
  for (const view of ['loading-view', 'missing-view', 'apply-view', 'done-view']) show($(view), view === id);
  window.scrollTo(0, 0);
}

// Load the position named in the link, or explain why it can't be applied to.
async function loadApplyJob() {
  const jobId = new URLSearchParams(location.search).get('job');
  if (!jobId) return showApplyMissing('missing');
  showApplyView('loading-view');
  const result = await loadPublicJob(jobId);
  if (!result.ok) return showApplyMissing('error');
  if (!result.job) return showApplyMissing('missing');
  if (!isOpenForApplicants(result.job)) return showApplyMissing('closed');
  openApplyForm(result.job);
}

// Explain that the position can't be applied to: 'missing', 'closed' or 'error' (with Try again).
function showApplyMissing(reason) {
  $('missing-title').textContent = t('missing.' + reason + 'Title');
  $('missing-text').textContent = t('missing.' + reason + 'Text');
  show($('retry-btn'), reason === 'error');
  setTitle(t('missing.pageTitle'));
  showApplyView('missing-view');
}

// Fill the page header with the position, restore any saved answers and show the form.
function openApplyForm(job) {
  applyState.job = job;
  $('apply-title').textContent = job.title;
  $('apply-reqs').textContent = requirementsPreview(job.requirements);
  $('apply-chips').replaceChildren(...jobChips(job));
  $('apply-icon').replaceChildren(jobIcon(job, 'lg'));
  $('reqs-link').href = 'job.html?job=' + encodeURIComponent(job.id);
  setTitle(job.title);
  setFile(null);
  showApplyView('apply-view');
  announceRestoredDraft(job.id, restoreDraft(job.id));
}

// Tell the applicant their earlier answers are back, with a button to start over.
function announceRestoredDraft(jobId, filled) {
  if (!filled) return;
  toast(t('apply.draftRestored'), 'info', {
    duration: 8000,
    action: { label: t('apply.startOver'), onClick: () => discardDraft(jobId) },
  });
}

// The requirements as one short line: "Python · PyTorch · Docker".
function requirementsPreview(text) {
  return String(text || '').split('\n')
    .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
    .join('  ·  ');
}

// Highlight the current step in the 1-2-3 progress list.
function updateSteps() {
  const current = applyState.submitting ? 3 : applyState.file ? 2 : 1;
  for (const li of $('steps').children) {
    const step = Number(li.dataset.step);
    li.classList.toggle('done', step < current);
    li.classList.toggle('current', step === current);
    if (step === current) li.setAttribute('aria-current', 'step');
    else li.removeAttribute('aria-current');
  }
}

// Check the form, the CV and the consent box before sending; returns true when all is fine.
function checkApplication(notice) {
  if (!$('apply-form').reportValidity()) return false;
  if (!applyState.file) {
    setNotice(notice, 'error', t('apply.errNoCv'));
    $('drop-bottom').focus();
    return false;
  }
  return true;
}

// The form values and the CV as one multipart body, with the field names n8n expects.
function applicationBody() {
  const body = new FormData();
  body.append('cv', applyState.file);
  body.append('job_id', applyState.job.id);
  for (const name of APPLY_FIELDS) body.append(name, $(name).value.trim());
  for (const name of EXTRA_FIELDS) if ($(name).value.trim()) body.append(name, $(name).value.trim());
  return body;
}

// The message for a failed submit.
function submitErrorText(res) {
  const error = res.data && res.data.error;
  if (error === 'already_applied') return t('apply.errAlreadyApplied');
  if (error === 'invalid_request') return t('apply.errInvalid');
  if (error === 'not_pdf') return t('apply.errPdf');
  if (error === 'no_text') return t('apply.errNoText');
  if (error === 'job_not_open') return t('missing.closedText');
  if (error === 'too_many_requests') return t('apply.errLimit');
  if (error === 'file_too_large' || res.status === 413) return t('apply.errSize');
  return res.status === 0 ? t('common.offline') : t('apply.errSubmit');
}

// Send the application, then show the thank-you view and forget the draft.
async function submitApplication(event) {
  event.preventDefault();
  if (applyState.parsing || applyState.submitting) return;
  const notice = $('apply-notice');
  if (!checkApplication(notice)) return;
  applyState.submitting = true;
  updateSteps();
  setBusy(true);
  setButtonLoading($('submit-btn'), true, t('apply.submitting'));
  clearNotice(notice);
  const res = await api('/submit-application', { method: 'POST', body: applicationBody() });
  applyState.submitting = false;
  setButtonLoading($('submit-btn'), false, t('apply.submit'));
  setBusy(false);
  updateSteps();
  if (!(res.ok && res.data && res.data.ok)) return setNotice(notice, 'error', submitErrorText(res));
  clearDraft(applyState.job.id);
  $('done-job').textContent = applyState.job.title;
  $('done-job-icon').replaceChildren(jobIcon(applyState.job, 'sm'));
  if (res.data.demo) showDemoDone();
  showApplyView('done-view');
}

// The thank-you view of the public demo: the application was checked but not saved.
function showDemoDone() {
  for (const [id, key] of [['done-title', 'demo.doneTitle'], ['done-text', 'demo.doneText']]) {
    $(id).dataset.i18n = key;
    $(id).textContent = t(key);
  }
  show($('done-steps'), false);
}

// The years-of-experience choices for its list: 0 to 40.
function experienceOptions() {
  return times(41, (_, n) => String(n));
}

// The graduation-year choices for its list: five years ahead, back to 1970.
function graduationOptions() {
  const last = new Date().getFullYear() + 5;
  return times(last - 1969, (_, n) => String(last - n));
}

// Start the apply page.
function startApply() {
  makeCombo($('years_experience'), experienceOptions());
  makeCombo($('graduation_year'), graduationOptions());
  for (const type of ['dragover', 'drop']) window.addEventListener(type, (e) => e.preventDefault());
  wireDropzone($('drop-top'), $('input-top'), autofill);
  wireDropzone($('drop-bottom'), $('input-bottom'), attachOnly);
  $('sample-btn').addEventListener('click', useSampleCv);
  $('refill-btn').addEventListener('click', () => autofill(applyState.file));
  $('remove-top').addEventListener('click', removeFile);
  $('remove-bottom').addEventListener('click', removeFile);
  $('apply-form').addEventListener('submit', submitApplication);
  $('apply-form').addEventListener('input', debounce(() => applyState.job && saveDraft(applyState.job.id), 400));
  $('retry-btn').addEventListener('click', loadApplyJob);
  loadApplyJob();
}

initPage(startApply);
