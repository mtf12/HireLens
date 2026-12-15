// Saving the apply form as a draft in this browser (never the CV file), so a reload doesn't lose the answers.

const DRAFT_PREFIX = 'cv_apply_draft_';

// The storage key of the draft for one position.
function draftKey(jobId) {
  return DRAFT_PREFIX + jobId;
}

// Save the current answers for the position.
function saveDraft(jobId) {
  const values = {};
  for (const name of APPLY_FIELDS.concat(EXTRA_FIELDS)) values[name] = $(name).value;
  values.consent = $('consent').checked;
  try { localStorage.setItem(draftKey(jobId), JSON.stringify(values)); } catch { return; }
}

// The saved answers for the position, or null when there are none.
function readDraft(jobId) {
  try { return JSON.parse(localStorage.getItem(draftKey(jobId))); } catch { return null; }
}

// Forget the saved answers for the position.
function clearDraft(jobId) {
  try { localStorage.removeItem(draftKey(jobId)); } catch { return; }
}

// Put the saved answers back in the form; returns how many fields were filled.
function restoreDraft(jobId) {
  const draft = readDraft(jobId);
  if (!draft) return 0;
  let filled = 0;
  for (const name of APPLY_FIELDS.concat(EXTRA_FIELDS)) {
    if (!draft[name]) continue;
    $(name).value = draft[name];
    filled += 1;
  }
  $('consent').checked = Boolean(draft.consent);
  return filled;
}

// Empty the form and forget the draft ("Start over" in the restored toast).
function discardDraft(jobId) {
  clearDraft(jobId);
  $('apply-form').reset();
}
