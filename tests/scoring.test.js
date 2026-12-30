// Tests for 0-score-cv: the score formula, the check of the AI answer before it, and the CV length limit.

const test = require('node:test');
const assert = require('node:assert/strict');
const { node, runCode, runExpression } = require('./helpers.js');

const REQUIREMENTS = 'Minimum 2 years of experience\nMust have: Python\nSQL\nDocker\nPreferred: AWS';
const PERFECT = { min_years_required: 2, relevant_years: 3, months_since_relevant_work: 0, required_total: 3, required_met: 3, required_partial: 0, must_have_results: 'met', preferred_total: 1, preferred_met: 1, reason: 'Data analyst, meets every requirement' };

// The result for an AI answer that differs from the perfect one in these values.
async function result(changes = {}, requirements = REQUIREMENTS, cvText = 'Short CV') {
  const [item] = await runCode(0, 'Calculate Score', {
    input: [{ json: { output: { ...PERFECT, ...changes } } }],
    others: { 'When Executed by Another Workflow': [{ json: { requirements, cv_text: cvText } }] },
  });
  return item.json.output;
}
const score = async (...args) => (await result(...args)).score;

test('everything met gives 100, and preferred lines are worth 5', async () => {
  assert.equal(await score(), 100);
  assert.equal(await score({ preferred_met: 0 }), 95);
});

test('one ordinary line missing still passes', async () => {
  assert.equal(await score({ required_met: 2, preferred_met: 0 }), 73);
});

test('a missing or partly met must-have line stays under the pass mark', async () => {
  assert.equal(await score({ must_have_results: 'missing', required_met: 2 }), 69);
  assert.equal(await score({ must_have_results: 'partial', required_met: 2, required_partial: 1 }), 69);
});

test('too few relevant years stay under the pass mark', async () => {
  assert.equal(await score({ relevant_years: 1.9 }), 69);
});

test('someone who left the field long ago, or was never in it, is rejected', async () => {
  assert.equal(await score({ months_since_relevant_work: 12 }), 95);
  assert.equal(await score({ months_since_relevant_work: 13 }), 65);
  assert.equal(await score({ months_since_relevant_work: 999, relevant_years: 0, min_years_required: 0 }), 30);
});

test('an incomplete AI answer is an error, never a score', async () => {
  await assert.rejects(score({ relevant_years: null }), /relevant_years/);
  await assert.rejects(score({ required_met: 'many' }), /required_met/);
  await assert.rejects(score({ must_have_results: 'met, met' }), /Expected 1 must-have/);
});

test('counts that contradict each other are refused', async () => {
  await assert.rejects(score({ required_total: 0, required_met: 3 }), /more required items/);
  await assert.rejects(score({ required_total: 3, required_met: 3, required_partial: 3 }), /more required items/);
  await assert.rejects(score({ preferred_total: 1, preferred_met: 2 }), /more preferred items/);
});

test('every count must be a whole number of 0 or more', async () => {
  for (const name of ['required_total', 'required_met', 'required_partial', 'preferred_total', 'preferred_met']) {
    for (const value of [2.5, -1, ' ', '', '3', true, false, null, undefined, [], [1], {}, NaN, Infinity]) await assert.rejects(score({ [name]: value }), new RegExp(name), `${name}: ${String(value)}`);
  }
});

test('years and months must be real numbers, and part years still count', async () => {
  for (const name of ['min_years_required', 'relevant_years', 'months_since_relevant_work']) {
    for (const value of [' ', '2', true, -0.5, null, undefined, NaN]) await assert.rejects(score({ [name]: value }), new RegExp(name), `${name}: ${String(value)}`);
  }
  assert.equal(await score({ min_years_required: 2.5, relevant_years: 2.5 }), 100);
  assert.equal(await score({ min_years_required: 0, relevant_years: 0.4 }), 100);
});

test('a must-have result is met, partial or missing, one for each marked line', async () => {
  for (const wrong of ['unknown', 'not met', 'yes', 'met/missing', 'none', '', ' ', null, true, ['met'], 'met, missing', 'met,']) {
    await assert.rejects(score({ must_have_results: wrong }), /must-have/, String(wrong));
  }
  const two = 'Must have: Python\nMust have: SQL';
  for (const text of ['met, met', 'Met,MET', '1. met, 2. met', 'met\nmet', 'met; met.']) assert.equal(await score({ must_have_results: text }, two), 100, text);
  assert.equal(await score({ must_have_results: 'none' }, 'Python'), 100);
  await assert.rejects(score({ must_have_results: 'met' }, 'Python'), /Expected 0 must-have/);
});

// An answer about required items only: how many there are, met and partly met, and the must-have results.
const required = (required_total, required_met, required_partial, must_have_results) => ({ required_total, required_met, required_partial, must_have_results, preferred_total: 0, preferred_met: 0 });

test('must-have results that contradict the required counts are refused', async () => {
  const one = 'Must have: Python';
  await assert.rejects(score(required(0, 0, 0, 'met'), one), /1 must-have items met, but only 0/);
  await assert.rejects(score(required(1, 1, 0, 'missing'), one), /1 must-have items missing, but only 0/);
  await assert.rejects(score(required(1, 0, 0, 'met'), one), /1 must-have items met, but only 0/);
  await assert.rejects(score(required(1, 0, 1, 'met'), one), /1 must-have items met/);
  await assert.rejects(score(required(1, 0, 1, 'missing'), one), /1 must-have items missing/);
  await assert.rejects(score(required(1, 1, 0, 'partial'), one), /1 must-have items partial/);
  await assert.rejects(score(required(1, 0, 0, 'partial'), one), /1 must-have items partial/);
  await assert.rejects(score(required(0, 0, 0, 'missing'), one), /1 must-have items missing/);
  const two = 'Must have: Python\nMust have: SQL\nDocker';
  await assert.rejects(score(required(1, 1, 0, 'met, met'), two), /2 must-have items met, but only 1/);
  await assert.rejects(score(required(3, 3, 0, 'met, missing'), two), /1 must-have items missing/);
  await assert.rejects(score(required(3, 1, 0, 'met, met'), two), /2 must-have items met, but only 1/);
});

test('must-have results that fit the required counts are scored as before', async () => {
  const one = 'Must have: Python';
  assert.equal(await score(required(1, 1, 0, 'met'), one), 100);
  assert.equal(await score(required(1, 0, 1, 'partial'), one), 68);
  assert.equal(await score(required(1, 0, 0, 'missing'), one), 35);
  const mixed = 'Must have: Python\nMust have: SQL\nDocker\nLinux';
  assert.equal(await score(required(4, 4, 0, 'met, met'), mixed), 100);
  assert.equal(await score(required(4, 2, 0, 'met, met'), mixed), 68);
  assert.equal(await score(required(4, 3, 0, 'met, missing'), mixed), 69);
  assert.equal(await score(required(4, 2, 1, 'met, partial'), mixed), 69);
  assert.equal(await score(required(2, 1, 0, 'none'), 'Python\nSQL'), 68);
});

test('a must-have line about years is not one of the required items', async () => {
  for (const line of ['Must have: 3 years in sales', 'Must have: at least 2+ years of experience', 'Must have: 3-5 years of experience', 'Must have: two years in retail', 'Must have: 18 months in a call centre', 'Must have: خبرة ٣ سنوات']) {
    assert.equal(await score(required(0, 0, 0, 'met'), line), 100, line);
    assert.equal(await score(required(0, 0, 0, 'missing'), line), 69, line);
    assert.equal(await score(required(1, 1, 0, 'met, met'), line + '\nMust have: SQL'), 100, line);
    await assert.rejects(score(required(1, 0, 0, 'met, met'), line + '\nMust have: SQL'), /1 must-have items met, but only 0/, line);
  }
  // Not a length of experience, so it is counted.
  await assert.rejects(score(required(0, 0, 0, 'met'), 'Must have: Month-end and year-end closing'), /1 must-have items met/);
});

test('relevant years contradict never having worked in the field', async () => {
  await assert.rejects(score({ months_since_relevant_work: 999, relevant_years: 2 }), /never in the field/);
  assert.equal(await score({ months_since_relevant_work: 0, relevant_years: 0 }), 69);
});

test('an answer without a real reason is refused', async () => {
  for (const reason of ['', '   ', '...', '-', 'N/A', 'ok', null, undefined, 5, true, ['a reason']]) await assert.rejects(score({ reason }), /no reason/, String(reason));
  assert.equal((await result({ reason: '  يستوفي كل المتطلبات ' })).reason, 'يستوفي كل المتطلبات');
});

test('a CV over 15,000 characters is marked as read in part, in scoring and in autofill', async () => {
  const answer = node(1, 'Respond CV Data').parameters.responseBody;
  const cases = [['x'.repeat(14999), false], ['x'.repeat(15000), false], ['x'.repeat(15001), true], ['x'.repeat(15000) + ' \n\n', false]];
  for (const [text, truncated] of cases) {
    assert.equal((await result({}, REQUIREMENTS, text)).cv_truncated, truncated, String(text.length));
    const reply = JSON.parse(runExpression(answer, { json: { output: { is_cv: true, full_name: 'Test' } }, others: { 'Extract from File': [{ json: { text } }] } }));
    assert.deepEqual(reply, { is_cv: true, full_name: 'Test', cv_truncated: truncated });
  }
  // The mark and the text sent to the AI must use the same limit.
  for (const [number, name] of [[0, 'Score Candidate'], [1, 'Extract CV Fields']]) assert.match(node(number, name).parameters.text, /slice\(0, 15000\)/);
});
