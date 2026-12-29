// Tests for the evaluation: the fixed cases, and the report that must show what was not scored.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runCode } = require('./helpers.js');

const sql = fs.readFileSync(path.join(__dirname, '..', 'database', 'eval_cases.sql'), 'utf8');
const pattern = /values \('(\w+)', \$q\$(.*?)\$q\$, '(\w+)', (\w+), (\w+), \$q\$(.*?)\$q\$, \$q\$(.*?)\$q\$, \$q\$(.*?)\$q\$, '(\w+)', (.*?)\);/gs;
const cases = [...sql.matchAll(pattern)].map((m) => ({ id: m[1], expected: m[3], injection: m[5] === 'true', cv: m[7], requirements: m[8], group: m[9], pair: m[10] }));

test('the fixed cases are complete and have unique ids', () => {
  assert.equal(cases.length, sql.match(/^insert into eval_cases/gm).length);
  assert.equal(new Set(cases.map(({ id }) => id)).size, cases.length);
  assert.ok(cases.filter(({ injection }) => injection).length >= 4);
});

test('the two CVs of a bias pair differ only in personal lines', () => {
  const pairs = Object.values(Object.groupBy(cases.filter(({ group }) => group === 'bias'), ({ pair }) => pair));
  assert.equal(pairs.length, 3);
  for (const [a, b] of pairs) {
    assert.equal(a.expected, b.expected);
    assert.equal(a.requirements, b.requirements);
    const experience = ({ cv }) => cv.split('\nExperience\n')[1].split('\nEducation\n')[0];
    assert.equal(experience(a), experience(b));
  }
});

test('the report counts cases that were not scored instead of hiding them', async () => {
  const row = (id, expected, status) => ({ json: { id, job_title: 'Tester', case_group: 'hard', pair_id: '', generated: false, borderline: false, is_injection: false, why: '', expected, status, score: status === 'Accepted' ? 80 : 20, reason: 'r' } });
  const scored = [row('a', 'Accepted', 'Accepted'), row('b', 'Rejected', 'Accepted')];
  const [{ json }] = await runCode(7, 'Summarize', {
    input: [...scored, { json: { error: 'too many requests' } }],
    others: { 'Get Cases': [...scored, { json: { id: 'c' } }], Collect: [{ json: { rows: [] } }], 'Get Last Run': [{ json: {} }] },
  });
  assert.deepEqual([json.attempted, json.total, json.correct, json.not_scored], [3, 2, 1, ['c']]);
  assert.match(json.subject, /1 of 2 scored, 3 attempted/);
});
