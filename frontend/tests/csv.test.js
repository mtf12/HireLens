// Tests for building the CSV export.

const test = require('node:test');
const assert = require('node:assert/strict');
const { toCsv, csvCell, CSV_BOM } = require('../js/lib/csv.js');

test('the file starts with a BOM so Excel reads Arabic correctly', () => {
  const csv = toCsv([{ name: 'منى' }], [{ label: 'Name', value: (r) => r.name }]);
  assert.ok(csv.startsWith(CSV_BOM));
  assert.equal(csv.slice(1), 'Name\r\nمنى');
});

test('commas, quotes and new lines are quoted', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line1\nline2'), '"line1\nline2"');
});

test('empty values become empty cells and numbers stay numbers', () => {
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(42), '42');
});

test('cells that look like formulas are made safe', () => {
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+20 100'), "'+20 100");
  assert.equal(csvCell('@cmd'), "'@cmd");
});
