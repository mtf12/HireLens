// The position dashboard: key numbers, the hiring funnel and the stage cards that filter the table.

const FUNNEL_STAGES = ['new', 'screened', 'shortlisted', 'interview', 'offer', 'hired'];
let countedJobId = null;

// The stage counts and the average AI score of the selected position, without outdated results (null when nobody is scored).
function dashboardNumbers(candidates) {
  const counts = countStages(candidates);
  const scores = candidates.filter((c) => !isOutdated(c)).map(aiScore).filter((score) => score !== null);
  const average = scores.length ? Math.round(scores.reduce((sum, n) => sum + n, 0) / scores.length) : null;
  return { counts, average, scored: scores.length, total: counts.all };
}

// Draw the average score card and the funnel (dashes while loading).
function renderDashboard() {
  const { counts, average, scored, total } = dashboardNumbers(hr.candidates);
  const firstTime = !hr.loading && countedJobId !== (hr.job && hr.job.id);
  renderScoreCard(hr.loading ? null : average, scored, firstTime);
  if (firstTime) countedJobId = hr.job.id;
  $('funnel').replaceChildren(...FUNNEL_STAGES.concat('rejected').map((stage) => funnelRow(stage, counts[stage], total)));
}

// Fill the score ring, its number, its colour band and the "based on" line.
function renderScoreCard(average, scored, animate) {
  const ring = $('score-ring');
  ring.style.setProperty('--p', average === null ? 0 : average);
  $('score-card').className = 'card score-card ' + scoreBand(average);
  if (average === null) $('kpi-average').textContent = '–';
  else if (animate) countTo($('kpi-average'), average);
  else $('kpi-average').textContent = String(average);
  $('kpi-average-note').textContent = hr.loading ? '' : scored ? plural('kpi.basedOn', scored) : t('kpi.noScores');
}

// The colour band of a score: good from 70, fair from 50, low below that.
function scoreBand(score) {
  if (score === null) return 'band-none';
  return score >= 70 ? 'band-good' : score >= 50 ? 'band-fair' : 'band-low';
}

// One funnel bar: the stage, its count and a bar as wide as its share of all applicants.
function funnelRow(stage, count, total) {
  const fill = el('span', { class: 'funnel-fill' });
  fill.style.width = (total ? Math.max(2, (count / total) * 100) : 0) + '%';
  return el('button', {
    type: 'button',
    class: 'funnel-row st-' + stage,
    'aria-label': stageLabel(stage) + ': ' + count,
    onclick: () => setStageFilter(stage),
  },
  el('span', { class: 'funnel-label', text: stageLabel(stage) }),
  el('span', { class: 'funnel-bar' }, fill),
  el('span', { class: 'funnel-count', text: hr.loading ? '–' : String(count) }));
}

// Draw the stage cards: All and one per stage; the active one is the current filter.
function renderStageCards() {
  const counts = countStages(hr.candidates);
  const keys = ['all', ...STAGE_KEYS];
  $('stage-cards').replaceChildren(...keys.map((key) => {
    const active = hr.view.stage === key;
    return el('button', {
      type: 'button',
      class: 'stat st-' + key + (active ? ' active' : ''),
      'aria-pressed': String(active),
      onclick: () => setStageFilter(key),
    },
    el('span', { class: 'stat-label', text: key === 'all' ? t('stage.all') : stageLabel(key) }),
    el('span', { class: 'stat-value', text: hr.loading ? '–' : String(counts[key]) }));
  }));
}
