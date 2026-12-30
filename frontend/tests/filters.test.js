// Tests for the applicants filters: stage, search, score and experience ranges, and skills.

const test = require('node:test');
const assert = require('node:assert/strict');
const { filterCandidates, inRange, splitSkills, hasAdvancedFilters } = require('../js/lib/candidate-filters.js');

const people = [
  { id: 1, full_name: 'Mona Adel', email: 'mona@x.com', skills: 'Python, SQL', years_experience: 5, screenings: [{ status: 'accepted', score: 90 }] },
  { id: 2, full_name: 'Omar Ali', email: 'omar@x.com', skills: 'Java', years_experience: 1, screenings: [{ status: 'rejected', score: 30 }], stage: 'interview' },
  { id: 3, full_name: 'Sara Hany', email: 'sara@x.com', skills: 'Figma', years_experience: null },
];
const ids = (list) => list.map((c) => c.id);

test('stage filter keeps one stage or all', () => {
  assert.deepEqual(ids(filterCandidates(people, { stage: 'all' })), [1, 2, 3]);
  assert.deepEqual(ids(filterCandidates(people, { stage: 'shortlisted' })), [1]);
  assert.deepEqual(ids(filterCandidates(people, { stage: 'new' })), [3]);
});

test('search matches name and email, ignoring case', () => {
  assert.deepEqual(ids(filterCandidates(people, { query: 'OMAR' })), [2]);
  assert.deepEqual(ids(filterCandidates(people, { query: 'sara@' })), [3]);
});

test('score range keeps candidates inside it and drops unscored ones', () => {
  assert.deepEqual(ids(filterCandidates(people, { scoreMin: 50 })), [1]);
  assert.deepEqual(ids(filterCandidates(people, { scoreMin: 0, scoreMax: 40 })), [2]);
});

test('experience range drops candidates without a value', () => {
  assert.deepEqual(ids(filterCandidates(people, { expMin: 2 })), [1]);
  assert.deepEqual(ids(filterCandidates(people, { expMax: 1 })), [2]);
});

test('skills match any of the listed skills', () => {
  assert.deepEqual(ids(filterCandidates(people, { skills: 'figma, java' })), [2, 3]);
  assert.deepEqual(splitSkills('Python، SQL;  Go\n'), ['python', 'sql', 'go']);
});

test('inRange and hasAdvancedFilters handle empty values', () => {
  assert.equal(inRange(5, null, ''), true);
  assert.equal(inRange(null, 1, null), false);
  assert.equal(hasAdvancedFilters({ stage: 'hired', query: 'x' }), false);
  assert.equal(hasAdvancedFilters({ scoreMin: '0' }), true);
  assert.equal(hasAdvancedFilters({ skills: ' , ' }), false);
});

test('an old score stays visible but cannot qualify for a score range', () => {
  const old = { screenings: [{ status: 'accepted', score: 95, outdated: true }] };
  assert.deepEqual(filterCandidates([old], {}), [old]);
  assert.deepEqual(filterCandidates([old], { scoreMin: 90 }), []);
  assert.deepEqual(filterCandidates([old], { scoreMax: 100 }), []);
  assert.equal(aiScore(old), 95);
});
