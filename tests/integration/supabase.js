// A small local stand-in for Supabase: the REST and Storage requests the workflows make, on a real Postgres, plus an inbox for emails.
// It is not a full copy of Supabase. A request it doesn't know gets an error, so a new kind of request must be added here.

const http = require('node:http');
const crypto = require('node:crypto');

const LINKS = { screenings: 'candidate_id', jobs: 'job_id' };
const OPERATORS = { eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=' };
const WORDS = { null: 'null', true: 'true', false: 'false' };
const ERROR_CODES = { 23505: 409, 42501: 401 };

// A table or column name that is safe inside SQL.
function name(text) {
  if (!/^[a-z_][a-z0-9_]*$/.test(text)) throw new Error('Unknown name: ' + text);
  return `"${text}"`;
}

// One filter, such as status=eq.open, as SQL. Its value is added to values.
function condition(column, filter, values) {
  const [, not, operator, value] = filter.match(/^(not\.)?([a-z]+)\.(.*)$/s) || [];
  const no = not ? 'not ' : '';
  if (operator === 'is') return `t.${name(column)} is ${no}${WORDS[value]}`;
  if (!OPERATORS[operator]) throw new Error('Unknown filter: ' + filter);
  values.push(value);
  return `${no}t.${name(column)} ${OPERATORS[operator]} $${values.length}`;
}

// One selected column. Related rows and application_count are written as id,screenings(score).
function selected(part) {
  const [, table, columns] = part.match(/^([a-z_]+)\((.*)\)$/) || [];
  if (part === '*') return 't.*';
  if (part === 'application_count') return 'public.application_count(t) as application_count';
  if (!table) return 't.' + name(part);
  const inner = `select ${columns.split(',').map(name).join(',')} from ${name(table)} r`;
  if (table === 'jobs') return `(select row_to_json(x) from (${inner} where r.id = t.${LINKS.jobs}) x) as jobs`;
  return `coalesce((select json_agg(x) from (${inner} where r.${LINKS[table]} = t.id) x), '[]') as ${name(table)}`;
}

// The parts of a query from the address.
function readQuery(params) {
  const query = { values: [], where: [], columns: 't.*', order: '', limit: '' };
  for (const [key, value] of params) {
    if (key === 'select') query.columns = value.match(/\*|[a-z_]+(\([^)]*\))?/g).map(selected).join(', ');
    else if (key === 'order') query.order = ' order by ' + value.split(',').map((part) => `t.${name(part.split('.')[0])}${part.includes('.desc') ? ' desc' : ''}`).join(', ');
    else if (key === 'limit') query.limit = ' limit ' + Number(value);
    else if (key === 'and' || key === 'or') query.where.push('(' + value.slice(1, -1).split(',').map((part) => condition(part.split('.')[0], part.slice(part.indexOf('.') + 1), query.values)).join(` ${key} `) + ')');
    else if (key === 'screenings' && value === 'is.null') query.where.push('not exists (select 1 from screenings s where s.candidate_id = t.id)');
    else if (!['offset', 'on_conflict', 'columns'].includes(key)) query.where.push(condition(key, value, query.values));
  }
  query.filter = query.where.length ? ' where ' + query.where.join(' and ') : '';
  return query;
}

const cell = (value) => (value !== null && typeof value === 'object' ? JSON.stringify(value) : value);

// Runs one REST request on a table.
async function tableRequest(db, method, table, params, body) {
  const query = readQuery(params);
  if (method === 'GET') return (await db.query(`select ${query.columns} from ${name(table)} t${query.filter}${query.order}${query.limit}`, query.values)).rows;
  if (method === 'DELETE') return (await db.query(`delete from ${name(table)} t${query.filter} returning t.*`, query.values)).rows;
  if (method === 'PATCH') {
    const keys = Object.keys(body);
    const changes = keys.map((key, i) => `${name(key)} = $${query.values.length + i + 1}`).join(', ');
    return (await db.query(`update ${name(table)} t set ${changes}${query.filter} returning t.*`, [...query.values, ...keys.map((key) => cell(body[key]))])).rows;
  }
  const saved = [];
  for (const row of [body].flat()) {
    const keys = Object.keys(row);
    const target = params.get('on_conflict');
    const conflict = target ? ` on conflict (${target.split(',').map(name).join(',')}) do update set ${keys.map((key) => `${name(key)} = excluded.${name(key)}`).join(', ')}` : '';
    saved.push((await db.query(`insert into ${name(table)} (${keys.map(name).join(',')}) values (${keys.map((_, i) => '$' + (i + 1)).join(',')})${conflict} returning *`, keys.map((key) => cell(row[key])))).rows[0]);
  }
  return saved;
}

// Runs a database function.
async function functionRequest(db, call, body) {
  const keys = Object.keys(body);
  const args = keys.map((key, i) => `${name(key)} => $${i + 1}`).join(', ');
  return (await db.query(`select public.${name(call)}(${args}) as result`, keys.map((key) => body[key]))).rows[0].result;
}

// Starts the stand-in. files holds the uploads and emails the messages, so the tests can look at both.
function startSupabase({ pool, port, serviceKey }) {
  const files = new Map();
  const emails = [];
  const sign = (file, exp) => crypto.createHmac('sha256', serviceKey).update(file + exp).digest('hex');

  async function storageRequest(req, url, body) {
    const file = decodeURIComponent(url.pathname.replace(/^\/storage\/v1\/object\/(sign\/)?/, ''));
    const exp = url.searchParams.get('exp');
    if (url.pathname.includes('/object/sign/')) {
      if (!files.has(file)) return [400, { message: 'Object not found' }];
      if (req.method === 'GET') return exp > Date.now() && url.searchParams.get('token') === sign(file, exp) ? [200, files.get(file)] : [400, { message: 'expired' }];
      const end = Date.now() + JSON.parse(body).expiresIn * 1000;
      return [200, { signedURL: `/object/sign/${file}?exp=${end}&token=${sign(file, end)}` }];
    }
    if (req.method === 'DELETE') return [files.delete(file) ? 200 : 400, {}];
    files.set(file, body);
    return [200, { Key: file }];
  }

  async function databaseRequest(req, url, body) {
    const [, call, table] = url.pathname.match(/^\/rest\/v1\/(?:rpc\/([a-z_]+)|([a-z_]+))$/) || [];
    const data = body.length ? JSON.parse(body) : {};
    const db = await pool.connect();
    try {
      await db.query('begin');
      await db.query('set local role ' + (req.headers.authorization === 'Bearer ' + serviceKey ? 'service_role' : 'anon'));
      const result = call ? await functionRequest(db, call, data) : await tableRequest(db, req.method, table, url.searchParams, data);
      await db.query('commit');
      return [req.method === 'POST' && table ? 201 : 200, result];
    } catch (error) {
      await db.query('rollback');
      throw error;
    } finally {
      db.release();
    }
  }

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const url = new URL(req.url, 'http://localhost');
    let answer;
    try {
      if (url.pathname === '/test-email') answer = [200, { sent: emails.push(JSON.parse(body)) }];
      else if (url.pathname.startsWith('/storage/')) answer = await storageRequest(req, url, body);
      else answer = await databaseRequest(req, url, body);
    } catch (error) {
      answer = [ERROR_CODES[error.code] || 400, { code: error.code, message: error.message }];
    }
    res.writeHead(answer[0], { 'content-type': Buffer.isBuffer(answer[1]) ? 'application/pdf' : 'application/json' });
    res.end(Buffer.isBuffer(answer[1]) ? answer[1] : JSON.stringify(answer[1]));
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ files, emails, close: () => server.close() })));
}

module.exports = { startSupabase };
