// The position form: create, edit and duplicate a position, with all its details.

const JOB_FORM_FIELDS = ['title', 'requirements', 'department', 'work_location', 'contract_type', 'salary_min', 'salary_max', 'show_salary', 'deadline', 'status'];
const jobForm = { mode: 'create', job: null, busy: false };

// The form input for a field, e.g. jobInput('title') is #jf-title.
function jobInput(field) {
  return $('jf-' + field);
}

// Open the form: 'create' (empty), 'edit' (the position) or 'duplicate' (a prefilled copy).
function openJobForm(mode, job = null) {
  jobForm.mode = mode;
  jobForm.job = job;
  $('job-form').reset();
  clearNotice($('job-notice'));
  if (job) fillJobForm(job, mode === 'duplicate');
  else jobInput('status').value = 'open';
  $('job-dialog-title').textContent = t('jobForm.title.' + mode);
  $('job-dialog-hint').textContent = t('jobForm.hint.' + mode);
  $('job-btn').textContent = t(mode === 'edit' ? 'jobForm.save' : 'jobForm.publish');
  $('job-dialog').showModal();
  jobInput('title').focus();
}

// Put a position's values into the form; a duplicate gets "(copy)" and starts as a draft.
function fillJobForm(job, isCopy) {
  for (const field of JOB_FORM_FIELDS) {
    const input = jobInput(field);
    const value = job[field];
    if (input.type === 'checkbox') input.checked = Boolean(value);
    else input.value = value == null ? '' : String(field === 'deadline' ? String(value).slice(0, 10) : value);
  }
  jobInput('status').value = jobStatus(job) === 'archived' ? 'closed' : jobStatus(job);
  if (isCopy) {
    jobInput('title').value = job.title + ' ' + t('jobForm.copySuffix');
    jobInput('status').value = 'draft';
  }
}

// The form values, cleaned: empty texts become null, salaries become numbers.
function readJobForm() {
  const text = (field) => jobInput(field).value.trim() || null;
  const number = (field) => (jobInput(field).value === '' ? null : Number(jobInput(field).value));
  return {
    title: text('title'),
    requirements: text('requirements'),
    department: text('department'),
    work_location: text('work_location'),
    contract_type: text('contract_type'),
    salary_min: number('salary_min'),
    salary_max: number('salary_max'),
    show_salary: jobInput('show_salary').checked,
    deadline: text('deadline'),
    status: text('status') || 'open',
  };
}

// Only the fields that have a value (empty texts and empty numbers are left out; false still counts).
function withValues(fields) {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null && value !== undefined && value !== ''));
}

// Check the form; returns an error message, or '' when it is fine.
function jobFormError(fields) {
  if (!fields.title || !fields.requirements) return t('jobForm.errRequired');
  if (fields.salary_min !== null && fields.salary_max !== null && fields.salary_min > fields.salary_max) return t('jobForm.errSalary');
  return '';
}

// Only the fields whose value differs from the position, so edits send just what changed.
function changedFields(job, fields) {
  const changed = {};
  for (const [field, value] of Object.entries(fields)) {
    const before = field === 'show_salary' ? Boolean(job[field]) : job[field] ?? null;
    const old = field === 'deadline' && before ? String(before).slice(0, 10) : field === 'status' ? jobStatus(job) : before;
    if (String(old) !== String(value)) changed[field] = value;
  }
  return changed;
}

// Save the form: create a new position or update the one being edited.
async function submitJobForm(event) {
  event.preventDefault();
  const fields = readJobForm();
  const error = jobFormError(fields);
  if (error) return setNotice($('job-notice'), 'error', error);
  jobForm.busy = true;
  setButtonLoading($('job-btn'), true, t('jobForm.saving'));
  const ok = jobForm.mode === 'edit' ? await saveJobEdits(jobForm.job, fields) : await createJob(fields);
  jobForm.busy = false;
  setButtonLoading($('job-btn'), false, t(jobForm.mode === 'edit' ? 'jobForm.save' : 'jobForm.publish'));
  if (ok) $('job-dialog').close();
}

// Create a position through /jobs, then save the extra details through /job-update if /jobs ignored them.
async function createJob(fields) {
  const res = await hrPost('/jobs', withValues(fields));
  if (expiredIf403(res)) return false;
  if (!res.ok || !res.data || !res.data.id) {
    setNotice($('job-notice'), 'error', notSavedText(res, 'jobForm.errCreate'));
    return false;
  }
  let job = { ...fields, ...res.data };
  const missing = withValues(changedFields(res.data, fields));
  delete missing.title;
  delete missing.requirements;
  if (Object.keys(missing).length) {
    const update = await updateJob(res.data, missing);
    if (update.ok) job = update.job;
    else toast(t('jobForm.detailsNotSaved'), 'error');
  }
  hr.jobs.unshift(job);
  saveJobsCache(hr.jobs);
  hr.showArchived = false;
  $('job-search').value = '';
  await selectJob(job);
  toast(t('jobForm.created'));
  return true;
}

// Save the changed fields of the position being edited.
async function saveJobEdits(job, fields) {
  const changed = withValues(changedFields(job, fields));
  if (!Object.keys(changed).length) return true;
  const update = await updateJob(job, changed);
  if (!update.ok) {
    setNotice($('job-notice'), 'error', notSavedText(update, 'jobForm.errUpdate'));
    return false;
  }
  replaceJob(update.job);
  toast(t('jobForm.updated'));
  // The AI results depend on these two, so show at once which ones are outdated.
  if (('title' in changed || 'requirements' in changed) && hr.job && hr.job.id === job.id) loadCandidates();
  return true;
}

// Send changed fields to /job-update; returns { ok, status, data, job } with the saved position.
async function updateJob(job, fields) {
  const res = await hrPost('/job-update', { job_id: job.id, fields });
  if (expiredIf403(res)) return { ok: false, status: 403, job };
  const ok = res.ok && !(res.data && res.data.ok === false);
  const saved = ok && res.data && res.data.job ? res.data.job : {};
  return { ok, status: res.status, data: res.data, job: ok ? { ...job, ...fields, ...saved } : job };
}
