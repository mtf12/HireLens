// The applicant drawer: everything about one applicant, the CV preview, notes, interview and scorecard.

const DRAFT_FIELDS = { 'hr-notes': 'hr_notes', 'sc-notes': 'interview_notes' };
const drawerState = { snapshot: '' };

// Open the drawer for an applicant, always from the top.
function openDrawer(id) {
  const candidate = findCandidate(id);
  if (!candidate) return;
  hr.drawerId = String(candidate.id);
  hr.focusedId = hr.drawerId;
  highlightFocusedRow();
  renderDrawer(candidate);
  if (!$('drawer').open) $('drawer').showModal();
  $('drawer-body').scrollTop = 0;
  $('drawer-close').focus();
}

// Close the drawer.
function closeDrawer() {
  if ($('drawer').open) $('drawer').close();
}

// Close the drawer, asking first when something typed or picked is not saved.
async function askCloseDrawer() {
  if (await mayLeaveApplicant()) closeDrawer();
}

// Whether the applicant on screen may be left: yes when nothing is unsaved or HR agrees to lose it.
async function mayLeaveApplicant() {
  if (!hasUnsavedDrafts()) return true;
  return confirmDialog({
    title: t('drawer.unsavedTitle'),
    message: t('drawer.unsavedText'),
    confirmLabel: t('drawer.unsavedLeave'),
    danger: true,
  });
}

// Connect the drawer's buttons, Esc and a click outside it.
function wireDrawer() {
  const drawer = $('drawer');
  drawer.addEventListener('cancel', (e) => { e.preventDefault(); askCloseDrawer(); });
  // Chrome does not let a page stop every Esc through "cancel", so the key itself is handled too.
  drawer.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.isComposing) return;
    e.preventDefault();
    askCloseDrawer();
  });
  drawer.addEventListener('click', (e) => { if (e.target === drawer) askCloseDrawer(); });
  drawer.addEventListener('close', onDrawerClosed);
  $('drawer-close').addEventListener('click', askCloseDrawer);
  $('drawer-prev').addEventListener('click', () => stepDrawer(-1));
  $('drawer-next').addEventListener('click', () => stepDrawer(1));
}

// Forget the drawer's applicant once it has closed, and stop the CV preview.
function onDrawerClosed() {
  hr.drawerId = null;
  drawerState.snapshot = '';
  $('drawer-body').replaceChildren();
}

// Redraw the open drawer when its applicant changed, keeping text and scores that are not saved yet.
// While the list is loading it stays as it is.
function refreshDrawer() {
  if (!hr.drawerId || !$('drawer').open || hr.loading) return;
  const candidate = findCandidate(hr.drawerId);
  if (!candidate) return closeDrawer();
  if (JSON.stringify(candidate) === drawerState.snapshot) return;
  const before = JSON.parse(drawerState.snapshot || '{}');
  const drafts = readDrawerDrafts();
  renderDrawer(candidate);
  restoreDrawerDrafts(drafts, before, candidate);
}

// Whether the drawer holds notes or scores that differ from the saved applicant.
function hasUnsavedDrafts() {
  if (!hr.drawerId || !drawerState.snapshot) return false;
  const saved = JSON.parse(drawerState.snapshot);
  const drafts = readDrawerDrafts();
  return !sameScores(drafts.scores, saved.interview_scores)
    || Object.entries(DRAFT_FIELDS).some(([id, field]) => (drafts[id] || '').trim() !== (saved[field] || '').trim());
}

// The text in the drawer's note boxes, by box id, and the picked scores.
function readDrawerDrafts() {
  const drafts = { scores: readScorecard($('drawer-body')) };
  for (const id of Object.keys(DRAFT_FIELDS)) if ($(id)) drafts[id] = $(id).value;
  return drafts;
}

// Put back typed text and picked scores whose field was not the one just saved.
function restoreDrawerDrafts(drafts, before, candidate) {
  for (const [id, field] of Object.entries(DRAFT_FIELDS)) {
    const typed = drafts[id];
    const wasDirty = typed !== undefined && typed !== (before[field] || '');
    if (wasDirty && (candidate[field] || '') === (before[field] || '') && $(id)) $(id).value = typed;
  }
  const scoresDirty = !sameScores(drafts.scores, before.interview_scores);
  if (scoresDirty && sameScores(candidate.interview_scores, before.interview_scores)) pickScores($('drawer-body'), drafts.scores);
}

// Draw the drawer for an applicant.
function renderDrawer(c) {
  drawerState.snapshot = JSON.stringify(c);
  $('drawer-title').textContent = c.full_name || '—';
  $('drawer-sub').replaceChildren(
    c.email ? el('a', { href: 'mailto:' + c.email, text: c.email }) : '',
    c.phone ? el('a', { href: 'tel:' + c.phone, text: c.phone }) : '',
    duplicateBadge(c) || '');
  $('drawer-avatar').className = 'avatar lg st-' + effectiveStage(c);
  $('drawer-avatar').textContent = initials(c.full_name);
  $('drawer-body').replaceChildren(
    stageSection(c), aiSection(c), detailsSection(c), cvSection(c),
    interviewSection(c), scorecardSection(c), notesSection(c));
  updateDrawerNav();
}

// A titled section of the drawer.
function drawerSection(title, ...children) {
  return el('section', { class: 'drawer-section' }, el('h3', { text: title }), ...children);
}

// The stage dropdown, the AI/HR line and the last stage reason with its time.
function stageSection(c) {
  const changed = formatDateTime(c.stage_changed_at, locale());
  return drawerSection(t('drawer.stage'),
    el('div', { class: 'stage-line' }, stageSelect(c, 'lg'), el('span', { class: 'stage-note', text: aiHrLine(c) })),
    c.stage_reason ? el('p', { class: 'quote', text: c.stage_reason }) : '',
    changed ? el('p', { class: 'sub', text: t('drawer.changedAt', { date: changed }) }) : '');
}

// The AI verdict, score and reason, with the Re-screen button.
function aiSection(c) {
  const result = aiResult(c);
  const button = el('button', { type: 'button', class: 'ghost small', text: t('drawer.rescreen') });
  button.addEventListener('click', () => rescreenCandidate(c, button));
  return el('section', { class: 'drawer-section' },
    el('div', { class: 'section-head' }, el('h3', { text: t('drawer.ai') }), button),
    el('div', { class: 'ai-line' },
      el('span', { class: 'badge st-' + aiStage(c), text: verdictLabel(c) }),
      scoreBar(c)),
    ...aiNotes(c).map((text) => el('p', { class: 'notice warn', text })),
    el('p', { class: 'ai-reason', text: result && result.reason ? result.reason : t('cand.notScreened') }));
}

// Profile, education, skills and applied date as label/value pairs.
function detailsSection(c) {
  const pairs = [
    [t('drawer.title'), c.current_title],
    [t('drawer.experience'), experienceText(c.years_experience)],
    [t('drawer.education'), [c.degree, c.university, c.graduation_year].filter(Boolean).join(' · ')],
    [t('drawer.skills'), c.skills],
    [t('drawer.applied'), formatDateTime(c.created_at, locale())],
  ];
  return drawerSection(t('drawer.details'), el('dl', { class: 'facts' },
    ...pairs.flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { text: value || '—' })]),
    ...extraPairs(c).flatMap(([label, node]) => [el('dt', { text: label }), el('dd', {}, node)])));
}

// The CV preview in a frame, loaded through a signed link, with an "Open CV" fallback.
function cvSection(c) {
  if (!c.cv_path) return drawerSection(t('drawer.cv'), el('p', { class: 'sub', text: t('cand.noCv') }));
  const frameHost = el('div', { class: 'cv-frame' }, el('div', { class: 'boot' }, spinner(), t('drawer.cvLoading')));
  const open = el('button', { type: 'button', class: 'ghost small', text: t('drawer.openCv'), onclick: (e) => openCv(c.cv_path, e.currentTarget) });
  loadCvPreview(c, frameHost);
  return el('section', { class: 'drawer-section' },
    el('div', { class: 'section-head' }, el('h3', { text: t('drawer.cv') }), open), frameHost);
}

// Fetch a signed link and show the CV inside the frame (or a message when it can't be shown).
async function loadCvPreview(c, host) {
  const url = await cvLink(c.cv_path);
  if (!host.isConnected) return;
  if (!url) return host.replaceChildren(el('p', { class: 'sub', text: t('drawer.cvError') }));
  // Hide Chrome's page thumbnails, which take over half of this narrow frame, and fit the page to the width.
  host.replaceChildren(el('iframe', { src: `${url}#navpanes=0&view=FitH`, title: t('drawer.cvFrame', { name: c.full_name || '' }), loading: 'lazy', referrerpolicy: 'no-referrer' }));
}

// The planned interview with its link and a button to schedule or change it. After the interview stage it is shown only as history.
function interviewSection(c) {
  const active = inInterviewStage(c);
  const lines = interviewLines(c);
  const details = lines.join(' · ');
  const button = el('button', { type: 'button', class: 'ghost small', text: t(active && lines.length ? 'interview.edit' : 'interview.schedule'), onclick: () => editInterview(c) });
  return el('section', { class: 'drawer-section' },
    el('div', { class: 'section-head' }, el('h3', { text: t('interview.title') }), button),
    lines.length ? el('p', { text: active ? details : t('interview.previous', { details }) }) : el('p', { class: 'sub', text: t('interview.none') }),
    active && c.meeting_link && /^https?:\/\//i.test(c.meeting_link)
      ? el('a', { href: c.meeting_link, target: '_blank', rel: 'noopener noreferrer', text: t('interview.join') }) : '');
}

// The HR notes box with its Save button.
function notesSection(c) {
  const notes = el('textarea', { id: 'hr-notes', rows: '4', placeholder: t('drawer.notesPlaceholder') });
  notes.value = c.hr_notes || '';
  const save = el('button', { type: 'button', class: 'small', text: t('common.save') });
  save.addEventListener('click', () => saveNotes(c, notes, save));
  return el('section', { class: 'drawer-section' },
    el('label', { for: 'hr-notes', class: 'section-label', text: t('drawer.notes') }), notes,
    el('div', { class: 'section-foot' }, save));
}

// Save the HR notes.
async function saveNotes(c, textarea, button) {
  setButtonLoading(button, true, t('common.saving'));
  const ok = await saveCandidateFields(c, { hr_notes: textarea.value.trim() || null });
  if (button.isConnected) setButtonLoading(button, false, t('common.save'));
  toast(ok ? t('drawer.notesSaved') : notSavedText(hr.lastSave, 'drawer.notesError'), ok ? 'success' : 'error');
}

// Enable the drawer's previous/next buttons according to the applicant's place in the table.
function updateDrawerNav() {
  const ids = visibleCandidates().map((c) => String(c.id));
  const index = ids.indexOf(hr.drawerId);
  $('drawer-prev').disabled = index <= 0;
  $('drawer-next').disabled = index < 0 || index >= ids.length - 1;
}

// Show the previous (-1) or next (+1) applicant of the table in the drawer.
async function stepDrawer(step) {
  if (!(await mayLeaveApplicant())) return;
  moveFocus(step);
  if (hr.focusedId) openDrawer(hr.focusedId);
}
