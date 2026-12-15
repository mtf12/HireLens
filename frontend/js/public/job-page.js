// Position page (job.html?job=<id>): the full description of one position, with Apply and Share.

// Show one of the page states (loading, missing, the position).
function showJobView(id) {
  for (const view of ['loading-view', 'missing-view', 'job-view']) show($(view), view === id);
}

// Load the position named in the link and show it, or explain why it can't be shown.
async function loadJobPage() {
  const jobId = new URLSearchParams(location.search).get('job');
  if (!jobId) return showJobMissing('missing');
  showJobView('loading-view');
  const result = await loadPublicJob(jobId);
  if (!result.ok) return showJobMissing('error');
  if (!result.job) return showJobMissing('missing');
  if (!isOpenForApplicants(result.job)) return showJobMissing('closed');
  openJobPage(result.job);
}

// Explain that the position can't be shown: 'missing', 'closed' or 'error' (with Try again).
function showJobMissing(reason) {
  $('missing-title').textContent = t('missing.' + reason + 'Title');
  $('missing-text').textContent = t('missing.' + reason + 'Text');
  show($('retry-btn'), reason === 'error');
  setTitle(t('missing.pageTitle'));
  showJobView('missing-view');
}

// Fill the page with the position and point both Apply buttons at its form.
function openJobPage(job) {
  const applyUrl = 'apply.html?job=' + encodeURIComponent(job.id);
  $('job-hero-icon').replaceChildren(jobIcon(job, 'lg'));
  $('job-category').textContent = categoryLabel(job);
  $('job-title').textContent = job.title;
  $('job-chips').replaceChildren(...jobChips(job));
  $('job-posted').textContent = postedText(job);
  for (const id of ['apply-top', 'apply-bottom', 'apply-aside']) {
    $(id).href = applyUrl;
    $(id).setAttribute('aria-label', t('job.applyFor', { title: job.title }));
  }
  $('share-btn').onclick = () => sharePage(job.title, location.href);
  $('share-aside').onclick = () => sharePage(job.title, location.href);
  $('job-facts').replaceChildren(...jobFactRows(job).flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { text: value })]));
  $('job-reqs').replaceChildren(...requirementItems(job.requirements));
  setTitle(job.title);
  updateShareTags(job);
  showJobView('job-view');
  reveal(document.querySelectorAll('#job-view .card, #job-view .job-cta'));
}

// The label/value pairs of the "At a glance" card; facts the position doesn't have are left out.
function jobFactRows(job) {
  const salary = salaryText(job);
  return [
    [t('job.category'), categoryLabel(job)],
    [t('careers.filter.department'), job.department],
    [t('careers.filter.location'), WORK_LOCATIONS.includes(job.work_location) ? t('location.' + job.work_location) : ''],
    [t('careers.filter.contract'), CONTRACT_TYPES.includes(job.contract_type) ? t('contract.' + job.contract_type) : ''],
    [t('job.salary'), salary],
    [t('job.deadline'), formatDate(job.deadline, locale())],
    [t('job.postedOn'), formatDate(job.created_at, locale())],
  ].filter(([, value]) => value);
}

// Keep the Open Graph tags in step with the position (link previews read the static defaults in job.html).
function updateShareTags(job) {
  const tags = { 'og:title': job.title, 'og:url': location.href };
  for (const [property, content] of Object.entries(tags)) {
    const meta = document.querySelector('meta[property="' + property + '"]');
    if (meta) meta.content = content;
  }
}

// Each line of the requirements as a list item, without leading "-", "*" or "•".
function requirementItems(text) {
  return String(text || '').split('\n')
    .map((line) => line.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean)
    .map((line) => el('li', { text: line }));
}

// Start the position page.
function startJobPage() {
  $('retry-btn').addEventListener('click', loadJobPage);
  loadJobPage();
}

initPage(startJobPage);
