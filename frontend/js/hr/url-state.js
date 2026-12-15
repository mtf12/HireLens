// Keeping the HR view (position, stage, sort, page, filters) in the address bar hash.

// Write the current view into the hash without adding a history entry.
function saveViewToHash() {
  const hash = writeHashState({ ...hr.view, job: hr.job ? hr.job.id : '' });
  history.replaceState(null, '', location.pathname + location.search + hash);
}

// Read the view from the hash (used on sign-in and when the hash is edited by hand).
function loadViewFromHash() {
  hr.view = readHashState(location.hash);
}

// Follow a hash typed or pasted by hand: open its position and apply its filters.
function onHashChange() {
  if (!hr.jobs.length) return;
  loadViewFromHash();
  const job = hr.jobs.find((j) => String(j.id) === String(hr.view.job));
  if (job && (!hr.job || hr.job.id !== job.id)) return selectJob(job, true);
  fillFilterInputs();
  afterViewChange();
}
