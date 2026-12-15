// The careers page filters: department, work place, contract type and sort order.

const CAREER_FILTERS = [
  { id: 'filter-department', field: 'department', label: (value) => value },
  { id: 'filter-location', field: 'work_location', label: (value) => t('location.' + value) },
  { id: 'filter-contract', field: 'contract_type', label: (value) => t('contract.' + value) },
];

// Fill each filter with the values the positions have, and hide a filter no position uses.
function fillCareerFilters(jobs) {
  for (const filter of CAREER_FILTERS) {
    const select = $(filter.id);
    const current = select.value;
    const values = fieldOptions(jobs, filter.field);
    select.replaceChildren(
      el('option', { value: '', text: t('careers.filter.all') }),
      ...values.map((value) => el('option', { value, text: filter.label(value), selected: value === current })),
    );
    show(select.closest('.filter'), values.length > 0);
  }
  show($('filters-row'), jobs.length > 0);
}

// The search text, filters and sort order picked on the careers page.
function readCareerFilters() {
  return {
    query: $('jobs-search').value,
    department: $('filter-department').value,
    workLocation: $('filter-location').value,
    contractType: $('filter-contract').value,
    sort: $('jobs-sort').value,
  };
}

// True when any filter or the search box is in use.
function careerFiltersActive() {
  const f = readCareerFilters();
  return Boolean(f.query.trim() || f.department || f.workLocation || f.contractType);
}

// Clear the search box and every filter.
function resetCareerFilters() {
  $('jobs-search').value = '';
  for (const filter of CAREER_FILTERS) $(filter.id).value = '';
}
