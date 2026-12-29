// Tests for the score formula in 0-score-cv.

const test = require('node:test');
const assert = require('node:assert/strict');
const { runCode } = require('./helpers.js');

const REQUIREMENTS = 'Minimum 2 years of experience\nMust have: Python\nSQL\nDocker\nPreferred: AWS';
const PERFECT = { min_years_required: 2, relevant_years: 3, months_since_relevant_work: 0, required_total: 3, required_met: 3, required_partial: 0, must_have_results: 'met', preferred_total: 1, preferred_met: 1, reason: 'ok' };

// The score for an AI answer that differs from the perfect one in these values.
async function score(changes = {}, requirements = REQUIREMENTS) {
  const [item] = await runCode(0, 'Calculate Score', {
    input: [{ json: { output: { ...PERFECT, ...changes } } }],
    others: { 'When Executed by Another Workflow': [{ json: { requirements } }] },
  });
  return item.json.output.score;
}

test('everything met gives 100, and preferred lines are worth 5', async () => {
  assert.equal(await score(), 100);
  assert.equal(await score({ preferred_met: 0 }), 95);
});

test('one ordinary line missing still passes', async () => {
  assert.equal(await score({ required_met: 2, preferred_met: 0 }), 73);
});

test('a missing or partly met must-have line stays under the pass mark', async () => {
  assert.equal(await score({ must_have_results: 'missing' }), 69);
  assert.equal(await score({ must_have_results: 'partial' }), 69);
});

test('too few relevant years stay under the pass mark', async () => {
  assert.equal(await score({ relevant_years: 1.9 }), 69);
});

test('someone who left the field long ago, or was never in it, is rejected', async () => {
  assert.equal(await score({ months_since_relevant_work: 12 }), 95);
  assert.equal(await score({ months_since_relevant_work: 13 }), 65);
  assert.equal(await score({ months_since_relevant_work: 999 }), 30);
});

test('an incomplete AI answer is an error, never a score', async () => {
  await assert.rejects(score({ relevant_years: null }), /relevant_years/);
  await assert.rejects(score({ required_met: 'many' }), /required_met/);
  await assert.rejects(score({ must_have_results: 'met, met' }), /Expected 1 must-have/);
});
