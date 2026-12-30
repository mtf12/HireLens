// Starts a private copy of the backend in a temporary folder: Postgres, the Supabase stand-in and n8n with the exported workflows.
// The AI and Gmail nodes are replaced, so nothing leaves this computer and no key is needed.

const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startSupabase } = require('./supabase.js');

const ROOT = path.join(__dirname, '..', '..');
const PORTS = { postgres: 5799, supabase: 5798, n8n: 5794, broker: 5795 };
const HR_KEY = 'tester:local-test-only';
const SERVICE_KEY = 'local-service-key';

// What the AI would answer. A CV with the words FAIL SCORING makes the scoring stop with an error, and one with IMPOSSIBLE ANSWER gets more items met than there are.
const FAKE_AI = {
  'Extract CV Fields': `const { text } = $('Extract from File').first().json;
return [{ json: { output: { is_cv: /experience/i.test(text), full_name: 'Test Person', email: 'test@example.com' } } }];`,
  'Score Candidate': `const { cv_text, requirements } = $input.first().json;
if (cv_text.includes('FAIL SCORING')) throw new Error('The test asked for a failed scoring');
const mustHaves = requirements.split('\\n').filter((line) => /^\\W*must have:/i.test(line)).map(() => 'met').join(', ') || 'none';
return [{ json: { output: { min_years_required: 2, relevant_years: 3, months_since_relevant_work: 0, required_total: 2, required_met: cv_text.includes('IMPOSSIBLE ANSWER') ? 3 : 2, required_partial: 0, preferred_total: 0, preferred_met: 0, must_have_results: mustHaves, reason: 'Test answer' } } }];`,
};

const run = (command, args, env = process.env) => execFileSync(command, args, { env, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Repeats a check until it returns something true, or gives up.
async function until(check, seconds) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await wait(300)) {
    const result = await Promise.resolve().then(check).catch(() => false);
    if (result) return result;
  }
  return false;
}

// The workflow with test versions of the nodes that would call Groq or Gmail, and a short pause between applicants.
function testVersion(flow) {
  for (const node of flow.nodes) {
    if (node.type.endsWith('.informationExtractor')) Object.assign(node, { type: 'n8n-nodes-base.code', typeVersion: 2, parameters: { jsCode: FAKE_AI[node.name] } });
    if (node.type.endsWith('.gmail')) {
      const { sendTo, subject } = node.parameters;
      Object.assign(node, {
        type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2, credentials: undefined, webhookId: undefined,
        parameters: { method: 'POST', url: `http://127.0.0.1:${PORTS.supabase}/test-email`, sendBody: true, bodyParameters: { parameters: [{ name: 'to', value: sendTo }, { name: 'subject', value: subject }] }, options: {} },
      });
    }
    if (node.type.endsWith('.wait')) node.parameters.amount = 2;
  }
  flow.nodes = flow.nodes.filter((node) => !node.type.includes('.lmChat'));
  flow.connections = Object.fromEntries(Object.entries(flow.connections).filter(([, outputs]) => outputs.main));
  return flow;
}

// Starts an empty temporary Postgres with the parts of Supabase the SQL files expect; stop() deletes it.
async function startDatabase() {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'hirelens-'));
  const pgBin = process.env.PG_BIN ? process.env.PG_BIN + '/' : '';
  const data = path.join(folder, 'postgres');
  const running = [];
  const stop = async () => {
    for (const end of running.reverse()) await end();
    fs.rmSync(folder, { recursive: true, force: true });
  };
  try {
    run(pgBin + 'initdb', ['-D', data, '-U', 'postgres', '-A', 'trust']);
    run(pgBin + 'pg_ctl', ['-D', data, '-w', '-l', path.join(folder, 'postgres.log'), '-o', `-p ${PORTS.postgres} -k "" -c listen_addresses=127.0.0.1`, 'start']);
    running.push(() => run(pgBin + 'pg_ctl', ['-D', data, '-m', 'immediate', 'stop']));
    const n8nFolder = path.join(run('npm', ['root', '-g']).trim(), 'n8n');
    const { Pool } = require(require.resolve('pg', { paths: [n8nFolder] }));
    const pool = new Pool({ host: '127.0.0.1', port: PORTS.postgres, user: 'postgres', database: 'postgres' });
    pool.on('error', () => {});
    running.push(() => pool.end());
    await pool.query(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
      alter default privileges in schema public grant all on functions to anon, authenticated, service_role;`);
    return { folder, pool, stop, sql: async (text, values) => (await pool.query(text, values)).rows };
  } catch (error) {
    await stop();
    throw error;
  }
}

// Starts everything. mode is the value of HIRELENS_MODE; stop() ends the processes and deletes the folder.
async function startBackend(mode) {
  const { folder, pool, sql, stop: stopDatabase } = await startDatabase();
  const running = [stopDatabase];
  const stop = async () => { for (const end of running.reverse()) await end(); };

  try {
    const migrations = fs.readdirSync(path.join(ROOT, 'database', 'migrations')).sort().map((file) => 'migrations/' + file);
    for (const file of ['schema.sql', ...migrations, 'eval_cases.sql']) await pool.query(fs.readFileSync(path.join(ROOT, 'database', file), 'utf8'));

    const supabase = await startSupabase({ pool, port: PORTS.supabase, serviceKey: SERVICE_KEY });
    running.push(() => supabase.close());

    const env = {
      PATH: process.env.PATH, HOME: folder, N8N_USER_FOLDER: folder, N8N_PORT: PORTS.n8n, N8N_LISTEN_ADDRESS: '127.0.0.1', N8N_RUNNERS_BROKER_PORT: PORTS.broker,
      N8N_DIAGNOSTICS_ENABLED: 'false', N8N_VERSION_NOTIFICATIONS_ENABLED: 'false', N8N_BLOCK_ENV_ACCESS_IN_NODE: 'false', N8N_FORMDATA_FILE_SIZE_MAX: '5',
      HIRELENS_SUPABASE_URL: `http://127.0.0.1:${PORTS.supabase}`, HIRELENS_ALERT_EMAIL: 'alerts@example.com', HIRELENS_MODE: mode,
    };
    const flows = path.join(folder, 'workflows');
    fs.mkdirSync(flows);
    const files = fs.readdirSync(path.join(ROOT, 'workflows'));
    const exported = files.map((file) => testVersion(JSON.parse(fs.readFileSync(path.join(ROOT, 'workflows', file), 'utf8'))));
    exported.forEach((flow, i) => fs.writeFileSync(path.join(flows, files[i]), JSON.stringify(flow)));
    const credential = (type) => exported.flatMap(({ nodes }) => nodes).find((node) => node.credentials && node.credentials[type]).credentials[type];
    const credentials = [
      { ...credential('supabaseApi'), type: 'supabaseApi', data: { host: env.HIRELENS_SUPABASE_URL, serviceRole: SERVICE_KEY } },
      { ...credential('httpHeaderAuth'), type: 'httpHeaderAuth', data: { name: 'x-hr-key', value: HR_KEY } },
    ];
    fs.writeFileSync(path.join(folder, 'credentials.json'), JSON.stringify(credentials));
    run('n8n', ['import:credentials', '--input=' + path.join(folder, 'credentials.json')], env);
    run('n8n', ['import:workflow', '--separate', '--input=' + flows], env);
    for (const { id } of exported) run('n8n', ['publish:workflow', '--id=' + id], env);

    const log = fs.openSync(path.join(folder, 'n8n.log'), 'w');
    const n8n = spawn('n8n', ['start'], { env, stdio: ['ignore', log, log] });
    const ended = new Promise((resolve) => n8n.on('exit', resolve));
    running.push(() => { n8n.kill(); return ended; });
    const base = `http://127.0.0.1:${PORTS.n8n}/webhook`;
    if (!(await until(async () => (await fetch(base + '/jobs')).ok, 120))) throw new Error('n8n did not start:\n' + fs.readFileSync(path.join(folder, 'n8n.log'), 'utf8').slice(-2000));

    return { base, supabase, stop, sql };
  } catch (error) {
    await stop();
    throw error;
  }
}

module.exports = { startBackend, startDatabase, until, HR_KEY };
