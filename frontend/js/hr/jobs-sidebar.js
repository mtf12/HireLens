// The positions sidebar: loading positions, the list with search and sort, archived ones and picking a position.

const JOB_SORT_KEY = 'cv_hr_job_sort';

// Show the saved positions at once, then the fresh list, and reopen the position from the address bar.
async function loadHrJobs() {
  hr.jobs = readJobsCache();
  if (hr.jobs.length) renderSidebar();
  else $('job-list').replaceChildren(...times(3, () => el('div', { class: 'job-item skeleton', 'aria-hidden': 'true' })));
  const res = await hrApi('/hr-jobs');
  if (expiredIf403(res)) return;
  if (!res.ok && !hr.jobs.length) {
    $('job-list').replaceChildren(el('div', { class: 'nav-message' },
      el('p', { text: t('jobs.loadError') }),
      el('button', { type: 'button', class: 'ghost small', text: t('common.tryAgain'), onclick: loadHrJobs })));
    return;
  }
  if (res.ok) {
    hr.jobs = rows(res.data);
    saveJobsCache(hr.jobs);
  }
  renderSidebar();
  openJobFromView();
}

// Open the position named in the view (from the hash), if it exists and none is open yet.
function openJobFromView() {
  if (hr.job || !hr.view.job) return;
  const job = hr.jobs.find((j) => String(j.id) === String(hr.view.job));
  if (job) selectJob(job, true);
}

// The positions the sidebar shows: archived ones only when asked, filtered by the sidebar search, in the chosen order.
function sidebarJobs() {
  const query = $('job-search').value.trim().toLowerCase();
  const shown = hr.jobs.filter((job) =>
    (jobStatus(job) === 'archived') === hr.showArchived
    && (!query || String(job.title).toLowerCase().includes(query)));
  return sortJobs(shown, hr.jobSort);
}

// The sidebar order saved last time on this browser (newest first when none).
function readJobSort() {
  try { return localStorage.getItem(JOB_SORT_KEY) || 'newest'; } catch { return 'newest'; }
}

// Remember the sidebar order on this browser (skipped when storage is blocked).
function saveJobSort(order) {
  try { localStorage.setItem(JOB_SORT_KEY, order); } catch { return; }
}

// Use the order picked in the sidebar, remember it for next time, and redraw.
function changeJobSort() {
  hr.jobSort = $('job-sort').value;
  saveJobSort(hr.jobSort);
  renderSidebar();
}

// Draw the positions list, its count and the archived switch.
function renderSidebar() {
  const archived = hr.jobs.filter((job) => jobStatus(job) === 'archived').length;
  const active = hr.jobs.length - archived;
  const jobs = sidebarJobs();
  $('job-count').textContent = plural('jobs.count', active);
  show($('archived-btn'), archived > 0 || hr.showArchived);
  $('archived-btn').textContent = hr.showArchived ? t('jobs.backToActive') : t('jobs.showArchived', { n: archived });
  if (!jobs.length) {
    const text = hr.showArchived ? t('jobs.noArchived') : active ? t('jobs.noMatch') : t('jobs.none');
    $('job-list').replaceChildren(el('div', { class: 'nav-message' }, el('p', { text })));
    return;
  }
  $('job-list').replaceChildren(...jobs.map(jobButton));
}

// One position in the sidebar, with a dot for its status; clicking it opens its applicants.
function jobButton(job) {
  const active = hr.job && hr.job.id === job.id;
  const status = jobStatus(job);
  return el('button', {
    type: 'button',
    class: 'job-item' + (active ? ' active' : ''),
    'aria-current': active ? 'true' : null,
    title: job.title,
    onclick: () => selectJob(job),
  },
  jobIcon(job, 'sm'),
  el('span', { class: 'job-item-title', text: job.title }),
  status !== 'open' && el('span', { class: 'status-dot status-' + status, title: t('status.' + status) }));
}

// Switch the sidebar between active and archived positions.
function toggleArchived() {
  hr.showArchived = !hr.showArchived;
  renderSidebar();
}

// Open a position; keepView keeps the filters read from the address bar.
async function selectJob(job, keepView = false) {
  hr.job = job;
  if (!keepView) hr.view = { ...DEFAULT_VIEW };
  hr.view.job = job.id;
  hr.selected.clear();
  hr.focusedId = null;
  closeDrawer();
  renderSidebar();
  show($('empty-state'), false);
  show($('job-panel'), true);
  replayEnter($('job-panel'));
  if (!keepView) window.scrollTo({ top: 0, behavior: 'instant' });
  renderJobHeader();
  fillFilterInputs();
  saveViewToHash();
  hideScreeningProgress();
  await loadCandidates();
}

// Show the "Select a position" card instead of a position.
function showEmptyState() {
  hr.job = null;
  hr.candidates = [];
  show($('empty-state'), true);
  show($('job-panel'), false);
  renderSelection();
}

// Put a changed position into the list and the saved cache, and redraw what shows it.
function replaceJob(updated) {
  hr.jobs = hr.jobs.map((job) => (job.id === updated.id ? updated : job));
  saveJobsCache(hr.jobs);
  if (hr.job && hr.job.id === updated.id) {
    hr.job = updated;
    renderJobHeader();
  }
  renderSidebar();
}
