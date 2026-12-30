// The CV on the apply page: checking the file, reading it with AI to fill the form, and the two dropzones.

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const SAMPLE_CV = 'assets/sample-cv.pdf';
const APPLY_FIELDS = ['full_name', 'email', 'phone', 'current_title', 'years_experience', 'university', 'degree', 'graduation_year', 'skills'];
const EXTRA_FIELDS = ['visa_status', 'notice_period', 'expected_salary', 'linkedin_url'];

const applyState = { job: null, file: null, parsing: false, submitting: false };

// Attach a file (or none) and show it in both places: the autofill card and the form's attachment section.
function setFile(file) {
  applyState.file = file;
  for (const place of ['top', 'bottom']) {
    show($('drop-' + place), !file);
    show($('chip-' + place), Boolean(file));
    $('name-' + place).textContent = file ? file.name : '';
    $('name-' + place).title = file ? file.name : '';
    $('size-' + place).textContent = file ? formatSize(file.size) : '';
  }
  show($('attach-hint'), !file);
  updateSteps();
}

// File size as "320 KB" or "1.4 MB".
function formatSize(bytes) {
  if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

// Lock the file buttons and the submit button while a request is running.
function setBusy(busy) {
  for (const id of ['sample-btn', 'refill-btn', 'remove-top', 'remove-bottom', 'submit-btn']) $(id).disabled = busy;
}

// Quick checks in the browser before anything is uploaded: PDF and at most 5 MB.
function checkFile(file, notice) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf) setNotice(notice, 'error', t('apply.errPdf'));
  else if (file.size > MAX_FILE_BYTES) setNotice(notice, 'error', t('apply.errSize'));
  return isPdf && file.size <= MAX_FILE_BYTES;
}

// Send the file to parse-cv; the verdict is 'cv', 'not_pdf', 'no_text', 'not_cv' or 'unavailable'.
async function readCv(file, notice, busyText) {
  applyState.parsing = true;
  setFile(file);
  setBusy(true);
  setLoadingNotice(notice, busyText);
  const body = new FormData();
  body.append('cv', file);
  const res = await api('/parse-cv', { method: 'POST', body });
  applyState.parsing = false;
  setBusy(false);
  if (res.status === 400) return { verdict: 'not_pdf' };
  if (res.status === 422 && res.data && res.data.error === 'no_text') return { verdict: 'no_text' };
  if (res.status === 422 || (res.ok && res.data && res.data.is_cv === false)) return { verdict: 'not_cv' };
  if (!res.ok || !res.data) return { verdict: 'unavailable' };
  return { verdict: 'cv', data: res.data };
}

// True for the verdicts that mean the file can't be used as a CV.
function isRefused(verdict) {
  return verdict === 'not_pdf' || verdict === 'no_text' || verdict === 'not_cv';
}

// Explain why the file was refused and drop it.
function rejectFile(verdict, notice) {
  setFile(null);
  setNotice(notice, 'error', t({ not_pdf: 'apply.errPdf', no_text: 'apply.errNoText', not_cv: 'apply.errNotCv' }[verdict]));
}

// Bottom dropzone: make sure the file is a CV and attach it, leaving the form alone.
async function attachOnly(file) {
  if (!file || applyState.parsing || applyState.submitting) return;
  const notice = $('apply-notice');
  if (!checkFile(file, notice)) return;
  clearNotice($('fill-notice'));
  const { verdict, data } = await readCv(file, notice, t('apply.checking'));
  if (isRefused(verdict)) return rejectFile(verdict, notice);
  setNotice(notice, 'warn', longCvText(data));
  toast(t('apply.attached'));
}

// Top dropzone and "Refill form": attach the file and let the AI fill in the form.
async function autofill(file) {
  if (!file || applyState.parsing || applyState.submitting) return;
  const notice = $('fill-notice');
  if (!checkFile(file, notice)) return;
  clearNotice($('apply-notice'));
  const { verdict, data } = await readCv(file, notice, t('apply.reading'));
  if (isRefused(verdict)) return rejectFile(verdict, notice);
  if (verdict === 'unavailable') return setNotice(notice, 'error', t('apply.autofillDown'));
  const filled = fillForm(data);
  if (filled) saveDraft(applyState.job.id);
  const result = filled ? plural('apply.filled', filled) : t('apply.nothingRead');
  setNotice(notice, 'warn', [result, longCvText(data)].filter(Boolean).join(' '));
}

// Says that the CV is too long for the AI to read in full, or '' when all of it was read.
function longCvText(data) {
  return data && data.cv_truncated ? t('apply.longCv') : '';
}

// Fill in the form from the fictional CV that comes with the site.
async function useSampleCv() {
  if (applyState.parsing || applyState.submitting) return;
  try {
    const res = await fetch(SAMPLE_CV);
    if (!res.ok) throw new Error('sample CV not found');
    await autofill(new File([await res.blob()], 'sample-cv.pdf', { type: 'application/pdf' }));
  } catch {
    setNotice($('fill-notice'), 'error', t('common.offline'));
  }
}

// Put the values the AI found into the form; returns how many fields were filled.
function fillForm(data) {
  let filled = 0;
  for (const name of APPLY_FIELDS) {
    const value = data[name];
    if (value == null || value === '') continue;
    $(name).value = Array.isArray(value) ? value.join(', ') : value;
    filled += 1;
  }
  return filled;
}

// Detach the CV and clear the messages about it.
function removeFile() {
  if (applyState.parsing || applyState.submitting) return;
  setFile(null);
  clearNotice($('fill-notice'));
  clearNotice($('apply-notice'));
}

// Make a dropzone accept a click, Enter/Space or a dragged file, and pass the file to onFile.
function wireDropzone(zone, input, onFile) {
  const pick = () => { if (!applyState.parsing) input.click(); };
  zone.addEventListener('click', pick);
  zone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); }
  });
  input.addEventListener('change', () => {
    onFile(input.files[0]);
    input.value = '';
  });
  for (const type of ['dragenter', 'dragover']) zone.addEventListener(type, (e) => { e.preventDefault(); zone.classList.add('over'); });
  for (const type of ['dragleave', 'drop']) zone.addEventListener(type, (e) => { e.preventDefault(); zone.classList.remove('over'); });
  zone.addEventListener('drop', (e) => onFile(e.dataTransfer.files[0]));
}
