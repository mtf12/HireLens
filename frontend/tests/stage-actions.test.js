// Tests for moving applicants and planning interviews: bulk moves, the interview dialog, and what the drawer and the CSV show.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function load(files, globals) {
  const context = vm.createContext(globals);
  for (const file of files) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', file + '.js'), 'utf8'), context);
  }
  return context;
}

// A position with three selected applicants. save(id, page) answers each request; refused ids are not saved.
function openBulk(save = () => ({ ok: true })) {
  const people = [{ id: '1', full_name: 'One' }, { id: '2', full_name: 'Two' }, { id: '3', full_name: 'Three' }];
  const seen = { draws: 0, saved: [], toasts: [], closed: 0 };
  const page = load(['hr/candidates', 'hr/bulk'], {
    hr: { key: 'demo', job: { id: 'job' }, selected: new Set(['1', '2', '3']), candidates: people },
    selectedCandidates: () => people.filter((p) => page.hr.selected.has(p.id)),
    findCandidate: (id) => page.hr.candidates.find((p) => p.id === id),
    askReason: async () => '', plural() {}, stageLabel: (stage) => stage,
    t: (key, values) => [key, values],
    toast: (message, kind = 'success') => {
      if (kind !== 'info') seen.toasts.push([kind, message]);
      return { update() {}, close() { seen.closed += 1; } };
    },
    expiredIf403: () => false,
    hrPost: async (_, body) => {
      const answer = await save(body.candidate_id, page);
      if (answer.ok) seen.saved.push(body.candidate_id);
      return answer;
    },
  });
  page.renderCandidatesUi = () => { page.hr.job.id; seen.draws += 1; };
  return { page, people, seen };
}

test('bulk moves skip interviews and redraw once, keeping failed applicants selected', async () => {
  const { page, people, seen } = openBulk((id) => ({ ok: id !== '2' }));
  await page.bulkMove('interview');
  assert.equal(seen.draws, 0);
  assert.equal(page.hr.selected.size, 3);
  await page.bulkMove('shortlisted');
  assert.equal(seen.draws, 1);
  assert.deepEqual([...page.hr.selected], ['2']);
  assert.deepEqual(people.map((p) => p.stage), ['shortlisted', undefined, 'shortlisted']);
});

test('closing the position during a bulk move still saves everyone and reports the failures', async () => {
  const { page, seen } = openBulk((id, { hr }) => {
    if (id === '1') { hr.job = null; hr.candidates = []; }
    return { ok: id !== '2' };
  });
  await page.bulkMove('rejected');
  assert.deepEqual(seen.saved, ['1', '3']);
  assert.deepEqual([seen.draws, seen.closed], [0, 1]);
  const [[kind, [key, values]]] = seen.toasts;
  assert.deepEqual([kind, key, values.n, values.total, values.names], ['error', 'bulk.failed', 1, 3, 'Two']);
});

test('switching position during a bulk move leaves the other position and its selection alone', async () => {
  const { page, seen } = openBulk((id, { hr }) => {
    // The other position reuses an id on purpose: only the position may decide what is touched.
    if (id === '1') Object.assign(hr, { job: { id: 'other' }, candidates: [], selected: new Set(['3', '9']) });
    return { ok: true };
  });
  await page.bulkMove('rejected');
  assert.deepEqual(seen.saved, ['1', '2', '3']);
  assert.deepEqual([...page.hr.selected], ['3', '9']);
  assert.deepEqual([seen.draws, seen.closed, seen.toasts[0][1][0]], [0, 1, 'bulk.done']);
});

test('a changed status of the same position still redraws once', async () => {
  const { page, seen } = openBulk((id, { hr }) => { hr.job = { id: 'job', status: 'closed' }; return { ok: true }; });
  await page.bulkMove('rejected');
  assert.deepEqual([seen.draws, page.hr.selected.size], [1, 0]);
});

test('the progress message is closed when signing out or when saving breaks', async () => {
  const signedOut = openBulk((id, { hr }) => { hr.key = ''; hr.job = null; return { ok: false }; });
  await signedOut.page.bulkMove('rejected');
  assert.deepEqual([signedOut.seen.closed, signedOut.seen.draws, signedOut.seen.toasts], [1, 0, []]);
  const broken = openBulk(() => { throw new Error('broken'); });
  await assert.rejects(broken.page.bulkMove('rejected'), /broken/);
  assert.equal(broken.seen.closed, 1);
});

test('the bulk list offers every stage except interview', () => {
  const list = { replaceChildren(...options) { this.options = options; } };
  const page = load(['lib/stages', 'hr/bulk'], {
    $: (id) => (id === 'bulk-stage' ? list : {}),
    el: (_, attributes) => attributes, t: (key) => key, stageLabel: (stage) => stage,
  });
  page.fillBulkStages();
  assert.deepEqual(list.options.map(({ value }) => value), ['', 'new', 'screened', 'shortlisted', 'offer', 'hired', 'rejected']);
});

// The interview dialog with its form fields; notices holds the refusals shown in it.
function openInterview() {
  const fields = {};
  const seen = { notices: [], posts: [] };
  const page = load(['lib/format', 'lib/stages', 'hr/interview'], {
    $: (id) => fields[id] ??= { value: '', focus() {}, showModal() {}, close() {}, reportValidity: () => true },
    clearNotice() {}, toast() {}, t: (key) => key, hr: { key: 'demo' },
    setNotice: (_, kind, text) => seen.notices.push(text),
    saveCandidateFields: async (_, sent) => { seen.posts.push({ ...sent }); return true; },
  });
  const save = () => page.submitInterview({ preventDefault() {} });
  return { page, fields, seen, save };
}

const PAST = { stage: 'interview', interview_at: '2020-01-15T10:00:37.5+04:00', interview_type: 'technical', interviewer: 'Mona', meeting_link: 'https://example.org/old' };

test('only editing an existing interview preloads meeting details', async () => {
  const { page, fields } = openInterview();
  for (const stage of ['interview', 'shortlisted']) {
    const result = page.askInterview({ ...PAST, stage });
    assert.equal(fields['iv-link'].value, stage === 'interview' ? PAST.meeting_link : '');
    assert.equal(Boolean(fields['iv-at'].value), stage === 'interview');
    page.finishInterview(null);
    assert.equal(await result, null);
  }
});

test('a new interview or a new time must be in the future', async () => {
  const { page, fields, seen, save } = openInterview();
  for (const candidate of [{ stage: 'shortlisted' }, PAST]) {
    const result = page.askInterview(candidate);
    fields['iv-at'].value = '2021-05-05T10:00';
    save();
    assert.deepEqual(seen.notices.splice(0), ['interview.future']);
    fields['iv-at'].value = '2099-05-05T10:00';
    save();
    assert.equal((await result).interview_at, new Date('2099-05-05T10:00').toISOString());
  }
});

test('correcting a past interview keeps its saved time and does not send a stage', async () => {
  const { page, fields, seen, save } = openInterview();
  const done = page.editInterview(PAST);
  fields['iv-interviewer'].value = 'Omar';
  save();
  assert.deepEqual(seen.notices, []);
  await done;
  assert.deepEqual(seen.posts, [{ interview_type: 'technical', interviewer: 'Omar', meeting_link: PAST.meeting_link }]);
});

test('scheduling from the drawer moves an applicant of another stage to interview', async () => {
  const { page, fields, seen, save } = openInterview();
  const done = page.editInterview({ ...PAST, stage: 'rejected' });
  fields['iv-at'].value = '2099-05-05T10:00';
  save();
  await done;
  assert.equal(seen.posts[0].stage, 'interview');
  assert.equal(seen.posts[0].meeting_link, null);
});

// The texts and links the drawer shows for the interview of this applicant.
function drawnInterview(candidate) {
  const nodes = [];
  const page = load(['lib/format', 'lib/stages', 'hr/interview', 'hr/drawer'], {
    el: (tag, attributes) => { nodes.push({ tag, ...attributes }); return tag; },
    t: (key, values) => (values ? key + ' ' + Object.values(values).join() : key),
    locale: () => 'en',
  });
  page.interviewSection(candidate);
  return { button: nodes.find(({ tag }) => tag === 'button').text, text: nodes.find(({ tag }) => tag === 'p').text, link: nodes.find(({ tag }) => tag === 'a') };
}

test('after the interview stage the old appointment is shown as history, without its link or a Change button', () => {
  const active = drawnInterview(PAST);
  assert.deepEqual([active.button, active.link.href], ['interview.edit', PAST.meeting_link]);
  assert.doesNotMatch(active.text, /previous/);
  for (const stage of ['shortlisted', 'offer', 'hired', 'rejected', null]) {
    const old = drawnInterview({ ...PAST, stage });
    assert.equal(old.button, 'interview.schedule');
    assert.equal(old.link, undefined);
    assert.match(old.text, /^interview\.previous .*2020.*Mona/);
  }
  assert.equal(drawnInterview({ stage: 'new' }).text, 'interview.none');
});

test('the CSV keeps active and previous interviews in separate columns, with the scores and notes unchanged', () => {
  const page = load(['lib/format', 'lib/stages', 'hr/export'], { t: (key) => key });
  const row = (candidate) => Object.fromEntries(page.csvColumns()
    .filter(({ label }) => /interview|stageReason/i.test(label)).map(({ label, value }) => [label, value(candidate)]));
  const more = { ...PAST, interview_scores: { technical: 4 }, stage_reason: 'Good' };
  const rest = { 'csv.interviewAverage': 4, 'csv.stageReason': 'Good' };
  assert.deepEqual(row(more), { 'csv.interviewAt': PAST.interview_at, 'csv.previousInterviewAt': '', ...rest });
  assert.deepEqual(row({ ...more, stage: 'hired' }), { 'csv.interviewAt': '', 'csv.previousInterviewAt': PAST.interview_at, ...rest });
});

test('the dashboard average leaves out outdated scores', () => {
  const page = load(['lib/stages', 'hr/dashboard'], {});
  const scored = (score, outdated) => ({ screenings: [{ status: 'Accepted', score, outdated }] });
  const { average, scored: counted, total } = page.dashboardNumbers([scored(80), scored(60), scored(10, true)]);
  assert.deepEqual([average, counted, total], [70, 2, 3]);
  assert.equal(page.dashboardNumbers([scored(10, true)]).average, null);
});
