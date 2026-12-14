// Position page (job.html?job=<id>): the full description of one position,
// with links to the application form.

function showView(id) {
  for (const view of ['loading-view', 'missing-view', 'job-view']) show($(view), view === id);
}

// There is no endpoint for a single position, so use the list the careers page
// saved, or fetch the open ones and pick the one whose id is in the link.
async function loadJob() {
  const jobId = new URLSearchParams(location.search).get('job');
  if (!jobId) return showMissing();

  const cached = readJobsCache().find((j) => String(j.id) === jobId);
  if (cached) return openJob(cached);

  showView('loading-view');
  const res = await api('/jobs');
  if (!res.ok) return showMissing('We couldn’t load this position', 'Check your connection and try again.', true);

  const jobs = rows(res.data);
  saveJobsCache(jobs);
  const job = jobs.find((j) => String(j.id) === jobId);
  if (!job) return showMissing();
  openJob(job);
}

// Explain that the position could not be shown, with an optional "Try again" button.
function showMissing(
  title = 'This position isn’t available',
  text = 'It may have been filled or closed. Have a look at the other open positions.',
  canRetry = false,
) {
  $('missing-title').textContent = title;
  $('missing-text').textContent = text;
  show($('retry-btn'), canRetry);
  document.title = 'Position not found | CV Analysis';
  showView('missing-view');
}

// Fill the page with the position and point both Apply buttons at its form.
function openJob(job) {
  const category = jobCategory(job.title);
  const applyUrl = 'apply.html?job=' + encodeURIComponent(job.id);

  $('job-hero-icon').replaceChildren(jobIcon(job, 'lg'));
  $('job-category').textContent = category.label;
  $('job-title').textContent = job.title;
  const posted = formatDate(job.created_at);
  $('job-posted').textContent = posted ? 'Posted ' + posted : '';
  $('apply-top').href = applyUrl;
  $('apply-bottom').href = applyUrl;
  $('apply-top').setAttribute('aria-label', 'Apply for ' + job.title);
  $('apply-bottom').setAttribute('aria-label', 'Apply for ' + job.title);
  $('job-reqs').replaceChildren(...requirementItems(job.requirements));
  document.title = job.title + ' | Careers';

  showView('job-view');
  reveal(document.querySelectorAll('#job-view .card, #job-view .job-cta'));
}

// Requirements are free text written by HR. Each line becomes a list item,
// with any leading "-", "*" or "•" dropped because the list draws its own marks.
function requirementItems(text) {
  const lines = String(text || '').split('\n').map((l) => l.replace(/^\s*[-*•]\s*/, '').trim()).filter(Boolean);
  return lines.map((line) => el('li', { text: line }));
}

// Turn a date from the database into "Dec 1, 2026" (empty if it is not a date).
function formatDate(value) {
  const date = new Date(value || '');
  if (isNaN(date)) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- Start ----------

$('retry-btn').addEventListener('click', loadJob);
$('year').textContent = new Date().getFullYear();

loadJob();
