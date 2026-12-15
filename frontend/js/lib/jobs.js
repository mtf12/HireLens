// Rules about positions: status, deadline, category, salary and the careers page filters.

const JOB_STATUSES = ['draft', 'open', 'closed', 'archived'];
const JOB_STATUS_ORDER = ['open', 'draft', 'closed', 'archived'];
const WORK_LOCATIONS = ['remote', 'onsite', 'hybrid'];
const CONTRACT_TYPES = ['full_time', 'part_time', 'temporary'];

const JOB_CATEGORIES = [
  { key: 'engineering', match: /engineer|developer|software|front.?end|back.?end|full.?stack|devops|machine learning|\bml\b|\bai\b|data|\bqa\b|test/i },
  { key: 'design', match: /design|\bux\b|\bui\b|creative/i },
  { key: 'support', match: /customer|support|service|help.?desk|call cent/i },
  { key: 'marketing', match: /market|sales|growth|content|seo|social|brand/i },
  { key: 'finance', match: /financ|account|audit|payroll/i },
  { key: 'people', match: /\bhr\b|human resources|recruit|talent|people/i },
];

// The status of a position; one saved without a status counts as open.
function jobStatus(job) {
  const value = String((job && job.status) || '').toLowerCase();
  return JOB_STATUSES.includes(value) ? value : 'open';
}

// Today's date as "YYYY-MM-DD" in local time, used to compare with deadlines.
function todayText(now) {
  const date = now ? new Date(now) : new Date();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return date.getFullYear() + '-' + month + '-' + day;
}

// True when the position has a deadline that is already over (the deadline day itself still counts).
function isPastDeadline(job, now) {
  const deadline = String((job && job.deadline) || '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(deadline) && deadline < todayText(now);
}

// True when applicants may see and apply to the position: it is open and its deadline has not passed.
function isOpenForApplicants(job, now) {
  return jobStatus(job) === 'open' && !isPastDeadline(job, now);
}

// The category of a position, guessed from its title ("general" when nothing matches).
function jobCategory(title) {
  const found = JOB_CATEGORIES.find((category) => category.match.test(title || ''));
  return found ? found.key : 'general';
}

// The salary range to show, or null when it is hidden or empty.
function salaryRange(job) {
  if (!job || !job.show_salary) return null;
  const min = Number(job.salary_min);
  const max = Number(job.salary_max);
  const hasMin = job.salary_min !== null && job.salary_min !== undefined && job.salary_min !== '' && Number.isFinite(min);
  const hasMax = job.salary_max !== null && job.salary_max !== undefined && job.salary_max !== '' && Number.isFinite(max);
  if (!hasMin && !hasMax) return null;
  return { min: hasMin ? min : null, max: hasMax ? max : null };
}

// The different values one field has across the positions, e.g. every department (empty when none has it).
function fieldOptions(jobs, field) {
  const values = new Set();
  for (const job of jobs || []) {
    const value = String((job && job[field]) || '').trim();
    if (value) values.add(value);
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}

// Keep the positions that match the careers page search and filters.
function filterPublicJobs(jobs, filters) {
  const f = filters || {};
  const query = String(f.query || '').trim().toLowerCase();
  return (jobs || []).filter((job) =>
    (!query || (job.title + ' ' + (job.requirements || '') + ' ' + (job.department || '')).toLowerCase().includes(query))
    && (!f.department || job.department === f.department)
    && (!f.workLocation || job.work_location === f.workLocation)
    && (!f.contractType || job.contract_type === f.contractType));
}

// A sorted copy of the positions: "newest" (default), "oldest", "title", "title-desc" or "status" (open first).
function sortJobs(jobs, order) {
  const list = [...(jobs || [])];
  const time = (job) => Date.parse(job.created_at || '') || 0;
  const newest = (a, b) => time(b) - time(a);
  const byTitle = (a, b) => String(a.title).localeCompare(String(b.title));
  const byStatus = (a, b) => JOB_STATUS_ORDER.indexOf(jobStatus(a)) - JOB_STATUS_ORDER.indexOf(jobStatus(b)) || newest(a, b);
  const orders = { oldest: (a, b) => time(a) - time(b), title: byTitle, 'title-desc': (a, b) => byTitle(b, a), status: byStatus };
  return list.sort(orders[order] || newest);
}

if (typeof module !== 'undefined') {
  module.exports = {
    JOB_STATUSES, WORK_LOCATIONS, CONTRACT_TYPES, jobStatus, todayText, isPastDeadline, isOpenForApplicants,
    jobCategory, salaryRange, fieldOptions, filterPublicJobs, sortJobs,
  };
}
