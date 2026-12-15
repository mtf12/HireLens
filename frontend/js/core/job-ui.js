// Pieces of a position shown on several pages: its icon, category, detail chips and salary.

// The coloured icon square for a position; size is '' (cards), 'lg' (page headers) or 'sm' (HR sidebar).
function jobIcon(job, size = '') {
  return el('div', { class: 'job-icon cat-' + jobCategory(job.title) + (size ? ' ' + size : ''), 'aria-hidden': 'true' });
}

// The category name of a position in the page language, e.g. "Engineering".
function categoryLabel(job) {
  return t('category.' + jobCategory(job.title));
}

// The salary as "15,000 – 20,000", "From 15,000" or "Up to 20,000", or '' when hidden.
function salaryText(job) {
  const range = salaryRange(job);
  if (!range) return '';
  const min = range.min !== null ? formatNumber(range.min, locale()) : '';
  const max = range.max !== null ? formatNumber(range.max, locale()) : '';
  if (min && max) return min === max ? min : min + ' – ' + max;
  return min ? t('job.salaryFrom', { n: min }) : t('job.salaryUpTo', { n: max });
}

// The facts about a position as short labelled texts: department, place, contract, salary and deadline.
function jobFacts(job) {
  const facts = [];
  if (job.department) facts.push({ key: 'department', text: job.department });
  if (WORK_LOCATIONS.includes(job.work_location)) facts.push({ key: 'location', text: t('location.' + job.work_location) });
  if (CONTRACT_TYPES.includes(job.contract_type)) facts.push({ key: 'contract', text: t('contract.' + job.contract_type) });
  const salary = salaryText(job);
  if (salary) facts.push({ key: 'salary', text: salary });
  const deadline = formatDate(job.deadline, locale());
  if (deadline) facts.push({ key: 'deadline', text: t('job.applyBy', { date: deadline }) });
  return facts;
}

// The facts as small grey chips, for cards and page headers.
function jobChips(job) {
  return jobFacts(job).map((fact) => el('span', { class: 'chip chip-' + fact.key, text: fact.text }));
}

// "Posted Dec 1, 2026", or '' when the date is missing.
function postedText(job) {
  const posted = formatDate(job.created_at, locale());
  return posted ? t('job.posted', { date: posted }) : '';
}
