// HR console entry: connects the page's buttons and keys to the modules, then restores the session.

// Connect the sign-in form and the header buttons.
function wireSession() {
  $('login-form').addEventListener('submit', login);
  $('logout-btn').addEventListener('click', () => logout());
  $('toggle-key').addEventListener('click', toggleKeyVisibility);
}

// Connect the sidebar and the position header.
function wirePositions() {
  setupSidebarLayout();
  $('new-job-btn').addEventListener('click', () => openJobForm('create'));
  $('job-search').addEventListener('input', renderSidebar);
  hr.jobSort = readJobSort();
  $('job-sort').value = hr.jobSort;
  $('job-sort').addEventListener('change', changeJobSort);
  $('archived-btn').addEventListener('click', toggleArchived);
  $('job-form').addEventListener('submit', submitJobForm);
  wireDialog($('job-dialog'), () => jobForm.busy);
  $('menu-btn').addEventListener('click', toggleJobMenu);
  document.addEventListener('click', onMenuOutside);
  document.addEventListener('keydown', onMenuOutside);
  $('reqs-toggle').addEventListener('click', toggleRequirements);
  $('refresh-btn').addEventListener('click', () => hr.job && loadCandidates());
  $('screen-btn').addEventListener('click', screenAll);
  $('export-btn').addEventListener('click', exportCsv);
}

// Connect the filters, the table, the pager and the bulk bar.
function wireTable() {
  $('cand-search').addEventListener('input', applySearch);
  $('filters-btn').addEventListener('click', toggleAdvancedFilters);
  $('advanced-filters').addEventListener('input', applyAdvancedFilters);
  $('filters-reset').addEventListener('click', resetAdvancedFilters);
  $('cand-table').addEventListener('click', onSortClick);
  $('cand-table').addEventListener('click', onRowClick);
  $('cand-table').addEventListener('change', onCheckboxChange);
  $('prev-page').addEventListener('click', () => changePage(-1));
  $('next-page').addEventListener('click', () => changePage(1));
  fillBulkStages();
  $('bulk-move-btn').addEventListener('click', bulkMoveFromBar);
  $('bulk-stage').addEventListener('change', syncBulkMoveButton);
  $('bulk-reject-btn').addEventListener('click', () => bulkMove('rejected'));
  $('compare-btn').addEventListener('click', openCompare);
  $('bulk-clear-btn').addEventListener('click', clearSelection);
}

// Connect the drawer and the dialogs for reasons, interviews and comparing.
function wireDialogs() {
  wireDialog($('drawer'), () => false, onDrawerClosed);
  $('drawer-close').addEventListener('click', closeDrawer);
  $('drawer-prev').addEventListener('click', () => stepDrawer(-1));
  $('drawer-next').addEventListener('click', () => stepDrawer(1));
  wireDialog($('reason-dialog'), () => false, () => finishReason(null));
  $('reason-form').addEventListener('submit', (e) => { e.preventDefault(); finishReason($('reason-text').value.trim()); });
  wireDialog($('interview-dialog'), () => false, () => finishInterview(null));
  $('interview-form').addEventListener('submit', submitInterview);
  wireDialog($('compare-dialog'));
}

// Start the HR console.
function startHr() {
  wireSession();
  wirePositions();
  wireTable();
  wireDialogs();
  window.addEventListener('hashchange', onHashChange);
  restoreSession();
}

initPage(startHr);
