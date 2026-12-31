// Bulk actions: move or reject the selected applicants, one request at a time with a progress toast.

// Move every selected applicant to a stage, asking the reason once. HR may close or switch the position meanwhile: everyone is still saved, but only the same position is redrawn.
async function bulkMove(stage) {
  if (stage === 'interview') return;
  const list = selectedCandidates();
  if (!list.length) return;
  const jobId = hr.job.id;
  const sameJobOpen = () => Boolean(hr.job) && hr.job.id === jobId;
  const reason = await askReason(stage, plural('bulk.selected', list.length));
  if (reason === null) return;
  const progress = toast(t('bulk.progress', { done: 0, total: list.length }), 'info', { duration: 0 });
  const failed = [];
  try {
    for (const [index, candidate] of list.entries()) {
      const ok = await saveCandidateFields(candidate, { stage, stage_reason: reason }, { redraw: false });
      if (!hr.key) return;
      if (!ok) failed.push(candidate.full_name || String(candidate.id));
      else if (sameJobOpen()) hr.selected.delete(String(candidate.id));
      progress.update(t('bulk.progress', { done: index + 1, total: list.length }));
    }
  } finally {
    progress.close();
  }
  if (sameJobOpen()) renderCandidatesUi();
  reportBulkResult(list.length, failed, stage);
}

// Say how the bulk move went, naming the applicants that failed.
function reportBulkResult(total, failed, stage) {
  if (!failed.length) return toast(t('bulk.done', { n: total, stage: stageLabel(stage) }));
  toast(t('bulk.failed', { n: failed.length, total, names: failed.slice(0, 5).join('، ') }), 'error', { duration: 10000 });
}

// Move the stage picked in the bulk bar, then put the hint back.
function bulkMoveFromBar() {
  const stage = $('bulk-stage').value;
  if (!stage) return;
  resetBulkStage();
  bulkMove(stage);
}

// Fill the bulk bar's stage list; "Move to…" is only a hint, never a choice.
function fillBulkStages() {
  $('bulk-stage').replaceChildren(
    el('option', { value: '', text: t('bulk.moveTo'), disabled: true, hidden: true }),
    ...STAGE_KEYS.filter((key) => key !== 'interview').map((key) => el('option', { value: key, text: stageLabel(key) })),
  );
  resetBulkStage();
}

// Show the "Move to…" hint again and lock the Move button until a stage is picked.
function resetBulkStage() {
  $('bulk-stage').value = '';
  syncBulkMoveButton();
}

// Unlock the Move button only when a stage is picked.
function syncBulkMoveButton() {
  $('bulk-move-btn').disabled = !$('bulk-stage').value;
}
