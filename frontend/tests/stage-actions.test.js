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

test('bulk moves skip interviews and redraw once, keeping failed applicants selected', async () => {
  const people = [{ id: '1' }, { id: '2' }, { id: '3' }];
  const selected = new Set(people.map((p) => p.id));
  const page = load(['hr/candidates', 'hr/bulk'], {
    hr: { selected, key: 'demo' },
    selectedCandidates: () => people,
    findCandidate: (id) => people.find((p) => p.id === id),
    askReason: async () => '', plural() {}, t() {},
    toast: () => ({ close() {}, update() {} }),
    expiredIf403: () => false,
    hrPost: async (_, body) => ({ ok: body.candidate_id !== '2' }),
  });
  let draws = 0;
  page.renderCandidatesUi = () => { draws++; };
  await page.bulkMove('interview');
  assert.equal(draws, 0);
  assert.equal(selected.size, 3);
  await page.bulkMove('shortlisted');
  assert.equal(draws, 1);
  assert.deepEqual([...selected], ['2']);
  assert.deepEqual(people.map((p) => p.stage), ['shortlisted', undefined, 'shortlisted']);
});

test('only editing an existing interview preloads meeting details', async () => {
  const fields = {};
  const page = load(['lib/format', 'hr/interview'], {
    $: (id) => fields[id] ??= { focus() {}, showModal() {} },
    clearNotice() {},
  });
  const old = { interview_at: '2020-01-01T10:00:00Z', meeting_link: 'https://example.org/old' };
  for (const stage of ['interview', 'shortlisted']) {
    const result = page.askInterview({ ...old, stage });
    assert.equal(fields['iv-link'].value, stage === 'interview' ? old.meeting_link : '');
    assert.equal(Boolean(fields['iv-at'].value), stage === 'interview');
    page.finishInterview(null);
    assert.equal(await result, null);
  }
});
