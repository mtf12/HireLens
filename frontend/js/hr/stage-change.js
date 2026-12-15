// Moving applicants between stages: the reason dialog, then saving through /candidate-stage.

const reasonState = { resolve: null };

// Ask why the stage changes; resolves with the reason text ('' allowed) or null when cancelled.
function askReason(stage, names) {
  $('reason-title').textContent = t('reason.title', { stage: stageLabel(stage) });
  $('reason-who').textContent = names;
  $('reason-text').value = '';
  $('reason-dialog').showModal();
  $('reason-text').focus();
  return new Promise((resolve) => { reasonState.resolve = resolve; });
}

// Finish the reason dialog with the typed reason, or null for Cancel/Esc.
function finishReason(value) {
  const resolve = reasonState.resolve;
  reasonState.resolve = null;
  if ($('reason-dialog').open) $('reason-dialog').close();
  if (resolve) resolve(value);
}

// Move one applicant to a stage: ask the reason, ask interview details for "interview", then save.
async function changeStage(candidate, stage) {
  if (normalizeStage(candidate.stage) === stage) return;
  const reason = await askReason(stage, candidate.full_name || '');
  if (reason === null) return;
  let interview = {};
  if (stage === 'interview') {
    interview = await askInterview(candidate);
    if (!interview) return;
  }
  const ok = await saveCandidateFields(candidate, { stage, stage_reason: reason, ...interview });
  if (ok) toast(t('stage.moved', { name: candidate.full_name || '', stage: stageLabel(stage) }));
  else if (hr.key) toast(t('stage.saveError'), 'error');
}
