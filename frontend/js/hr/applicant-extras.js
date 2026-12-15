// The applicant's extra answers (visa, notice period, expected salary, LinkedIn) as text and links for HR.

const EXTRA_KEYS = ['visa_status', 'notice_period', 'expected_salary', 'linkedin_url'];
const EXTRA_LABELS = { visa_status: 'apply.visa', notice_period: 'apply.notice', expected_salary: 'apply.salary', linkedin_url: 'apply.linkedin' };
const VISA_VALUES = ['visit', 'family_residence', 'employment_residence', 'needs_visa'];
const NOTICE_VALUES = ['immediate', '1_week', '2_weeks', '1_month', '2_months_plus'];

// One extra answer as plain text (translated where it is a known option), or '' when it is missing.
function extraText(candidate, key) {
  const value = candidate[key];
  if (value === null || value === undefined || String(value).trim() === '') return '';
  if (key === 'visa_status') return VISA_VALUES.includes(value) ? t('visa.' + value) : String(value);
  if (key === 'notice_period') return NOTICE_VALUES.includes(value) ? t('notice.' + value) : String(value);
  if (key === 'expected_salary') return Number.isFinite(Number(value)) ? t('extra.aedMonth', { n: formatNumber(value, locale()) }) : String(value);
  return String(value).trim();
}

// One extra answer for the page: LinkedIn as a safe link (https only), anything else as text, null when missing.
function extraNode(candidate, key) {
  const text = extraText(candidate, key);
  if (!text) return null;
  if (key === 'linkedin_url' && /^https:\/\//i.test(text)) {
    return el('a', { href: text, target: '_blank', rel: 'noopener noreferrer', text: t('extra.openLinkedin') });
  }
  return document.createTextNode(text);
}

// The extra answers the applicant gave, as [label, node] pairs (missing ones are left out).
function extraPairs(candidate) {
  return EXTRA_KEYS
    .map((key) => [t(EXTRA_LABELS[key]), extraNode(candidate, key)])
    .filter(([, node]) => node);
}
