// Small formatting helpers: dates, numbers, initials and the interview score average.

const SCORECARD_KEYS = ['communication', 'technical', 'culture_fit'];

// A date as "Dec 1, 2026" in the page language, or '' when it is not a date. A calendar day such as a deadline has no time zone, so it is the same day for everyone.
function formatDate(value, locale) {
  const date = new Date(value || '');
  if (!value || isNaN(date)) return '';
  const timeZone = /^\d{4}-\d{2}-\d{2}$/.test(value) ? 'UTC' : undefined;
  return date.toLocaleDateString(locale || 'en', { day: 'numeric', month: 'short', year: 'numeric', timeZone });
}

// A date and time as "Dec 1, 2026, 3:30 PM" in the page language, or '' when it is not a date.
function formatDateTime(value, locale) {
  const date = new Date(value || '');
  if (!value || isNaN(date)) return '';
  return date.toLocaleString(locale || 'en', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

// A number with thousands separators in the page language (15000 -> "15,000").
function formatNumber(value, locale) {
  return Number(value).toLocaleString(locale || 'en');
}

// Up to two initials from a name, for the avatar circle.
function initials(name) {
  const parts = String(name || '?').trim().split(/\s+/);
  const first = (parts[0] || '?')[0];
  const last = parts.length > 1 ? parts[parts.length - 1][0] : '';
  return (first + last).toUpperCase();
}

// The average of the 1–5 interview scores with one decimal, or null when none is filled in.
function interviewAverage(scores) {
  const values = SCORECARD_KEYS
    .map((key) => Number(scores && scores[key]))
    .filter((n) => Number.isFinite(n) && n >= 1 && n <= 5);
  if (!values.length) return null;
  return Math.round((values.reduce((sum, n) => sum + n, 0) / values.length) * 10) / 10;
}

// A value for <input type="datetime-local"> ("2026-12-20T14:30") from an ISO date, or ''.
function toLocalInputValue(iso) {
  const date = new Date(iso || '');
  if (!iso || isNaN(date)) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + 'T' + pad(date.getHours()) + ':' + pad(date.getMinutes());
}

if (typeof module !== 'undefined') {
  module.exports = { SCORECARD_KEYS, formatDate, formatDateTime, formatNumber, initials, interviewAverage, toLocalInputValue };
}
