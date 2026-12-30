// The interview dialog: date and time, type, interviewer and meeting link.

const interviewState = { resolve: null };

// Ask the interview details; resolves with the fields to save, or null when cancelled.
function askInterview(candidate) {
  $('interview-who').textContent = candidate.full_name || '';
  const previous = candidate.stage === 'interview' ? candidate : {};
  $('iv-at').value = toLocalInputValue(previous.interview_at);
  $('iv-type').value = previous.interview_type === 'technical' ? 'technical' : 'hr';
  $('iv-interviewer').value = previous.interviewer || '';
  $('iv-link').value = previous.meeting_link || '';
  clearNotice($('interview-notice'));
  $('interview-dialog').showModal();
  $('iv-at').focus();
  return new Promise((resolve) => { interviewState.resolve = resolve; });
}

// The interview fields from the dialog, with the date as an ISO string.
function readInterview() {
  return {
    interview_at: new Date($('iv-at').value).toISOString(),
    interview_type: $('iv-type').value,
    interviewer: $('iv-interviewer').value.trim() || null,
    meeting_link: $('iv-link').value.trim() || null,
  };
}

// Check and return the interview details when Save is pressed.
function submitInterview(event) {
  event.preventDefault();
  if (!$('interview-form').reportValidity()) return;
  const details = readInterview();
  if (Date.parse(details.interview_at) <= Date.now()) {
    return setNotice($('interview-notice'), 'error', t('interview.future'));
  }
  finishInterview(details);
}

// Close the dialog and hand back the details, or null when cancelled.
function finishInterview(value) {
  const resolve = interviewState.resolve;
  interviewState.resolve = null;
  if ($('interview-dialog').open) $('interview-dialog').close();
  if (resolve) resolve(value);
}

// Schedule or change the interview of an applicant from the drawer (keeps them in the interview stage).
async function editInterview(candidate) {
  const interview = await askInterview(candidate);
  if (!interview) return;
  const ok = await saveCandidateFields(candidate, { stage: 'interview', ...interview });
  if (ok) toast(t('interview.saved'));
  else if (hr.key) toast(t('interview.saveError'), 'error');
}

// The interview details as lines of text for the drawer, or [] when none is planned.
function interviewLines(candidate) {
  if (!candidate.interview_at) return [];
  const lines = [formatDateTime(candidate.interview_at, locale())];
  if (candidate.interview_type) lines.push(t('interview.type.' + (candidate.interview_type === 'technical' ? 'technical' : 'hr')));
  if (candidate.interviewer) lines.push(t('interview.with', { name: candidate.interviewer }));
  return lines;
}
