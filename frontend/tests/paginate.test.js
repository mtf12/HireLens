// Tests for splitting the applicants into pages of 25.

const test = require('node:test');
const assert = require('node:assert/strict');
const { paginate, PAGE_SIZE } = require('../js/lib/paginate.js');

const list = Array.from({ length: 80 }, (_, i) => i + 1);

test('the first page shows 1–25 of 80', () => {
  const page = paginate(list, 1);
  assert.equal(PAGE_SIZE, 25);
  assert.deepEqual([page.from, page.to, page.total, page.pages], [1, 25, 80, 4]);
  assert.equal(page.items.length, 25);
});

test('the last page is shorter', () => {
  const page = paginate(list, 4);
  assert.deepEqual([page.from, page.to], [76, 80]);
  assert.equal(page.items.length, 5);
});

test('page numbers out of range are clamped', () => {
  assert.equal(paginate(list, 99).page, 4);
  assert.equal(paginate(list, 0).page, 1);
  assert.equal(paginate(list, 'x').page, 1);
});

test('an empty list has one empty page', () => {
  const page = paginate([], 3);
  assert.deepEqual([page.page, page.pages, page.from, page.to, page.items.length], [1, 1, 0, 0, 0]);
});
