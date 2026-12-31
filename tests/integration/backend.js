// End-to-end checks of the real workflows in a private n8n, in demo and in private mode. See docs/TESTING.md.
// Run: node --test tests/integration/backend.js

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { startBackend, until, HR_KEY } = require('./setup.js');

const NOBODY = '00000000-0000-4000-8000-000000000000';
const SAMPLE_CV = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'assets', 'sample-cv.pdf'));
const LOCK = "select holder, ends_at from request_limits where key = 'screening:running'";

// A small valid PDF with this text; no text gives a page like a scan.
function makePdf(text) {
  // Short lines in small print, because text outside the page is not read.
  const lines = (text.match(/.{1,100}/g) || []).map((line) => `(${line}) Tj T*`);
  const content = text ? `BT /F1 4 Tf 4 TL 50 780 Td ${lines.join(' ')} ET` : '';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let pdf = '%PDF-1.4\n';
  const starts = objects.map((object, i) => { const start = pdf.length; pdf += `${i + 1} 0 obj\n${object}\nendobj\n`; return start; });
  const table = starts.map((start) => String(start).padStart(10, '0') + ' 00000 n \n').join('');
  return Buffer.from(`${pdf}xref\n0 6\n0000000000 65535 f \n${table}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF`);
}

for (const mode of ['demo', 'private']) {
  describe(`${mode} mode`, () => {
    let backend;
    let job;
    let clients = 0;

    before(async () => {
      backend = await startBackend(mode);
      job = await addJob('Data Analyst');
    });
    after(() => backend && backend.stop());

    // Adds a position, open unless told otherwise.
    async function addJob(title, status = 'open', deadline = null) {
      const text = 'insert into jobs (title, requirements, status, deadline) values ($1, $2, $3, $4) returning id';
      return (await backend.sql(text, [title, 'At least 2 years of experience\nMust have: SQL', status, deadline]))[0].id;
    }

    // Adds an applicant directly to the database, with a stored CV.
    async function addApplicant(jobId, person, isDemo, cvText = 'Experience: SQL') {
      const file = `cvs/${person}.pdf`;
      backend.supabase.files.set(file, SAMPLE_CV);
      const text = "insert into candidates (job_id, full_name, email, phone, cv_text, cv_path, is_demo) values ($1, $2, $3, '1', $4, $5, $6) returning id, cv_path";
      return (await backend.sql(text, [jobId, person, `${person}@example.com`, cvText, file, isDemo]))[0];
    }

    async function request(address, options = {}) {
      const res = await fetch(backend.base + address, options);
      const text = await res.text();
      try { return { status: res.status, data: JSON.parse(text) }; } catch { return { status: res.status, data: text }; }
    }
    const hrGet = (address) => request(address, { headers: { 'x-hr-key': HR_KEY } });
    const hrPost = (address, body) => request(address, { method: 'POST', headers: { 'x-hr-key': HR_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });

    // Sends a form with a CV. Every call counts as another client, unless client is given.
    function sendCv(address, cv, fields = {}, { type = 'application/pdf', client = `client-${clients += 1}` } = {}) {
      const form = new FormData();
      if (cv) form.append('cv', new File([cv], 'cv.pdf', { type }));
      for (const [key, value] of Object.entries(fields)) form.append(key, value);
      return request(address, { method: 'POST', headers: { 'x-forwarded-for': client }, body: form });
    }
    const applicant = (changes = {}) => ({ job_id: job, full_name: 'Test Person', email: 'Test.Person@Example.com', phone: '+971 50 000 0000', years_experience: '3,5', ...changes });
    const count = async (table, where = 'true') => Number((await backend.sql(`select count(*) from ${table} where ${where}`))[0].count);
    const lockFree = () => until(async () => (await backend.sql(LOCK)).length === 0, 60);

    test('visitors never see a draft position, and HR endpoints need the key', async () => {
      await addJob('Draft', 'draft');
      await addJob('Expired', 'open', '2020-01-01');
      assert.deepEqual((await request('/jobs')).data.map(({ title }) => title).sort(), ['Data Analyst', 'Expired']);
      assert.equal((await hrGet('/hr-jobs')).data.length, 3);
      for (const address of ['/hr-jobs', '/candidates?job_id=' + job, '/cv-link?path=x']) assert.equal((await request(address)).status, 403);
    });

    test('bad files are refused before the AI, and a CV is read', async () => {
      const cases = [['hello', 400, 'not_pdf'], ['%PDF-1.4 broken', 422, 'no_text'], [makePdf(''), 422, 'no_text'], [makePdf('Invoice for office chairs'), 422, 'not_cv'], [null, 400, 'not_pdf']];
      for (const [cv, status, error] of cases) {
        const answer = await sendCv('/parse-cv', cv);
        assert.deepEqual([answer.status, answer.data.error], [status, error]);
      }
      assert.equal((await sendCv('/parse-cv', Buffer.concat([SAMPLE_CV, Buffer.alloc(6 * 1024 * 1024)]))).status, 413);
      const read = await sendCv('/parse-cv', SAMPLE_CV);
      assert.deepEqual([read.status, read.data.is_cv, read.data.cv_truncated], [200, true, false]);
      const long = await sendCv('/parse-cv', makePdf('Experience with SQL. '.repeat(800)));
      assert.deepEqual([long.status, long.data.cv_truncated], [200, true]);
    });

    test('one client can read 10 CVs an hour', async () => {
      const answers = [];
      for (let i = 0; i < 11; i += 1) answers.push((await sendCv('/parse-cv', SAMPLE_CV, {}, { client: 'busy-client' })).status);
      assert.deepEqual(answers, [...Array(10).fill(200), 429]);
    });

    test('wrong applications are refused and leave nothing behind', async () => {
      for (const changes of [{ full_name: '' }, { email: 'a@b' }, { job_id: '1' }, { linkedin_url: 'javascript:alert(1)' }]) {
        const answer = await sendCv('/submit-application', SAMPLE_CV, applicant(changes));
        assert.deepEqual([answer.status, answer.data.fields], [400, Object.keys(changes)]);
      }
      assert.equal((await sendCv('/submit-application', makePdf(''), applicant())).data.error, 'no_text');
      const expired = (await backend.sql("select id from jobs where title = 'Expired'"))[0].id;
      for (const id of [NOBODY, expired]) assert.equal((await sendCv('/submit-application', SAMPLE_CV, applicant({ job_id: id }))).data.error, 'job_not_open');
      assert.equal(await count('candidates'), 0);
      assert.equal(backend.supabase.files.size, 0);
    });

    if (mode === 'demo') {
      test('an application is answered but never stored', async () => {
        const answer = await sendCv('/submit-application', SAMPLE_CV, applicant());
        assert.deepEqual([answer.status, answer.data], [200, { ok: true, demo: true }]);
        assert.equal(await count('candidates'), 0);
        assert.equal(backend.supabase.files.size, 0);
      });

      test('an applicant not marked as demo cannot be seen, screened, changed or opened', async () => {
        const real = await addApplicant(job, 'not-marked', false);
        assert.ok(!JSON.stringify((await hrGet('/candidates?job_id=' + job)).data).includes(real.id));
        assert.deepEqual((await hrPost('/screen', { job_id: job, candidate_id: real.id })).data, { started: true, total: 0 });
        assert.equal((await hrPost('/candidate-stage', { candidate_id: real.id, stage: 'hired' })).status, 404);
        assert.equal((await hrGet('/cv-link?path=' + real.cv_path)).status, 404);
      });

      test('positions and typed notes are read-only, and a stage change sends no email', async () => {
        const { id } = await addApplicant(job, 'fictional', true);
        for (const [address, body] of [['/jobs', { title: 'Spam', requirements: 'x' }], ['/job-update', { job_id: job, fields: { title: 'Spam' } }], ['/candidate-stage', { candidate_id: id, hr_notes: 'typed' }]]) {
          assert.equal((await hrPost(address, body)).data.error, 'demo_read_only', address);
        }
        assert.equal((await hrPost('/candidate-stage', { candidate_id: id, stage: 'interview', stage_reason: 'typed' })).status, 200);
        assert.deepEqual(await backend.sql('select stage, stage_reason from candidates where id = $1', [id]), [{ stage: 'interview', stage_reason: null }]);
        assert.equal((await hrPost('/candidate-stage', { candidate_id: id, interview_at: '2020-01-01T10:00:00Z' })).data.error, 'invalid_request');
        assert.equal((await hrPost('/candidate-stage', { candidate_id: id, interview_at: '2099-01-01T10:00:00Z', interviewer: 'typed' })).status, 200);
        assert.equal((await backend.sql('select interviewer from candidates where id = $1', [id]))[0].interviewer, null);
        await new Promise((resolve) => setTimeout(resolve, 2000));
        assert.ok(!backend.supabase.emails.some(({ to }) => to === 'fictional@example.com'));
      });
    } else {
      test('an application is saved once, whatever the letter case of the email', async () => {
        assert.deepEqual((await sendCv('/submit-application', SAMPLE_CV, applicant())).data, { ok: true });
        assert.deepEqual(await backend.sql('select email, years_experience, is_demo from candidates'), [{ email: 'test.person@example.com', years_experience: '3.5', is_demo: false }]);
        const again = await sendCv('/submit-application', SAMPLE_CV, applicant({ email: 'TEST.person@example.COM' }));
        assert.deepEqual([again.status, again.data.error], [409, 'already_applied']);
        assert.equal(backend.supabase.files.size, 1);
      });

      test('when saving fails, the uploaded file is removed and the error is logged', async () => {
        await backend.sql("alter table candidates add constraint refuse check (phone <> '555')");
        const answer = await sendCv('/submit-application', SAMPLE_CV, applicant({ email: 'other@example.com', phone: '555' }));
        await backend.sql('alter table candidates drop constraint refuse');
        assert.equal(answer.data.error, 'save_failed');
        assert.equal(backend.supabase.files.size, 1);
        assert.ok(await until(() => count('workflow_errors', "workflow_name = '2-submit-application'"), 20));
      });

      test('a new interview cannot silently reuse a previous appointment', async () => {
        const { id } = await addApplicant(job, 'returning', false);
        await backend.sql("update candidates set interview_at = '2020-01-01', meeting_link = 'https://example.com/old' where id = $1", [id]);
        const move = { candidate_id: id, stage: 'interview' };
        assert.equal((await hrPost('/candidate-stage', move)).status, 400);
        const sent = () => backend.supabase.emails.filter(({ to }) => to === 'returning@example.com');
        assert.equal(sent().length, 0);
        const fresh = { ...move, interview_at: '2099-01-01T10:00:00Z', interview_type: 'technical' };
        const saved = await hrPost('/candidate-stage', fresh);
        assert.equal(saved.status, 200);
        assert.equal(saved.data.candidate.meeting_link, null);
        assert.ok(await until(() => sent().length, 20));
        assert.equal(sent().length, 1);
      });

      test('a past interview can be corrected without a new invitation, but not moved to another past time', async () => {
        const { id } = await addApplicant(job, 'interviewed', false);
        await backend.sql("update candidates set stage = 'interview', interview_at = '2020-01-01 10:00:00.123456+00', interview_type = 'hr', meeting_link = 'https://example.com/room', interview_notes = 'Good', stage_changed_at = '2019-12-30' where id = $1", [id]);
        const change = (fields) => hrPost('/candidate-stage', { candidate_id: id, ...fields });
        const saved = async () => (await backend.sql('select * from candidates where id = $1', [id]))[0];
        const before = await saved();
        assert.equal((await change({ interviewer: 'Mona' })).status, 200);
        assert.deepEqual(await saved(), { ...before, interviewer: 'Mona' });
        assert.equal((await change({ interview_at: '2020-01-01T14:00:00.123+04:00', interviewer: 'Omar' })).status, 200);
        for (const fields of [{ interview_at: '2020-01-02T10:00:00Z' }, { stage: 'interview', interview_at: '2020-01-02T10:00:00Z' }, { interview_at: 'soon' }]) {
          const answer = await change({ ...fields, interviewer: 'Refused' });
          assert.deepEqual([answer.status, answer.data.error], [400, 'invalid_request']);
        }
        const after = await saved();
        assert.deepEqual([after.interviewer, after.meeting_link, after.interview_notes, after.interview_at.getTime()], ['Omar', before.meeting_link, 'Good', before.interview_at.getTime()]);
        await new Promise((resolve) => setTimeout(resolve, 2000));
        assert.ok(!backend.supabase.emails.some(({ to }) => to === 'interviewed@example.com'));
      });

      test('HR adds and edits a position, and a new stage emails the applicant once', async () => {
        const created = (await hrPost('/jobs', { title: 'New', requirements: 'SQL' })).data;
        assert.equal((await hrPost('/job-update', { job_id: created.id, fields: { department: 'Data' } })).data.job.department, 'Data');
        const { id } = await addApplicant(job, 'emailed', false);
        for (let i = 0; i < 2; i += 1) assert.equal((await hrPost('/candidate-stage', { candidate_id: id, stage: 'rejected' })).status, 200);
        const sent = () => backend.supabase.emails.filter(({ to }) => to === 'emailed@example.com');
        assert.ok(await until(() => sent().length, 20));
        await new Promise((resolve) => setTimeout(resolve, 2000));
        assert.equal(sent().length, 1);
      });
    }

    test('a batch is scored one by one, a second run is refused, and a failure or an impossible AI answer skips only that applicant', async () => {
      const batch = await addJob('Batch');
      for (const [person, text] of [['one', 'SQL'], ['two', 'FAIL SCORING'], ['three', 'SQL'], ['four', 'IMPOSSIBLE ANSWER']]) await addApplicant(batch, person, true, text);
      const { run, ...answer } = (await hrPost('/screen', { job_id: batch })).data;
      assert.deepEqual(answer, { started: true, total: 4 });
      assert.equal((await hrPost('/screen', { job_id: batch })).data.error, 'screening_busy');
      assert.ok(await lockFree());
      const list = (await hrGet('/candidates?job_id=' + batch)).data;
      assert.deepEqual(list.filter(({ screenings }) => screenings.length).map(({ full_name }) => full_name).sort(), ['one', 'three']);
      for (const { screenings } of list.filter(({ screenings }) => screenings.length)) assert.deepEqual([screenings[0].run_id, screenings[0].outdated, screenings[0].cv_truncated], [run, false, false]);
      assert.ok(await until(() => count('workflow_errors', "message like '2 of 4 applicants were not screened%'"), 20));
      assert.equal(await count('workflow_errors', "workflow_name = '4-screen-candidates' and node_name <> 'Report Unscored'"), 0);
    });

    test('screening again with the same outcome is saved as a new run, and the old result is kept', async () => {
      const again = await addJob('Again');
      const { id } = await addApplicant(again, 'again', true, 'SQL '.repeat(3750) + 'SQL');
      const screening = async () => (await hrGet('/candidates?job_id=' + again)).data[0].screenings[0];
      const runs = [];
      for (let i = 0; i < 2; i += 1) {
        const { total, run } = (await hrPost('/screen', { job_id: again, candidate_id: id })).data;
        assert.equal(total, 1);
        runs.push(run);
        assert.ok(await lockFree());
        assert.equal((await screening()).run_id, run);
      }
      assert.notEqual(runs[0], runs[1]);
      assert.equal((await screening()).cv_truncated, true);
      const history = await backend.sql('select result from screening_history where candidate_id = $1', [id]);
      assert.deepEqual(history.map(({ result }) => [result.run_id, result.score]), [[runs[0], (await screening()).score]]);
    });

    test('a result is outdated only while the title or requirements differ from the screened ones, and then it is screened again', async () => {
      const edited = await addJob('Edited');
      const { id } = await addApplicant(edited, 'edited', true);
      await backend.sql("update candidates set stage = 'interview' where id = $1", [id]);
      const screen = async () => { const { data } = await hrPost('/screen', { job_id: edited }); if (data.total) await lockFree(); return data.total; };
      // The demo refuses edits, so there the position is changed in the database.
      const edit = async (fields) => {
        if (mode === 'private') return assert.equal((await hrPost('/job-update', { job_id: edited, fields })).status, 200);
        const names = Object.keys(fields);
        return backend.sql(`update jobs set ${names.map((name, i) => `${name} = $${i + 2}`).join(', ')} where id = $1`, [edited, ...Object.values(fields)]);
      };
      const outdated = async () => (await hrGet('/candidates?job_id=' + edited)).data[0].screenings[0].outdated;
      assert.equal(await screen(), 1);
      await edit({ department: 'Data', salary_min: 5000, deadline: '2099-01-01', status: 'closed' });
      await edit({ requirements: 'At least 2 years of experience\r\nMust have: SQL\n' });
      assert.equal(await outdated(), false);
      assert.equal(await screen(), 0);
      await edit({ requirements: 'At least 2 years of experience\nMust have: Python' });
      assert.equal(await outdated(), true);
      await edit({ requirements: 'At least 2 years of experience\nMust have: SQL' });
      assert.equal(await outdated(), false);
      await edit({ title: 'Edited again' });
      assert.equal(await outdated(), true);
      assert.equal(await count('screenings', `job_id = '${edited}'`), 1);
      assert.equal(await screen(), 1);
      assert.equal(await outdated(), false);
      assert.equal((await backend.sql('select stage from candidates where id = $1', [id]))[0].stage, 'interview');
    });

    test('a long run renews its lock before every applicant', async () => {
      const long = await addJob('Long');
      for (const person of ['long-one', 'long-two', 'long-three']) await addApplicant(long, person, true);
      await hrPost('/screen', { job_id: long });
      await backend.sql("update request_limits set ends_at = now() + interval '20 seconds' where key = 'screening:running'");
      assert.ok(await until(async () => (await backend.sql(LOCK))[0].ends_at - Date.now() > 800000, 15));
      assert.ok(await lockFree());
      assert.equal(await count('screenings', `job_id = '${long}'`), 3);
    });

    test('a run that lost its lock stops, and does not release the lock of the new run', async () => {
      const slow = await addJob('Slow');
      for (const person of ['slow-one', 'slow-two', 'slow-three']) await addApplicant(slow, person, true);
      await hrPost('/screen', { job_id: slow });
      await until(() => count('screenings', `job_id = '${slow}'`), 20);
      await backend.sql("update request_limits set holder = 'another run' where key = 'screening:running'");
      assert.ok(await until(() => count('workflow_errors', "node_name = 'Stop Old Run'"), 20));
      assert.equal((await backend.sql(LOCK))[0].holder, 'another run');
      assert.ok((await count('screenings', `job_id = '${slow}'`)) < 3);
      await backend.sql("select unlock_screening('another run')");
      assert.ok(await lockFree());
    });

    test('CV links open for 200 seconds, only for files of visible applicants', async () => {
      const { cv_path: file } = await addApplicant(job, 'linked', true);
      const { url } = (await hrGet('/cv-link?path=' + file)).data;
      const seconds = (Number(new URL(url).searchParams.get('exp')) - Date.now()) / 1000;
      assert.ok(seconds > 190 && seconds <= 200, String(seconds));
      assert.equal((await (await fetch(url)).text()).slice(0, 5), '%PDF-');
      for (const wrong of ['../../rest/v1/candidates', 'cvs/../x.pdf', 'cvs/none.pdf']) assert.equal((await hrGet('/cv-link?path=' + encodeURIComponent(wrong))).status, 404);
    });

    test('unknown positions are refused, and repeated errors send one alert', async () => {
      assert.equal((await hrPost('/screen', { job_id: 'x' })).status, 400);
      assert.equal((await hrPost('/screen', { job_id: NOBODY })).status, 404);
      assert.ok((await count('workflow_errors', "workflow_name = '4-screen-candidates'")) >= 2);
      assert.equal(backend.supabase.emails.filter(({ subject }) => subject.endsWith('4-screen-candidates')).length, 1);
    });
  });
}
