// Careers page (index.html): the open positions as cards, with search, filters and sort.

let careerJobs = [];
let renderedKey = '';

// Show the saved positions at once, then the fresh list from the server.
async function loadCareerJobs() {
  const list = $('jobs-list');
  list.setAttribute('aria-busy', 'true');
  careerJobs = cachedPublicJobs();
  if (careerJobs.length) renderCareerJobs();
  else list.replaceChildren(...times(3, () => el('div', { class: 'job-card skeleton', 'aria-hidden': 'true' })));

  const result = await loadPublicJobs();
  list.setAttribute('aria-busy', 'false');
  if (!result.ok) {
    if (careerJobs.length) return;
    list.replaceChildren(emptyCard(t('careers.loadErrorTitle'), t('careers.loadErrorText'),
      el('button', { type: 'button', class: 'ghost', text: t('common.tryAgain'), onclick: loadCareerJobs })));
    return;
  }
  careerJobs = result.jobs;
  renderCareerJobs();
}

// Draw the position cards that match the search, filters and sort order.
function renderCareerJobs() {
  const list = $('jobs-list');
  const filters = readCareerFilters();
  fillCareerFilters(careerJobs);
  $('jobs-search').disabled = !careerJobs.length;
  const shown = sortJobs(filterPublicJobs(careerJobs, filters), filters.sort);
  $('jobs-count').textContent = jobsCountText(shown.length, careerJobs.length);

  if (!careerJobs.length) {
    list.replaceChildren(emptyCard(t('careers.emptyTitle'), t('careers.emptyText')));
    return;
  }
  if (!shown.length) {
    list.replaceChildren(emptyCard(t('careers.noMatchTitle'), t('careers.noMatchText'),
      el('button', { type: 'button', class: 'ghost', text: t('careers.clearFilters'), onclick: clearCareerFilters })));
    return;
  }
  const key = JSON.stringify(shown.map((job) => [job.id, job.title, job.requirements, job.deadline, job.department]));
  if (key === renderedKey && list.querySelector('.job-card:not(.skeleton)')) return;
  renderedKey = key;
  list.replaceChildren(...shown.map(jobCard));
  reveal(list.children);
}

// Reset the filters and show every position again.
function clearCareerFilters() {
  resetCareerFilters();
  renderCareerJobs();
}

// The line under the title, e.g. "3 positions open" or "1 of 3 positions".
function jobsCountText(shown, total) {
  if (!total) return '';
  if (careerFiltersActive()) return t('careers.countFiltered', { shown, total });
  return plural('careers.count', total);
}

// A centred card for "nothing here" and error messages.
function emptyCard(title, text, action) {
  renderedKey = '';
  return el('div', { class: 'card empty' }, el('p', { class: 'empty-title', text: title }), el('p', { text }), action);
}

// One position card: icon, title, short requirements, facts and an Apply button.
function jobCard(job) {
  const page = 'job.html?job=' + encodeURIComponent(job.id);
  const posted = postedText(job);
  return el('article', { class: 'job-card cat-' + jobCategory(job.title) },
    jobIcon(job),
    el('div', { class: 'job-main' },
      el('h3', { class: 'job-title' }, el('a', { class: 'job-link', href: page, text: job.title })),
      job.requirements && el('p', { class: 'job-reqs', text: job.requirements }),
      el('div', { class: 'chips' }, el('span', { class: 'chip chip-category', text: categoryLabel(job) }), jobChips(job)),
      el('div', { class: 'job-meta' },
        posted && el('span', { text: posted }),
        el('span', { class: 'job-more', 'aria-hidden': 'true', text: t('careers.viewDetails') }),
      ),
    ),
    el('a', { class: 'btn job-apply', href: 'apply.html?job=' + encodeURIComponent(job.id), 'aria-label': t('job.applyFor', { title: job.title }) },
      t('careers.apply'), el('span', { class: 'arrow', 'aria-hidden': 'true', text: '→' })),
  );
}

// Start the careers page.
function startCareers() {
  $('jobs-search').addEventListener('input', debounce(renderCareerJobs, 150));
  for (const id of ['filter-department', 'filter-location', 'filter-contract', 'jobs-sort']) {
    $(id).addEventListener('change', renderCareerJobs);
  }
  loadCareerJobs();
}

initPage(startCareers);
