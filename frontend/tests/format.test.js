// Tests for small formatting helpers.

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { formatDate, interviewAverage, initials } = require('../js/lib/format.js');

test('the interview average uses only the filled 1–5 scores', () => {
  assert.equal(interviewAverage({ communication: 4, technical: 5, culture_fit: 3 }), 4);
  assert.equal(interviewAverage({ communication: 4, technical: 5 }), 4.5);
  assert.equal(interviewAverage({ communication: 9 }), null);
  assert.equal(interviewAverage(null), null);
});

test('initials take the first and last name', () => {
  assert.equal(initials('mona adel hassan'), 'MH');
  assert.equal(initials('Omar'), 'O');
});

// A deadline and a moment in both page languages, as a visitor in this time zone sees them. A new process, because Node reads TZ only when it starts.
function seenIn(timeZone) {
  const code = `const { formatDate, formatDateTime } = require('./js/lib/format.js');
    console.log(JSON.stringify(['en-US', 'ar-u-nu-latn'].flatMap((locale) => [
      formatDate('2026-12-30', locale), formatDate('2026-12-30T22:00:00Z', locale), formatDateTime('2026-12-30T22:00:00Z', locale),
    ])))`;
  return JSON.parse(execFileSync(process.execPath, ['-e', code], { cwd: path.join(__dirname, '..'), env: { ...process.env, TZ: timeZone } }));
}

test('a deadline is the same day everywhere, while a moment follows the visitor\'s clock', () => {
  const visitors = { UTC: [30, '10:00', 'PM'], 'Asia/Dubai': [31, '2:00', 'AM'], 'America/Los_Angeles': [30, '2:00', 'PM'], 'Asia/Tokyo': [31, '7:00', 'AM'] };
  for (const [timeZone, [day, time, half]] of Object.entries(visitors)) {
    const [deadline, posted, interview, arDeadline, arPosted, arInterview] = seenIn(timeZone);
    assert.deepEqual([deadline, posted], ['Dec 30, 2026', `Dec ${day}, 2026`], timeZone);
    assert.match(interview, new RegExp(`^Dec ${day}, 2026.* ${time}\\s${half}$`), timeZone);
    assert.match(arDeadline, /30.*ديسمبر.*2026/, timeZone);
    assert.match(arPosted, new RegExp(`${day}.*ديسمبر.*2026`), timeZone);
    assert.match(arInterview, new RegExp(`${day}.*ديسمبر.*2026.*${time}`), timeZone);
  }
  assert.equal(formatDate('nonsense'), '');
  assert.equal(formatDate(null), '');
});
