// The header of the selected position: title, status badge, facts and the foldable requirements.

// A coloured badge for a position status (Draft, Open, Closed, Archived).
function statusBadge(status) {
  return el('span', { class: 'badge status-badge status-' + status, text: t('status.' + status) });
}

// Fill the header with the selected position.
function renderJobHeader() {
  const job = hr.job;
  const closedByDate = jobStatus(job) === 'open' && isPastDeadline(job);
  $('panel-title').textContent = job.title;
  $('panel-status').replaceChildren(statusBadge(jobStatus(job)),
    closedByDate ? el('span', { class: 'badge status-closed', text: t('status.deadlinePassed') }) : '');
  $('panel-chips').replaceChildren(el('span', { class: 'chip', text: categoryLabel(job) }), ...jobChips(job));
  showRequirements(job.requirements || '');
}

// Show the requirements folded to three lines, with "Show full requirements" only when they are longer.
function showRequirements(text) {
  const reqs = $('panel-reqs');
  reqs.textContent = text;
  reqs.classList.add('clamp');
  $('reqs-toggle').textContent = t('panel.showReqs');
  requestAnimationFrame(() => show($('reqs-toggle'), reqs.scrollHeight > reqs.clientHeight + 2));
}

// Fold or unfold the requirements.
function toggleRequirements() {
  const folded = $('panel-reqs').classList.toggle('clamp');
  $('reqs-toggle').textContent = t(folded ? 'panel.showReqs' : 'panel.showLess');
}
