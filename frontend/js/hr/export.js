// Exporting the filtered applicants of the selected position to a CSV file.

// The CSV columns: a translated label and how to read the value from an applicant.
function csvColumns() {
  return [
    { label: t('csv.name'), value: (c) => c.full_name },
    { label: t('csv.email'), value: (c) => c.email },
    { label: t('csv.phone'), value: (c) => c.phone },
    { label: t('csv.title'), value: (c) => c.current_title },
    { label: t('csv.experience'), value: (c) => c.years_experience },
    { label: t('csv.university'), value: (c) => c.university },
    { label: t('csv.degree'), value: (c) => c.degree },
    { label: t('csv.graduation'), value: (c) => c.graduation_year },
    { label: t('csv.skills'), value: (c) => c.skills },
    { label: t('csv.applied'), value: (c) => String(c.created_at || '').slice(0, 10) },
    { label: t('csv.stage'), value: (c) => stageLabel(effectiveStage(c)) },
    { label: t('csv.aiVerdict'), value: (c) => verdictLabel(c) },
    { label: t('csv.aiScore'), value: (c) => aiScore(c) },
    { label: t('csv.aiReason'), value: (c) => (aiResult(c) || {}).reason },
    { label: t('csv.aiNotes'), value: (c) => aiNotes(c).join(' ') },
    { label: t('csv.stageReason'), value: (c) => c.stage_reason },
    { label: t('csv.interviewAt'), value: (c) => (inInterviewStage(c) ? c.interview_at : '') },
    { label: t('csv.previousInterviewAt'), value: (c) => (inInterviewStage(c) ? '' : c.interview_at) },
    { label: t('csv.interviewAverage'), value: (c) => interviewAverage(c.interview_scores) },
    { label: t('csv.applications'), value: (c) => c.application_count },
    { label: t('csv.visa'), value: (c) => extraText(c, 'visa_status') },
    { label: t('csv.notice'), value: (c) => extraText(c, 'notice_period') },
    { label: t('csv.salary'), value: (c) => c.expected_salary },
    { label: t('csv.linkedin'), value: (c) => c.linkedin_url },
  ];
}

// Download the applicants that pass the current filters (all pages) as a CSV file.
function exportCsv() {
  const list = visibleCandidates();
  if (!list.length) return toast(t('csv.empty'), 'info');
  const name = 'applicants-' + fileSlug(hr.job.title) + '-' + todayText() + '.csv';
  downloadText(name, toCsv(list, csvColumns()), 'text/csv;charset=utf-8');
  toast(plural('csv.done', list.length));
}

// A safe file name part from a title: "Senior Engineer" -> "senior-engineer".
function fileSlug(text) {
  return String(text || 'position').trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'position';
}

// Save text as a file through a temporary download link.
function downloadText(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = el('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
