// Checks database/migrations/2026-12-30-screening-state.sql on a database with older results, run twice and then rolled back.
// Run: node --test tests/integration/migration.js

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startDatabase } = require('./setup.js');

const FOLDER = path.join(__dirname, '..', '..', 'database');
const NAME = '2026-12-30-screening-state.sql';
const read = (file) => fs.readFileSync(path.join(FOLDER, file), 'utf8');

test('the migration keeps old results, can run twice, and can be undone', async () => {
  const database = await startDatabase();
  try {
    const { sql } = database;
    const older = fs.readdirSync(path.join(FOLDER, 'migrations')).sort().filter((file) => file < NAME).map((file) => 'migrations/' + file);
    for (const file of ['schema.sql', ...older]) await sql(read(file));
    // The table of workflow 7 as it was in the version before.
    await sql('create table eval_runs (id int, not_scored jsonb)');
    const shape = () => sql(`select table_name || '.' || column_name || ' ' || data_type as item from information_schema.columns where table_schema = 'public'
      union all select 'function ' || proname from pg_proc where pronamespace = 'public'::regnamespace
      union all select 'trigger ' || tgname from pg_trigger where not tgisinternal order by 1`);
    const before = await shape();
    const [{ id: job }] = await sql("insert into jobs (title, requirements) values ('Tester', 'Must have: SQL') returning id");
    for (const [person, text] of [['short', 'x'.repeat(15000) + ' '], ['long', 'x'.repeat(15001)]]) {
      const [{ id }] = await sql("insert into candidates (job_id, full_name, email, phone, cv_text, stage) values ($1, $2, $2, '1', $3, 'offer') returning id", [job, person, text]);
      await sql("insert into screenings (job_id, candidate_id, status, score, reason) values ($1, $2, 'Accepted', 80, 'Old result')", [job, id]);
    }
    const results = () => sql('select c.full_name, c.stage, s.status, s.score, s.reason from screenings s join candidates c on c.id = s.candidate_id order by 1');
    const old = await results();

    for (let i = 0; i < 2; i += 1) await sql(read('migrations/' + NAME));
    assert.deepEqual(await results(), old);
    const state = () => sql('select c.full_name, s.cv_truncated, public.outdated(s) as outdated, public.needs_screening(c) as waiting from screenings s join candidates c on c.id = s.candidate_id order by 1');
    assert.deepEqual(await state(), [{ full_name: 'long', cv_truncated: true, outdated: false, waiting: false }, { full_name: 'short', cv_truncated: false, outdated: false, waiting: false }]);
    await sql("update jobs set requirements = 'Must have: Python'");
    assert.ok((await state()).every(({ outdated, waiting }) => outdated && waiting));
    assert.equal((await sql('select * from screening_history')).length, 0);
    await sql('update screenings set score = 80');
    assert.equal((await sql('select * from screening_history')).length, 2);
    for (const role of ['anon', 'authenticated']) {
      const [{ allowed }] = await sql(`select has_table_privilege('${role}', 'screening_history', 'select') or has_function_privilege('${role}', 'needs_screening(candidates)', 'execute') as allowed`);
      assert.equal(allowed, false, role);
    }

    await sql(read('rollback/' + NAME));
    assert.deepEqual(await shape(), before);
    assert.deepEqual(await results(), old);
  } finally {
    await database.stop();
  }
});
