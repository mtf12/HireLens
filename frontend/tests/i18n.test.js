// Tests for translations: the lookup itself and that every key used by the pages exists in English and Arabic.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { translate, pickLanguage } = require('../js/lib/i18n-core.js');
const { I18N_EN } = require('../js/i18n/en.js');
const { I18N_AR } = require('../js/i18n/ar.js');
const { STAGE_KEYS } = require('../js/lib/stages.js');

const ROOT = path.join(__dirname, '..');
const dicts = { en: I18N_EN, ar: I18N_AR };

// Every file under a folder with one of the given extensions.
function filesIn(dir, ext) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'tests' || entry.name === 'node_modules' ? [] : filesIn(full, ext);
    return full.endsWith(ext) ? [full] : [];
  });
}

// The translation keys a set of files uses, found with a regular expression.
function keysUsed(files, pattern, suffixes = ['']) {
  const keys = new Set();
  for (const file of files) {
    for (const match of fs.readFileSync(file, 'utf8').matchAll(pattern)) for (const s of suffixes) keys.add(match[1] + s);
  }
  return keys;
}

test('translate falls back to English and then to the key', () => {
  const sample = { en: { hi: 'Hello {name}', only: 'English only' }, ar: { hi: 'مرحبًا {name}' } };
  assert.equal(translate(sample, 'ar', 'hi', { name: 'Mona' }), 'مرحبًا Mona');
  assert.equal(translate(sample, 'ar', 'only'), 'English only');
  assert.equal(translate(sample, 'ar', 'missing.key'), 'missing.key');
  assert.equal(translate(sample, 'en', 'hi', {}), 'Hello {name}');
  assert.equal(pickLanguage('fr'), 'en');
});

test('English and Arabic have the same keys and the same placeholders', () => {
  assert.deepEqual(Object.keys(I18N_AR).sort(), Object.keys(I18N_EN).sort());
  const holes = (text) => (text.match(/\{\w+\}/g) || []).sort().join();
  for (const key of Object.keys(I18N_EN)) assert.equal(holes(I18N_AR[key]), holes(I18N_EN[key]), key);
});

test('every key used in the scripts and pages exists in both languages', () => {
  const js = filesIn(path.join(ROOT, 'js'), '.js');
  const html = filesIn(ROOT, '.html');
  const used = new Set([
    ...keysUsed(js, /\bt\(\s*'([\w.]+)'\s*[,)]/g),
    ...keysUsed(js, /\bplural\(\s*'([\w.]+)'/g, ['.one', '.other']),
    ...keysUsed(html, /data-i18n(?:-placeholder|-aria-label|-title|-content)?="([\w.]+)"/g),
    ...STAGE_KEYS.map((key) => 'stage.' + key),
  ]);
  for (const [lang, dict] of Object.entries(dicts)) {
    const missing = [...used].filter((key) => !(key in dict));
    assert.deepEqual(missing, [], lang + ' is missing keys');
  }
});
