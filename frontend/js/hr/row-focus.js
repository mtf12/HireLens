// The highlighted applicant row, moved by the drawer's previous and next buttons.

// Move the highlighted row up (-1) or down (+1), changing page when needed.
function moveFocus(step) {
  const list = visibleCandidates();
  if (!list.length) return;
  const index = list.findIndex((c) => String(c.id) === String(hr.focusedId));
  const next = index < 0 ? 0 : Math.max(0, Math.min(list.length - 1, index + step));
  hr.focusedId = String(list[next].id);
  const page = Math.floor(next / PAGE_SIZE) + 1;
  if (page !== hr.view.page) {
    hr.view.page = page;
    afterViewChange();
  }
  highlightFocusedRow();
}

// Mark the highlighted row and scroll it into view.
function highlightFocusedRow() {
  for (const row of document.querySelectorAll('.cand-row')) {
    const focused = row.dataset.id === String(hr.focusedId);
    row.classList.toggle('focused', focused);
    if (focused) row.scrollIntoView({ block: 'nearest' });
  }
}
