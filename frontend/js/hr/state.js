// The HR console's shared state: access key, positions, applicants, the current view and the selection.

const hr = {
  key: '',
  jobs: [],
  job: null,
  candidates: [],
  loading: false,
  view: { ...DEFAULT_VIEW },
  selected: new Set(),
  focusedId: null,
  drawerId: null,
  showArchived: false,
  jobSort: 'newest',
  screeningJobs: new Set(),
  lastSave: null,
};

// The loaded candidate with this id, or null.
function findCandidate(id) {
  return hr.candidates.find((c) => String(c.id) === String(id)) || null;
}

// The filters of the current view, in the shape filterCandidates expects.
function currentFilters() {
  const v = hr.view;
  return { stage: v.stage, query: v.query, scoreMin: v.scoreMin, scoreMax: v.scoreMax, expMin: v.expMin, expMax: v.expMax, skills: v.skills };
}

// Every applicant that passes the filters, in the chosen sort order (all pages).
function visibleCandidates() {
  return sortCandidates(filterCandidates(hr.candidates, currentFilters()), hr.view.sort, hr.view.dir);
}

// The applicants on the current page, plus the page numbers for the footer.
function currentPage() {
  return paginate(visibleCandidates(), hr.view.page, PAGE_SIZE);
}

// The translated name of a stage, e.g. "Shortlisted".
function stageLabel(stage) {
  return t('stage.' + stage);
}
