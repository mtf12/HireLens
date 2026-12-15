// Tests for the "Applied to N jobs" badge.

const test = require('node:test');
const assert = require('node:assert/strict');
const { duplicateCount } = require('../js/lib/duplicates.js');

test('a badge appears only for more than one application', () => {
  assert.equal(duplicateCount({ application_count: 3 }), 3);
  assert.equal(duplicateCount({ application_count: '2' }), 2);
  assert.equal(duplicateCount({ application_count: 1 }), null);
  assert.equal(duplicateCount({}), null);
  assert.equal(duplicateCount(null), null);
});
