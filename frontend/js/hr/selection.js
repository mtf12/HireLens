// Selecting applicants with checkboxes: one row, the whole page, and the bulk actions bar.

// Select or unselect one applicant.
function toggleSelected(id, checked) {
  if (checked) hr.selected.add(String(id));
  else hr.selected.delete(String(id));
  renderSelection();
}

// Select or unselect every applicant on the current page.
function selectPage(checked) {
  for (const c of currentPage().items) {
    if (checked) hr.selected.add(String(c.id));
    else hr.selected.delete(String(c.id));
  }
  renderSelection();
}

// Unselect everyone.
function clearSelection() {
  hr.selected.clear();
  renderSelection();
}

// Drop selected ids that are no longer in the loaded list.
function pruneSelection() {
  for (const id of [...hr.selected]) if (!findCandidate(id)) hr.selected.delete(id);
}

// The selected applicants, in table order.
function selectedCandidates() {
  return hr.candidates.filter((c) => hr.selected.has(String(c.id)));
}

// Update the row checkboxes, the "select page" box and the bulk bar.
function renderSelection() {
  for (const box of document.querySelectorAll('.row-check')) box.checked = hr.selected.has(box.dataset.id);
  const pageIds = hr.loading || !hr.job ? [] : currentPage().items.map((c) => String(c.id));
  const picked = pageIds.filter((id) => hr.selected.has(id)).length;
  const all = $('select-page');
  all.checked = pageIds.length > 0 && picked === pageIds.length;
  all.indeterminate = picked > 0 && picked < pageIds.length;
  all.disabled = !pageIds.length;
  const count = hr.selected.size;
  show($('bulk-bar'), count > 0 && Boolean(hr.job));
  $('bulk-count').textContent = plural('bulk.selected', count);
  $('compare-btn').disabled = count < 2 || count > 3;
}

// React to a checkbox click inside the table.
function onCheckboxChange(event) {
  const box = event.target;
  if (box.id === 'select-page') return selectPage(box.checked);
  if (box.classList.contains('row-check')) toggleSelected(box.dataset.id, box.checked);
}
