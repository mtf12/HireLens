// Tests for api(): every failed request must come back as a failure, so a page never says "saved" when nothing was.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const CODE = fs.readFileSync(path.join(__dirname, '..', 'js', 'core', 'api.js'), 'utf8');

// Calls api() with a stand-in for the browser's fetch.
async function call(fetch) {
  const page = vm.createContext({ window: { CV_CONFIG: { API_BASE: 'http://localhost/webhook' } }, fetch });
  vm.runInContext(CODE, page);
  const { ok, status, data } = await page.api('/jobs');
  return { ok, status, data };
}

test('a JSON answer is a success', async () => {
  assert.deepEqual(await call(async () => new Response('[1]')), { ok: true, status: 200, data: [1] });
});

test('an empty 200 answer means the workflow failed', async () => {
  assert.deepEqual(await call(async () => new Response('')), { ok: false, status: 0, data: null });
});

test('an error keeps its status and message', async () => {
  const answer = () => new Response('{"error":"demo_read_only"}', { status: 409 });
  assert.deepEqual(await call(async () => answer()), { ok: false, status: 409, data: { error: 'demo_read_only' } });
});

test('no connection is status 0', async () => {
  assert.deepEqual(await call(async () => { throw new TypeError('offline'); }), { ok: false, status: 0, data: null });
});
