// Tests for the screening messages: success is shown only when the server's list has the results of this very run. The clock is a stand-in, so nothing waits.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');
const applicant = (id, run) => ({ id, full_name: 'Mona', screenings: run ? [{ status: 'Accepted', score: 90, reason: 'Same reason', run_id: run }] : [] });
const online = (list) => ({ ok: true, status: 200, list });
const started = (total, run = 'new') => ({ ok: true, status: 200, data: { started: true, total, run } });

// A page with one open position. answer is what /screen says; poll(n, hr) is the applicants list of poll number n.
function openPage(answer, poll, candidates = [applicant('1', 'old')]) {
  const seen = { toasts: [], polls: 0, seconds: 0, signedOut: false, progress: [] };
  const node = { hidden: true, disabled: false, style: {}, classList: { toggle() {} } };
  const button = { isConnected: true, loading: false };
  const page = vm.createContext({
    seen, console, setTimeout,
    Date: { now: () => seen.seconds * 1000 },
    hr: { key: 'user:key', job: { id: 'job' }, candidates, screeningJobs: new Set(), loading: false },
    $: () => node,
    show: (element, visible) => { element.hidden = !visible; },
    t: (key) => key,
    toast: (message, kind = 'success') => seen.toasts.push([kind, message]),
    setButtonLoading: (element, loading) => { element.loading = loading; },
    hrPost: async (address, body) => { seen.request = body; return answer; },
    expiredIf403: (res) => { if (res.status === 403) { page.hr.key = ''; page.hr.job = null; seen.signedOut = true; } return res.status === 403; },
    fetchCandidates: async () => poll(seen.polls += 1, page.hr),
    loadCandidates: async () => { seen.reloaded = true; },
    pruneSelection() {}, renderCandidatesUi() {},
  });
  vm.runInContext(read('lib/stages.js') + read('hr/screening.js'), page);
  page.sleep = async (ms) => { seen.seconds += ms / 1000; };
  return { page, seen, node, button, rescreen: () => page.rescreenCandidate(page.hr.candidates[0], button) };
}

test('re-screening succeeds when the new run has saved, even with an identical result', async () => {
  const { seen, button, rescreen } = openPage(started(1), (n) => online([applicant('1', n < 3 ? 'old' : 'new')]));
  await rescreen();
  assert.deepEqual(seen.toasts, [['success', 'screen.rescreened']]);
  assert.equal(seen.polls, 3);
  assert.equal(button.loading, false);
});

test('re-screening that never saves ends as not confirmed after 8 minutes, not as a success', async () => {
  const { seen, button, rescreen } = openPage(started(1), () => online([applicant('1', 'old')]));
  await rescreen();
  assert.deepEqual(seen.toasts, [['error', 'screen.notConfirmed']]);
  assert.deepEqual([seen.polls, seen.seconds], [160, 480]);
  assert.equal(button.loading, false);
});

test('a result saved by another run meanwhile is not taken for this one', async () => {
  const { seen, rescreen } = openPage(started(1), () => online([applicant('1', 'someone else')]));
  await rescreen();
  assert.deepEqual(seen.toasts, [['error', 'screen.notConfirmed']]);
});

test('a lost connection, a refused start and a missing applicant each say so', async () => {
  const lost = { ok: false, status: 0, list: [] };
  const cases = [
    [started(1), () => lost, 'screen.lost'],
    [{ ok: false, status: 0, data: null }, null, 'screen.error'],
    [{ ok: false, status: 409, data: { error: 'screening_busy' } }, null, 'screen.busy'],
    [{ ok: true, status: 200, data: { ok: true } }, null, 'screen.error'],
    [{ ok: true, status: 200, data: { started: true, total: 0 } }, null, 'screen.notFound'],
    [started(1, undefined), null, 'screen.notConfirmed'],
  ];
  cases[5][0].data.run = undefined; // a server older than the page
  for (const [answer, poll, message] of cases) {
    const { seen, button, rescreen } = openPage(answer, poll);
    await rescreen();
    assert.deepEqual(seen.toasts, [['error', message]]);
    assert.equal(button.loading, false, message);
  }
  const recovered = openPage(started(1), (n) => (n < 5 ? lost : online([applicant('1', 'new')])));
  await recovered.rescreen();
  assert.deepEqual(recovered.seen.toasts, [['success', 'screen.rescreened']]);
});

test('signing out, or a refused key, stops the polling without any message', async () => {
  const signOut = openPage(started(1), (n, hr) => { hr.key = ''; return online([applicant('1', 'new')]); });
  const refused = openPage(started(1), () => ({ ok: false, status: 403, list: [] }));
  const refusedAtStart = openPage({ ok: false, status: 403, data: null }, null);
  for (const { seen, button, rescreen } of [signOut, refused, refusedAtStart]) {
    await rescreen();
    assert.deepEqual(seen.toasts, []);
    assert.ok(seen.polls <= 1);
    assert.equal(button.loading, false);
  }
});

test('the button is freed even when the page fails', async () => {
  const { button, rescreen } = openPage(started(1), () => { throw new Error('broken'); });
  await assert.rejects(rescreen(), /broken/);
  assert.equal(button.loading, false);
});

test('screening everyone counts only this run, including applicants who had an old result', async () => {
  const before = [applicant('1', 'old'), applicant('2', 'old'), applicant('3', null)];
  const poll = (n) => online([applicant('1', n > 1 ? 'new' : 'old'), applicant('2', 'old'), applicant('3', n > 2 ? 'new' : null)]);
  const { page, seen, node } = openPage(started(2), poll, before);
  await page.screenAll();
  assert.deepEqual(seen.toasts, [['success', 'screen.finishedCount']]);
  assert.equal(seen.polls, 3);
  assert.equal(page.hr.screeningJobs.size, 0);
  assert.ok(node.hidden && seen.reloaded);
});

test('screening everyone is never a success when some, or an unknown number, were not scored', async () => {
  const cases = [
    [started(2), () => online([applicant('1', 'new'), applicant('2', 'old')]), ['error', 'screen.timeout']],
    [{ ok: true, status: 200, data: { ok: true } }, null, ['error', 'screen.error']],
    [{ ok: true, status: 200, data: { started: true, total: 0 } }, null, ['info', 'screen.nothing']],
  ];
  for (const [answer, poll, toast] of cases) {
    const { page, seen, node } = openPage(answer, poll);
    await page.screenAll();
    assert.deepEqual(seen.toasts, [toast]);
    assert.equal(page.hr.screeningJobs.size, 0);
    assert.ok(node.hidden);
  }
});

test('after signing out, screening everyone leaves nothing locked and says nothing', async () => {
  const { page, seen } = openPage(started(1), () => ({ ok: false, status: 403, list: [] }));
  await page.screenAll();
  assert.deepEqual(seen.toasts, []);
  assert.equal(page.hr.screeningJobs.size, 0);
});
