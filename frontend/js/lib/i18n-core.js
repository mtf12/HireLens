// Looking up a translated text by key, with {name} placeholders filled in.

const LANGUAGES = ['en', 'ar'];

// The text for a key in the chosen language, falling back to English and then to the key itself.
function translate(dictionaries, lang, key, vars) {
  const dicts = dictionaries || {};
  const chosen = dicts[lang] && dicts[lang][key];
  const english = dicts.en && dicts.en[key];
  const text = chosen !== undefined ? chosen : english !== undefined ? english : key;
  return fillPlaceholders(text, vars);
}

// Put values into {name} placeholders: fillPlaceholders("Hi {name}", { name: "Mona" }) -> "Hi Mona".
function fillPlaceholders(text, vars) {
  if (!vars) return String(text);
  return String(text).replace(/\{(\w+)\}/g, (match, name) => (vars[name] !== undefined ? String(vars[name]) : match));
}

// A supported language code, or English when the value is unknown.
function pickLanguage(value) {
  return LANGUAGES.includes(value) ? value : 'en';
}

if (typeof module !== 'undefined') {
  module.exports = { LANGUAGES, translate, fillPlaceholders, pickLanguage };
}
