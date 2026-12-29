// Checks every exported workflow file: complete, portable, and without personal or project values.

const test = require('node:test');
const assert = require('node:assert/strict');
const { files, workflows, node } = require('./helpers.js');

const ids = new Set(workflows.map(({ id }) => id));

test('all ten workflows, 0 to 9, are here', () => {
  assert.deepEqual(files.map((name) => name[0]), [...'0123456789']);
  assert.equal(ids.size, 10);
});

for (const flow of workflows) {
  const names = new Set(flow.nodes.map(({ name }) => name));
  const text = JSON.stringify(flow);

  test(`${flow.file}: node names are unique and every connection leads to a node`, () => {
    assert.equal(names.size, flow.nodes.length);
    for (const [from, outputs] of Object.entries(flow.connections)) {
      assert.ok(names.has(from), from);
      for (const target of Object.values(outputs).flat(2)) if (target) assert.ok(names.has(target.node), target.node);
    }
  });

  test(`${flow.file}: every node named in an expression or in code exists`, () => {
    for (const [, name] of text.matchAll(/\$\('([^']+)'\)/g)) assert.ok(names.has(name), name);
  });

  test(`${flow.file}: the workflows it calls are in this folder`, () => {
    if (flow.settings.errorWorkflow) assert.ok(ids.has(flow.settings.errorWorkflow));
    for (const { type, parameters } of flow.nodes) if (type.endsWith('.executeWorkflow')) assert.ok(ids.has(parameters.workflowId.value));
  });

  test(`${flow.file}: no project address, email address or key is written in it`, () => {
    assert.doesNotMatch(text, /https?:\/\/[a-z0-9-]+\.supabase\.co|ngrok|gsk_[A-Za-z0-9]|eyJ[A-Za-z0-9_-]{20}/);
    const emails = [...text.matchAll(/[\w.+-]+@([\w-]+\.)+[a-z]{2,}/gi)].map(([email]) => email).filter((email) => !email.endsWith('example.com'));
    assert.deepEqual(emails, []);
  });
}

test('only the three applicant endpoints work without the HR key', () => {
  const open = workflows.flatMap(({ nodes }) => nodes)
    .filter(({ type, parameters }) => type.endsWith('.webhook') && parameters.authentication !== 'headerAuth')
    .map(({ parameters }) => (parameters.httpMethod || 'GET') + ' ' + parameters.path);
  assert.deepEqual(open.sort(), ['GET jobs', 'POST parse-cv', 'POST submit-application']);
});

test('uploads are not kept in the n8n run history', () => {
  for (const number of [1, 2]) {
    const { settings } = workflows[number];
    assert.deepEqual([settings.saveDataSuccessExecution, settings.saveDataErrorExecution], ['none', 'none']);
  }
});

test('the demo is on unless the server says private, wherever applicants are read or changed', () => {
  const guarded = [[4, 'Get Candidates'], [5, 'Get Candidates'], [5, 'Find CV'], [9, 'Get Previous Candidate'], [9, 'Update Candidate']];
  for (const [number, name] of guarded) {
    assert.match(JSON.stringify(node(number, name).parameters), /is_demo.*HIRELENS_MODE === 'private' \? 'not\.is\.null' : 'is\.true'/, name);
  }
});
