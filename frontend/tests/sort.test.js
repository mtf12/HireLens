// Tests for sorting applicants and toggling the sort direction.

const test = require('node:test');
const assert = require('node:assert/strict');
const { sortCandidates, nextSort } = require('../js/lib/sort.js');

const people = [
  { id: 1, full_name: 'mona', created_at: '2026-01-03', years_experience: 2, screenings: [{ status: 'a', score: 70 }] },
  { id: 2, full_name: 'Adam', created_at: '2026-01-01', years_experience: 8 },
  { id: 3, full_name: 'zeina', created_at: '2026-01-02', years_experience: '', screenings: [{ status: 'a', score: 95 }] },
];
const ids = (list) => list.map((c) => c.id);

test('score sorts high to low with unscored candidates last', () => {
  assert.deepEqual(ids(sortCandidates(people, 'score', 'desc')), [3, 1, 2]);
  assert.deepEqual(ids(sortCandidates(people, 'score', 'asc')), [1, 3, 2]);
});

test('name sorts alphabetically, ignoring case', () => {
  assert.deepEqual(ids(sortCandidates(people, 'name', 'asc')), [2, 1, 3]);
});

test('applied date and experience sort by value', () => {
  assert.deepEqual(ids(sortCandidates(people, 'applied', 'desc')), [1, 3, 2]);
  assert.deepEqual(ids(sortCandidates(people, 'experience', 'desc')), [2, 1, 3]);
});

test('sorting does not change the original list', () => {
  sortCandidates(people, 'name', 'asc');
  assert.deepEqual(ids(people), [1, 2, 3]);
});

test('clicking the same header flips, a new header starts at its natural direction', () => {
  assert.deepEqual(nextSort({ field: 'score', dir: 'desc' }, 'score'), { field: 'score', dir: 'asc' });
  assert.deepEqual(nextSort({ field: 'score', dir: 'desc' }, 'name'), { field: 'name', dir: 'asc' });
  assert.deepEqual(nextSort({ field: 'name', dir: 'asc' }, 'applied'), { field: 'applied', dir: 'desc' });
});

test('outdated scores sort after current ones in both directions', () => {
  const old = { screenings: [{ status: 'accepted', score: 95, outdated: true }] };
  const current = { screenings: [{ status: 'accepted', score: 80 }] };
  for (const dir of ['asc', 'desc']) {
    assert.deepEqual(sortCandidates([old, current], 'score', dir), [current, old]);
  }
});
