// The interview scorecard in the drawer: 1–5 for communication, technical and culture fit, plus notes.

// The scorecard section for an applicant, with the average and a Save button.
function scorecardSection(candidate) {
  const scores = candidate.interview_scores || {};
  const rows = SCORECARD_KEYS.map((key) => scoreRow(key, scores[key]));
  const notes = el('textarea', { id: 'sc-notes', rows: '3', placeholder: t('scorecard.notesPlaceholder') });
  notes.value = candidate.interview_notes || '';
  const average = interviewAverage(scores);
  const save = el('button', { type: 'button', class: 'small', text: t('common.save') });
  const section = el('section', { class: 'drawer-section' },
    el('div', { class: 'section-head' },
      el('h3', { text: t('scorecard.title') }),
      el('span', { class: 'badge sc-average', text: average !== null ? t('scorecard.average', { n: average }) : t('scorecard.noScores') })),
    ...rows,
    el('label', { for: 'sc-notes', class: 'mt', text: t('scorecard.notes') }), notes,
    el('div', { class: 'section-foot' }, save));
  save.addEventListener('click', () => saveScorecard(candidate, section, save));
  return section;
}

// One 1–5 row as a group of radio buttons.
function scoreRow(key, value) {
  const name = 'sc-' + key;
  return el('fieldset', { class: 'score-row' },
    el('legend', { text: t('scorecard.' + key) }),
    el('div', { class: 'rating' }, ...[1, 2, 3, 4, 5].map((n) => el('label', { class: 'rating-option' },
      el('input', { type: 'radio', name, value: String(n), checked: Number(value) === n }),
      el('span', { text: String(n) })))));
}

// The chosen scores from the section, e.g. { communication: 4, technical: 5 }.
function readScorecard(section) {
  const scores = {};
  for (const key of SCORECARD_KEYS) {
    const picked = section.querySelector('input[name="sc-' + key + '"]:checked');
    if (picked) scores[key] = Number(picked.value);
  }
  return scores;
}

// Whether two scorecards hold the same scores; a missing one counts as empty.
function sameScores(a, b) {
  return SCORECARD_KEYS.every((key) => Number((a || {})[key] || 0) === Number((b || {})[key] || 0));
}

// Pick the given scores in the section.
function pickScores(section, scores) {
  for (const key of SCORECARD_KEYS) {
    const option = section.querySelector('input[name="sc-' + key + '"][value="' + scores[key] + '"]');
    if (option) option.checked = true;
  }
}

// Save the scorecard and notes.
async function saveScorecard(candidate, section, button) {
  setButtonLoading(button, true, t('common.saving'));
  const ok = await saveCandidateFields(candidate, {
    interview_scores: readScorecard(section),
    interview_notes: section.querySelector('#sc-notes').value.trim() || null,
  });
  if (button.isConnected) setButtonLoading(button, false, t('common.save'));
  toast(ok ? t('scorecard.saved') : t('scorecard.saveError'), ok ? 'success' : 'error');
}
