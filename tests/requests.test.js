// Tests for the checks n8n runs on applications, stage changes and emails.

const test = require('node:test');
const assert = require('node:assert/strict');
const { runCode } = require('./helpers.js');

const ID = '11111111-2222-4333-8444-555555555555';
const PDF = Buffer.from('%PDF-1.7 test');
const BODY = { job_id: ID, full_name: 'Test Person', email: 'Test@Example.com', phone: '+971 50 000 0000' };

// The result of checking an application with these form values and file.
async function checkApplication(changes = {}, file = PDF, mimeType = 'application/pdf') {
  const [item] = await runCode(2, 'Check Application', { file, input: [{ json: { body: { ...BODY, ...changes } }, binary: { cv: { mimeType } } }] });
  return item.json;
}

test('a good application passes with its email in lower case and a decimal point', async () => {
  const { error, fields } = await checkApplication({ years_experience: '3,5' });
  assert.equal(error, '');
  assert.equal(fields.email, 'test@example.com');
  assert.equal(fields.years_experience, '3.5');
});

test('wrong application values are refused and named', async () => {
  const wrong = { job_id: 'x', full_name: ' ', email: 'a@b.co,c@d.co', phone: 'none', graduation_year: '20', expected_salary: '-5', visa_status: 'other', linkedin_url: 'javascript:alert(1)', skills: 'x'.repeat(2001) };
  for (const [name, value] of Object.entries(wrong)) {
    const result = await checkApplication({ [name]: value });
    assert.equal(result.error, 'invalid_request');
    assert.deepEqual(result.wrong, [name]);
  }
});

test('only a real PDF of at most 5 MB is accepted', async () => {
  assert.equal((await checkApplication({}, Buffer.from('hello'))).error, 'not_pdf');
  assert.equal((await checkApplication({}, PDF, 'text/plain')).error, 'not_pdf');
  assert.equal((await checkApplication({}, Buffer.concat([PDF, Buffer.alloc(5 * 1024 * 1024)]))).error, 'file_too_large');
});

// The result of checking a stage request on a private or demo server, for an applicant saved like this.
async function checkStage(fields, env = {}, saved = { stage: 'new' }) {
  const built = await runCode(9, 'Build Stage Update', { env, input: [{ json: { body: { candidate_id: ID, ...fields } } }] });
  if (!built[0].json.valid) return built[0].json;
  const [item] = await runCode(9, 'Check Interview', { env, input: [{ json: saved }], others: { 'Build Stage Update': built } });
  return item.json;
}

test('a private server saves the stage with its reason', async () => {
  const { valid, changes } = await checkStage({ stage: 'offer', stage_reason: 'good' }, { HIRELENS_MODE: 'private' });
  assert.ok(valid);
  assert.equal(changes.stage_reason, 'good');
  assert.ok(changes.stage_changed_at);
});

test('the demo keeps the stage and drops typed text, also when the mode is missing or misspelled', async () => {
  for (const env of [{}, { HIRELENS_MODE: 'demo' }, { HIRELENS_MODE: 'Private ' }]) {
    const { changes } = await checkStage({ stage: 'offer', stage_reason: 'typed', meeting_link: 'https://example.com' }, env);
    assert.deepEqual(Object.keys(changes).sort(), ['stage', 'stage_changed_at']);
    assert.equal((await checkStage({ hr_notes: 'typed' }, env)).code, 'demo_read_only');
  }
});

test('wrong stage values are refused', async () => {
  for (const fields of [{ stage: 'boss' }, { is_demo: true }, { meeting_link: 'http://example.com' }, { interview_scores: { technical: 6 } }, { hr_notes: 'x'.repeat(5001) }, {}]) {
    assert.equal((await checkStage(fields)).valid, false);
  }
});

// The emails made for a stage change.
function buildEmail(stage, previousStage, env) {
  return runCode(9, 'Build Email', {
    env,
    input: [{ json: {} }],
    others: {
      'Build Stage Update': [{ json: { changes: { stage } } }],
      'Get Previous Candidate': [{ json: { stage: previousStage, full_name: 'Test', email: 'test@example.com', jobs: { title: 'Tester' } } }],
    },
  });
}

test('the demo never makes an email; a private server emails once, for a new stage', async () => {
  const isPrivate = { HIRELENS_MODE: 'private' };
  for (const stage of ['interview', 'offer', 'hired', 'rejected']) {
    assert.deepEqual(await buildEmail(stage, 'new', {}), []);
    assert.equal((await buildEmail(stage, 'new', isPrivate))[0].json.to, 'test@example.com');
    assert.deepEqual(await buildEmail(stage, stage, isPrivate), []);
  }
  assert.deepEqual(await buildEmail('shortlisted', 'new', isPrivate), []);
});

test('private interview invitations need a new future appointment and explicit type', async () => {
  const env = { HIRELENS_MODE: 'private' };
  const appointment = { stage: 'interview', interview_at: '2099-01-01T10:00:00Z', interview_type: 'technical' };
  for (const fields of [{ stage: 'interview' }, { ...appointment, interview_type: null },
    { ...appointment, interview_at: '2020-01-01T10:00:00Z' }, { ...appointment, interview_at: null }]) {
    assert.equal((await checkStage(fields, env)).valid, false);
  }
  const { valid, changes } = await checkStage(appointment, env);
  assert.equal(valid, true);
  assert.equal(changes.meeting_link, null);
  assert.equal(changes.interviewer, null);
});

const SAVED = { stage: 'interview', interview_at: '2020-01-01T10:00:00+00:00', interview_type: 'hr' };
const SERVERS = [{}, { HIRELENS_MODE: 'private' }];

test('an interview time must be a real moment with its time zone', async () => {
  for (const env of SERVERS) {
    for (const interview_at of ['soon', '2099-01-01', '2099-01-01T10:00', '2099-02-30T10:00:00Z', '2099-01-01T25:00:00Z', 4102444800000, '']) {
      assert.equal((await checkStage({ interview_at }, env)).code, 'invalid_request', String(interview_at));
    }
    assert.ok((await checkStage({ interview_at: '2099-01-01T10:00:00+04:00' }, env)).valid);
  }
});

test('a new past time is refused with or without the stage; the saved one is accepted in any time zone', async () => {
  for (const env of SERVERS) {
    for (const more of [{}, { stage: 'interview' }]) {
      const at = (interview_at, saved = SAVED) => checkStage({ ...more, interview_at, interview_type: 'hr' }, env, saved);
      assert.equal((await at('2020-01-02T10:00:00Z')).code, 'invalid_request');
      assert.equal((await at('2020-01-01T10:00:00Z', { stage: 'interview', interview_at: null })).code, 'invalid_request');
      for (const same of ['2020-01-01T10:00:00.000Z', '2020-01-01T14:00:00+04:00']) assert.ok((await at(same)).valid, same);
      assert.ok((await at('2099-01-01T10:00:00Z')).valid);
    }
    assert.equal((await checkStage({ stage: 'interview', ...SAVED }, env, { ...SAVED, stage: 'rejected' })).code, 'invalid_request');
  }
});

test('correcting an existing interview changes only the fields that were sent', async () => {
  const env = { HIRELENS_MODE: 'private' };
  assert.deepEqual((await checkStage({ interviewer: 'Mona' }, env, SAVED)).changes, { interviewer: 'Mona' });
  const { changes } = await checkStage({ stage: 'interview', interviewer: 'Mona' }, env, SAVED);
  assert.deepEqual(Object.keys(changes).sort(), ['interviewer', 'stage', 'stage_changed_at']);
  assert.equal((await checkStage({ stage: 'interview', interview_at: null }, env, SAVED)).valid, false);
  assert.deepEqual((await checkStage({ interview_at: null }, env, SAVED)).changes, { interview_at: null });
});

test('the demo still moves an applicant to interview without details', async () => {
  assert.deepEqual(Object.keys((await checkStage({ stage: 'interview' })).changes).sort(), ['stage', 'stage_changed_at']);
});
