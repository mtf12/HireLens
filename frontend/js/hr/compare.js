// Comparing 2–3 selected applicants side by side.

// Open the compare dialog for the selected applicants.
function openCompare() {
  const list = selectedCandidates();
  if (list.length < 2 || list.length > 3) return toast(t('compare.pick'), 'info');
  const rows = [
    [t('compare.score'), (c) => scoreBar(c)],
    [t('compare.ai'), (c) => verdictLabel(c)],
    [t('compare.stage'), (c) => stageLabel(effectiveStage(c))],
    [t('compare.experience'), (c) => experienceText(c.years_experience) || '—'],
    [t('compare.title'), (c) => c.current_title || '—'],
    [t('compare.education'), (c) => [c.degree, c.university].filter(Boolean).join(' · ') || '—'],
    [t('compare.skills'), (c) => c.skills || '—'],
    [t('compare.interview'), (c) => interviewAverage(c.interview_scores) ?? '—'],
    ...extraCompareRows(list),
  ];
  $('compare-table').replaceChildren(
    el('thead', {}, el('tr', {}, el('th', { scope: 'col' }), ...list.map((c) => el('th', { scope: 'col' },
      el('span', { class: 'avatar st-' + effectiveStage(c), 'aria-hidden': 'true', text: initials(c.full_name) }),
      el('span', { class: 'strong', text: c.full_name || '—' }))))),
    el('tbody', {}, ...rows.map(([label, value]) => el('tr', {},
      el('th', { scope: 'row', text: label }), ...list.map((c) => el('td', {}, value(c)))))),
  );
  $('compare-dialog').showModal();
}

// Compare rows for the extra answers, skipping any that none of the applicants gave.
function extraCompareRows(list) {
  return EXTRA_KEYS
    .filter((key) => list.some((c) => extraText(c, key)))
    .map((key) => [t(EXTRA_LABELS[key]), (c) => extraNode(c, key) || '—']);
}
