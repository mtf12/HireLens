// Tests for saving the HR view in the URL hash.

const test = require('node:test');
const assert = require('node:assert/strict');
const { readHashState, writeHashState, DEFAULT_VIEW } = require('../js/lib/hash-state.js');

test('defaults are left out of the hash', () => {
  assert.equal(writeHashState(DEFAULT_VIEW), '');
});

test('a view survives a round trip through the hash', () => {
  const view = { ...DEFAULT_VIEW, job: 'abc', stage: 'interview', sort: 'name', dir: 'asc', page: 3, scoreMin: 40, skills: 'sql, go', query: 'mona' };
  assert.deepEqual(readHashState(writeHashState(view)), view);
});

test('broken values fall back to safe ones', () => {
  const view = readHashState('#page=-4&dir=sideways&smin=abc');
  assert.equal(view.page, 1);
  assert.equal(view.dir, 'desc');
  assert.equal(view.scoreMin, null);
});
