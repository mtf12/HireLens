// Tests for position rules: status, deadline, salary and the careers filters.

const test = require('node:test');
const assert = require('node:assert/strict');
const jobs = require('../js/lib/jobs.js');

const today = new Date('2026-12-15T08:00:00Z');

test('a position without a status counts as open', () => {
  assert.equal(jobs.jobStatus({}), 'open');
  assert.equal(jobs.jobStatus({ status: 'Archived' }), 'archived');
  assert.equal(jobs.jobStatus({ status: 'weird' }), 'open');
});

test('a past deadline closes the position for applicants; the deadline day still counts', () => {
  assert.equal(jobs.isOpenForApplicants({ deadline: '2026-12-14' }, today), false);
  assert.equal(jobs.isOpenForApplicants({ deadline: '2026-12-15' }, today), true);
  assert.equal(jobs.isOpenForApplicants({ status: 'draft' }, today), false);
  assert.equal(jobs.isOpenForApplicants({}, today), true);
});

test('the salary shows only when show_salary is set', () => {
  assert.equal(jobs.salaryRange({ salary_min: 10, salary_max: 20 }), null);
  assert.deepEqual(jobs.salaryRange({ show_salary: true, salary_min: 10, salary_max: null }), { min: 10, max: null });
  assert.equal(jobs.salaryRange({ show_salary: true }), null);
});

test('filter options list each value once and are empty when no position has the field', () => {
  const list = [{ department: 'Sales' }, { department: 'IT' }, { department: 'Sales' }, {}];
  assert.deepEqual(jobs.fieldOptions(list, 'department'), ['IT', 'Sales']);
  assert.deepEqual(jobs.fieldOptions(list, 'contract_type'), []);
});

test('careers filters and newest-first sort', () => {
  const list = [
    { id: 1, title: 'Designer', work_location: 'remote', created_at: '2026-01-01' },
    { id: 2, title: 'Engineer', work_location: 'onsite', created_at: '2026-03-01' },
  ];
  assert.deepEqual(jobs.filterPublicJobs(list, { workLocation: 'remote' }).map((j) => j.id), [1]);
  assert.deepEqual(jobs.sortJobs(list, 'newest').map((j) => j.id), [2, 1]);
  assert.deepEqual(jobs.sortJobs(list, 'title').map((j) => j.id), [1, 2]);
});

test('sidebar sorts: oldest, name Z–A, status with open first, newest when unknown', () => {
  const list = [
    { id: 1, title: 'Designer', status: 'closed', created_at: '2026-01-01' },
    { id: 2, title: 'Engineer', status: 'draft', created_at: '2026-03-01' },
    { id: 3, title: 'Analyst', status: 'open', created_at: '2026-02-01' },
  ];
  assert.deepEqual(jobs.sortJobs(list, 'oldest').map((j) => j.id), [1, 3, 2]);
  assert.deepEqual(jobs.sortJobs(list, 'title-desc').map((j) => j.id), [2, 1, 3]);
  assert.deepEqual(jobs.sortJobs(list, 'status').map((j) => j.id), [3, 2, 1]);
  assert.deepEqual(jobs.sortJobs(list, 'unknown').map((j) => j.id), [2, 3, 1]);
});

test('the last day to apply ends at midnight in Dubai for every visitor', () => {
  const job = { deadline: '2026-12-30' };
  assert.equal(jobs.isOpenForApplicants(job, new Date('2026-12-30T19:59:59Z')), true);
  assert.equal(jobs.isOpenForApplicants(job, new Date('2026-12-30T20:00:00Z')), false);
});
