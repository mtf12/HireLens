// Turning rows into a CSV file that Excel opens correctly, Arabic included.

const CSV_BOM = '﻿';

// One CSV cell: quoted when needed, and protected so Excel never runs it as a formula.
function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  if (/[",\r\n]/.test(text)) text = '"' + text.replace(/"/g, '""') + '"';
  return text;
}

// The whole CSV text: a BOM, a header line from the column labels, then one line per row.
function toCsv(rows, columns) {
  const header = columns.map((column) => csvCell(column.label)).join(',');
  const lines = (rows || []).map((row) => columns.map((column) => csvCell(column.value(row))).join(','));
  return CSV_BOM + [header, ...lines].join('\r\n');
}

if (typeof module !== 'undefined') {
  module.exports = { CSV_BOM, csvCell, toCsv };
}
