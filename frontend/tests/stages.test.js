// Tests for working out a candidate's stage from HR's choice and the AI result.

const test = require('node:test');
const assert = require('node:assert/strict');
const { effectiveStage, normalizeStage, countStages, aiScore, isOutdated } = require('../js/lib/stages.js');

const ai = (status, score) => ({ screenings: [{ status, score, reason: 'r' }] });

test('without an HR stage the AI result decides', () => {
  assert.equal(effectiveStage({}), 'new');
  assert.equal(effectiveStage(ai('accepted', 80)), 'shortlisted');
  assert.equal(effectiveStage(ai('rejected', 20)), 'rejected');
  assert.equal(effectiveStage(ai('review', 55)), 'screened');
});

test('the AI result can be an object instead of a list', () => {
  assert.equal(effectiveStage({ screenings: { status: 'Accepted', score: 90 } }), 'shortlisted');
});

test('a stage chosen by HR wins', () => {
  assert.equal(effectiveStage({ ...ai('rejected', 40), stage: 'interview' }), 'interview');
});

test('old saved values are mapped to the new names', () => {
  assert.equal(normalizeStage('accepted'), 'shortlisted');
  assert.equal(normalizeStage('pending'), null);
  assert.equal(normalizeStage('nonsense'), null);
  assert.equal(effectiveStage({ ...ai('rejected', 10), stage: 'pending' }), 'rejected');
  assert.equal(effectiveStage({ stage: 'accepted' }), 'shortlisted');
});

test('scores are whole numbers from 0 to 100, or null', () => {
  assert.equal(aiScore(ai('accepted', 87.6)), 88);
  assert.equal(aiScore(ai('accepted', 140)), 100);
  assert.equal(aiScore(ai('accepted', '')), null);
  assert.equal(aiScore({}), null);
});

test('countStages counts every stage plus all', () => {
  const counts = countStages([{}, ai('accepted', 90), { ...ai('rejected', 30), stage: 'hired' }]);
  assert.equal(counts.all, 3);
  assert.equal(counts.new, 1);
  assert.equal(counts.shortlisted, 1);
  assert.equal(counts.hired, 1);
  assert.equal(counts.rejected, 0);
});

test('an outdated result keeps its score but no longer decides the stage; the stage HR chose stays', () => {
  const old = { screenings: [{ status: 'Accepted', score: 90, reason: 'r', outdated: true }] };
  assert.ok(isOutdated(old));
  assert.ok(!isOutdated(ai('accepted', 90)) && !isOutdated({}));
  assert.equal(aiScore(old), 90);
  assert.equal(effectiveStage(old), 'new');
  assert.equal(effectiveStage({ ...old, stage: 'offer' }), 'offer');
});
