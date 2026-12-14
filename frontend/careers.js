// Careers page (index.html): list the open positions.
// A card opens the position's page (job.html?job=<id>); its "Apply" button goes
// straight to apply.html?job=<id>. Both are real links, so they can be shared,
// bookmarked or opened in a new tab.

let jobs = [];
let renderedKey = ''; // what the list currently shows, to skip identical re-renders

// Show the open positions: the saved list at once, then the fresh one from the server.
async function loadJobs() {
  const list = $('jobs-list');
  list.setAttribute('aria-busy', 'true');
  clearNotice($('jobs-notice'));

  // Show the saved positions at once; skeletons only appear when there is no cache.
  jobs = readJobsCache();
  if (jobs.length) {
    $('jobs-search').disabled = false;
    renderJobs();
  } else {
    list.replaceChildren(...times(3, () => el('div', { class: 'job-card skeleton', 'aria-hidden': 'true' })));
    $('jobs-count').textContent = '';
  }

  const res = await api('/jobs');
  list.setAttribute('aria-busy', 'false');

  if (!res.ok) {
    if (jobs.length) return; // keep showing the saved positions
    jobs = [];
    list.replaceChildren(emptyCard(
      'We couldn’t load the open positions',
      'Check your connection and try again.',
      el('button', { type: 'button', class: 'ghost', text: 'Try again', onclick: loadJobs }),
    ));
    return;
  }
  jobs = rows(res.data);
  saveJobsCache(jobs);
  $('jobs-search').disabled = !jobs.length;
  renderJobs();
}

// Draw the position cards that match the search box.
function renderJobs() {
  const list = $('jobs-list');
  const search = $('jobs-search').value.trim();
  const query = search.toLowerCase();
  const shown = jobs.filter((job) =>
    !query || (job.title + ' ' + (job.requirements || '')).toLowerCase().includes(query));

  $('jobs-count').textContent = jobsCountText(shown.length, jobs.length, query);

  if (!jobs.length) {
    list.replaceChildren(emptyCard(
      'No open positions right now',
      'New roles are posted here as soon as they open. Please check back soon.',
    ));
    return;
  }
  if (!shown.length) {
    list.replaceChildren(emptyCard('No positions match “' + search + '”', 'Try a different keyword.'));
    return;
  }
  // The cached list is drawn first and the fresh one a moment later; when nothing
  // changed, keep the cards that are already on screen (and mid-animation).
  const key = JSON.stringify(shown.map((j) => [j.id, j.title, j.requirements, j.created_at]));
  if (key === renderedKey && list.querySelector('.job-card:not(.skeleton)')) return;
  renderedKey = key;

  list.replaceChildren(...shown.map(jobCard));
  reveal(list.children);
}

// The line under the title, e.g. "3 positions open" or "1 of 3 positions".
function jobsCountText(shown, total, query) {
  if (!total) return '';
  if (query) return shown + ' of ' + total + ' positions';
  return total + (total === 1 ? ' position' : ' positions') + ' open';
}

// A centred card for "nothing here" and error messages.
function emptyCard(title, text, action) {
  renderedKey = '';
  return el('div', { class: 'card empty' },
    el('p', { class: 'empty-title', text: title }),
    el('p', { text }),
    action,
  );
}

// One position card: icon, title, short requirements, details and an Apply button.
function jobCard(job) {
  const posted = formatDate(job.created_at);
  const page = 'job.html?job=' + encodeURIComponent(job.id);
  return el('article', { class: 'job-card' },
    jobIcon(job),
    el('div', { class: 'job-main' },
      // The title link covers the whole card (see .job-link::after), so the card is one big target.
      el('h3', { class: 'job-title' }, el('a', { class: 'job-link', href: page, text: job.title })),
      job.requirements && el('p', { class: 'job-reqs', text: job.requirements }),
      el('div', { class: 'job-meta' },
        el('span', { text: jobCategory(job.title).label }),
        posted && el('span', { text: 'Posted ' + posted }),
        el('span', { class: 'job-more', 'aria-hidden': 'true', text: 'View details ›' }),
      ),
    ),
    el('a', {
      class: 'btn job-apply',
      href: 'apply.html?job=' + encodeURIComponent(job.id),
      'aria-label': 'Apply for ' + job.title,
    }, 'Apply', el('span', { class: 'arrow', 'aria-hidden': 'true', text: '→' })),
  );
}

// Turn a date from the database into "Dec 1, 2026" (empty if it is not a date).
function formatDate(value) {
  const date = new Date(value || '');
  if (isNaN(date)) return '';
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- Start ----------

$('jobs-search').addEventListener('input', renderJobs);
$('year').textContent = new Date().getFullYear();

loadJobs();
