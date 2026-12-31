// The interview dialog: date and time, type, interviewer and meeting link.

const interviewState = { resolve: null, savedTime: '' };

// Ask the interview details; resolves with the fields to save, or null when cancelled.
function askInterview(candidate) {
  $('interview-who').textContent = candidate.full_name || '';
  const previous = inInterviewStage(candidate) ? candidate : {};
  interviewState.savedTime = toLocalInputValue(previous.interview_at);
  $('iv-at').value = interviewState.savedTime;
  $('iv-type').value = previous.interview_type === 'technical' ? 'technical' : 'hr';
  $('iv-interviewer').value = previous.interviewer || '';
  $('iv-link').value = previous.meeting_link || '';
  clearNotice($('interview-notice'));
  $('interview-dialog').showModal();
  $('iv-at').focus();
  return new Promise((resolve) => { interviewState.resolve = resolve; });
}

// The interview fields from the dialog, with the date as an ISO string. An unchanged time is left out, so the saved one stays exactly as it is.
function readInterview() {
  const details = {
    interview_type: $('iv-type').value,
    interviewer: $('iv-interviewer').value.trim() || null,
    meeting_link: $('iv-link').value.trim() || null,
  };
  const time = $('iv-at').value;
  return time === interviewState.savedTime ? details : { interview_at: new Date(time).toISOString(), ...details };
}

// Check and return the interview details when Save is pressed.
function submitInterview(event) {
  event.preventDefault();
  if (!$('interview-form').reportValidity()) return;
  const details = readInterview();
  if (details.interview_at && Date.parse(details.interview_at) <= Date.now()) {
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

// Schedule an interview from the drawer, which moves the applicant to that stage, or change the details of the current one.
async function editInterview(candidate) {
  const move = inInterviewStage(candidate) ? {} : { stage: 'interview' };
  const interview = await askInterview(candidate);
  if (!interview) return;
  const ok = await saveCandidateFields(candidate, { ...move, ...interview });
  if (ok) toast(t('interview.saved'));
  else if (hr.key) toast(t('interview.saveError'), 'error');
}

// The saved interview details as lines of text for the drawer, or [] when there are none.
function interviewLines(candidate) {
  if (!candidate.interview_at) return [];
  const lines = [formatDateTime(candidate.interview_at, locale())];
  if (candidate.interview_type) lines.push(t('interview.type.' + (candidate.interview_type === 'technical' ? 'technical' : 'hr')));
  if (candidate.interviewer) lines.push(t('interview.with', { name: candidate.interviewer }));
  return lines;
}
