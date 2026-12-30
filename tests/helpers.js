// Loads the exported workflows and runs their Code nodes outside n8n, with small stand-ins for n8n's own variables.

const fs = require('node:fs');
const path = require('node:path');

const FOLDER = path.join(__dirname, '..', 'workflows');
const files = fs.readdirSync(FOLDER).filter((name) => name.endsWith('.json')).sort();
const workflows = files.map((file) => ({ file, ...JSON.parse(fs.readFileSync(path.join(FOLDER, file), 'utf8')) }));

// The workflow whose file name starts with this number.
function workflow(number) {
  return workflows.find(({ file }) => file.startsWith(number + '-'));
}

// The node with this name.
function node(number, name) {
  return workflow(number).nodes.find((item) => item.name === name);
}

// Items in the shape n8n gives a Code node.
function access(items) {
  return { all: () => items, first: () => items[0], item: items[0] };
}

// Items of other nodes by name, for $('Name').
function otherNodes(others) {
  return (key) => {
    if (!others[key]) throw new Error('This test has no items for the node ' + key);
    return access(others[key]);
  };
}

// The value of an expression such as ={{ $json.name }}, for one item.
function runExpression(text, { json = {}, others = {} } = {}) {
  return new Function('$json', '$', `return (${text.match(/^=\{\{([\s\S]*)\}\}$/)[1]});`)(json, otherNodes(others));
}

// Runs a Code node. input = its items, others = the items of other nodes by name, env = the server settings.
async function runCode(number, name, { input = [], others = {}, env = {}, file = Buffer.alloc(0) } = {}) {
  const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
  const run = new AsyncFunction('$input', '$', '$env', '$now', '$execution', node(number, name).parameters.jsCode);
  const now = { toFormat: () => '1 January 2027', year: 2027, month: 1 };
  return run.call({ helpers: { getBinaryDataBuffer: async () => file } }, access(input), otherNodes(others), env, now, { id: '7' });
}

module.exports = { files, workflows, workflow, node, runCode, runExpression };
