// The applicants filters: stage, search (debounced), score and experience ranges, and skills.

const RANGE_INPUTS = { 'f-score-min': 'scoreMin', 'f-score-max': 'scoreMax', 'f-exp-min': 'expMin', 'f-exp-max': 'expMax' };

// Show only one stage ('all' or a stage).
function setStageFilter(stage) {
  hr.view.stage = stage;
  hr.view.page = 1;
  afterViewChange();
}

// Apply the search box (called 300 ms after typing stops).
const applySearch = debounce(() => {
  hr.view.query = $('cand-search').value;
  hr.view.page = 1;
  afterViewChange();
}, 300);

// Apply the score, experience and skills filters (called 300 ms after typing stops).
const applyAdvancedFilters = debounce(() => {
  for (const [id, field] of Object.entries(RANGE_INPUTS)) hr.view[field] = toNumberOrNull($(id).value);
  hr.view.skills = $('f-skills').value;
  hr.view.page = 1;
  afterViewChange();
}, 300);

// Put the view's filter values into the inputs (after a position opens or the hash changes).
function fillFilterInputs() {
  $('cand-search').value = hr.view.query || '';
  for (const [id, field] of Object.entries(RANGE_INPUTS)) $(id).value = hr.view[field] ?? '';
  $('f-skills').value = hr.view.skills || '';
  if (hasAdvancedFilters(currentFilters())) show($('advanced-filters'), true);
  updateFiltersButton();
}

// Open or close the advanced filters panel.
function toggleAdvancedFilters() {
  const open = $('advanced-filters').hidden;
  show($('advanced-filters'), open);
  $('filters-btn').setAttribute('aria-expanded', String(open));
  if (open) $('f-score-min').focus();
}

// Clear the score, experience and skills filters.
function resetAdvancedFilters() {
  for (const field of Object.values(RANGE_INPUTS)) hr.view[field] = null;
  hr.view.skills = '';
  hr.view.page = 1;
  fillFilterInputs();
  afterViewChange();
}

// Mark the Filters button when advanced filters are in use.
function updateFiltersButton() {
  $('filters-btn').classList.toggle('has-filters', hasAdvancedFilters(currentFilters()));
}

// Redraw after the view changed, and save it in the address bar.
function afterViewChange() {
  renderStageCards();
  renderTable();
  renderSelection();
  updateFiltersButton();
  saveViewToHash();
}
