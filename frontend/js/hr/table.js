// The applicants table: rows, sortable headers, the AI/HR stage line and the pager.

const TABLE_COLUMNS = 8;

// Draw the current page of applicants (skeletons while loading, a message when empty).
function renderTable(errorText = '') {
  const body = $('cand-body');
  renderSortHeaders();
  if (hr.loading) {
    body.replaceChildren(...times(4, skeletonRow));
    return renderPager(null);
  }
  const page = currentPage();
  renderPager(page);
  if (errorText) return body.replaceChildren(tableMessage(errorText));
  if (!hr.candidates.length) return body.replaceChildren(tableMessage(t('cand.none')));
  if (!page.items.length) return body.replaceChildren(tableMessage(t('cand.noMatch')));
  body.replaceChildren(...page.items.map(candidateRow));
}

// A grey placeholder row shown while applicants load.
function skeletonRow() {
  return el('tr', { 'aria-hidden': 'true' }, ...times(TABLE_COLUMNS, () => el('td', {}, el('span', { class: 'skeleton-line' }))));
}

// A row with one centred message (empty, error).
function tableMessage(text) {
  return el('tr', {}, el('td', { colspan: String(TABLE_COLUMNS), class: 'table-message', text }));
}

// Show the sort arrow on the sorted column and set aria-sort for screen readers.
function renderSortHeaders() {
  for (const button of document.querySelectorAll('[data-sort]')) {
    const active = button.dataset.sort === hr.view.sort;
    button.closest('th').setAttribute('aria-sort', active ? (hr.view.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    button.querySelector('.sort-arrow').textContent = active ? (hr.view.dir === 'asc' ? '↑' : '↓') : '';
  }
}

// Sort by the clicked column, flipping the direction when it is already sorted by it.
function onSortClick(event) {
  const button = event.target.closest('[data-sort]');
  if (!button) return;
  const next = nextSort({ field: hr.view.sort, dir: hr.view.dir }, button.dataset.sort);
  hr.view.sort = next.field;
  hr.view.dir = next.dir;
  hr.view.page = 1;
  afterViewChange();
}

// The pager under the table: "Page 1 of 3" with Previous and Next (always shown, disabled when there is nowhere to go).
function renderPager(page) {
  show($('pager'), Boolean(page && page.total));
  if (!page) return;
  hr.view.page = page.page;
  $('pager-text').textContent = t('pager.page', { page: page.page, pages: page.pages });
  $('prev-page').disabled = page.page <= 1;
  $('next-page').disabled = page.page >= page.pages;
}

// Go to the previous (-1) or next (+1) page.
function changePage(step) {
  hr.view.page += step;
  afterViewChange();
  $('table-card').scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
}

// "1 year experience" / "4 years experience", or ''.
function experienceText(value) {
  const years = toNumberOrNull(value);
  return years === null ? '' : plural('cand.years', years);
}

// The AI verdict in words, e.g. "Rejected", or "Not screened".
function verdictLabel(candidate) {
  const result = aiResult(candidate);
  if (!result) return t('ai.none');
  const status = String(result.status).toLowerCase();
  const verdict = ['accepted', 'rejected'].includes(status) ? t('ai.' + status) : String(result.status);
  return isOutdated(candidate) ? t('ai.outdated', { verdict }) : verdict;
}

// What HR should know before trusting the AI result: the position changed since, or only part of the CV was read.
function aiNotes(candidate) {
  const result = aiResult(candidate) || {};
  return [result.outdated && t('ai.outdatedNote'), result.cv_truncated && t('ai.truncatedNote')].filter(Boolean);
}

// The AI and HR line under the stage, e.g. "AI: Rejected 45 · HR: Interview".
function aiHrLine(candidate) {
  const score = aiScore(candidate);
  const ai = t('ai.prefix') + ' ' + verdictLabel(candidate) + (score !== null ? ' ' + score : '');
  const chosen = normalizeStage(candidate.stage);
  return chosen ? ai + ' · ' + t('hr.prefix') + ' ' + stageLabel(chosen) : ai;
}

// The "Applied to N jobs" badge, or nothing when the applicant applied once.
function duplicateBadge(candidate) {
  const count = duplicateCount(candidate);
  return count ? el('span', { class: 'badge dup-badge', text: t('cand.appliedTo', { n: count }) }) : null;
}

// A dropdown that moves an applicant to another stage (through the reason dialog).
function stageSelect(candidate, extraClass = '') {
  const current = effectiveStage(candidate);
  const select = el('select', {
    class: 'stage-select st-' + current + ' ' + extraClass,
    'aria-label': t('cand.changeStage', { name: candidate.full_name || '' }),
  }, STAGE_KEYS.map((key) => el('option', { value: key, selected: key === current, text: stageLabel(key) })));
  select.addEventListener('change', () => {
    const stage = select.value;
    select.value = current;
    changeStage(candidate, stage);
  });
  return select;
}

// A score bar with its number, coloured by stage.
function scoreBar(candidate) {
  const score = aiScore(candidate);
  if (score === null) return el('span', { class: 'sub', text: '—' });
  const fill = el('span', { class: 'score-fill' });
  fill.style.width = score + '%';
  return el('div', { class: 'score st-' + effectiveStage(candidate), title: t('cand.scoreTitle', { n: score }) },
    el('span', { class: 'score-bar' }, fill), el('span', { class: 'score-num', text: String(score) }));
}

// One applicant row: select box, person, profile, applied date, stage, score, AI reason and CV.
function candidateRow(c) {
  const stage = effectiveStage(c);
  const result = aiResult(c);
  const education = [c.degree, c.university, c.graduation_year].filter(Boolean).join(' · ');
  return el('tr', { class: 'cand-row' + (String(c.id) === String(hr.focusedId) ? ' focused' : ''), 'data-id': c.id },
    el('td', { class: 'col-check' }, el('input', {
      type: 'checkbox', class: 'row-check', 'data-id': c.id, checked: hr.selected.has(String(c.id)),
      'aria-label': t('cand.select', { name: c.full_name || '' }),
    })),
    el('td', {}, el('div', { class: 'person' },
      el('span', { class: 'avatar st-' + stage, 'aria-hidden': 'true', text: initials(c.full_name) }),
      el('div', { class: 'person-text' },
        el('button', { type: 'button', class: 'name-btn', text: c.full_name || '—', 'data-open': c.id }),
        c.email && el('div', { class: 'sub email', dir: 'ltr', text: c.email, title: c.email }),
        duplicateBadge(c)))),
    el('td', { class: 'profile' },
      el('div', { class: 'strong', dir: 'auto', text: c.current_title || '—' }),
      experienceText(c.years_experience) && el('div', { class: 'sub', text: experienceText(c.years_experience) }),
      education && el('div', { class: 'sub clamp-2', dir: 'auto', text: education, title: education })),
    el('td', { class: 'sub nowrap', text: formatDate(c.created_at, locale()) || '—' }),
    el('td', { class: 'result' }, stageSelect(c), el('div', { class: 'stage-note', text: aiHrLine(c) }),
      result && result.cv_truncated && el('div', { class: 'stage-note', text: t('ai.truncated') })),
    el('td', {}, scoreBar(c)),
    el('td', { class: 'reason' }, el('span', { class: 'clamp-2', dir: 'auto', text: result && result.reason ? result.reason : t('cand.notScreened') })),
    el('td', { class: 'cell-action' }, c.cv_path
      ? el('button', { type: 'button', class: 'ghost small', text: t('cand.viewCv'), onclick: (e) => openCv(c.cv_path, e.currentTarget) })
      : el('span', { class: 'sub', text: t('cand.noCv') })),
  );
}

// Open the drawer when a row is clicked, unless the click was on a control inside it.
function onRowClick(event) {
  const row = event.target.closest('tr[data-id]');
  if (!row) return;
  if (event.target.closest('select, input, a, button:not(.name-btn)')) return;
  hr.focusedId = row.dataset.id;
  openDrawer(row.dataset.id);
}
