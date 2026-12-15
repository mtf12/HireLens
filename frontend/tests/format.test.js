// Tests for small formatting helpers.

const test = require('node:test');
const assert = require('node:assert/strict');
const { interviewAverage, initials } = require('../js/lib/format.js');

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
