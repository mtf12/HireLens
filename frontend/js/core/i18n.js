// Translations on the page: the t() lookup, data-i18n attributes and the EN/AR switch.

const I18N = { en: I18N_EN, ar: I18N_AR };
const LANG_KEY = 'cv_lang';

// The language the page is shown in ("en" or "ar"); boot.js sets it before the first paint.
function currentLang() {
  return pickLanguage(document.documentElement.lang);
}

// The text for a key in the page language, e.g. t('job.posted', { date: 'Dec 1' }).
function t(key, vars) {
  return translate(I18N, currentLang(), key, vars);
}

// The text for a count: uses "key.one" for 1 and "key.other" for anything else.
function plural(key, n, vars = {}) {
  return t(key + (Number(n) === 1 ? '.one' : '.other'), { n, ...vars });
}

// The locale for dates and numbers; Arabic keeps Western digits so tables stay easy to scan.
function locale() {
  return currentLang() === 'ar' ? 'ar-u-nu-latn' : 'en-US';
}

// Put the translated text into every element that has a data-i18n* attribute.
function applyI18n(root = document) {
  for (const node of root.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of root.querySelectorAll('[data-i18n-placeholder]')) node.placeholder = t(node.dataset.i18nPlaceholder);
  for (const node of root.querySelectorAll('[data-i18n-aria-label]')) node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
  for (const node of root.querySelectorAll('[data-i18n-title]')) node.title = t(node.dataset.i18nTitle);
  const description = document.querySelector('meta[name="description"][data-i18n-content]');
  if (description) description.content = t(description.dataset.i18nContent);
}

// Save the chosen language and reload, so every text and the page direction switch together.
function setLanguage(lang) {
  try { localStorage.setItem(LANG_KEY, pickLanguage(lang)); } catch { return; }
  location.reload();
}

// Add the EN/AR switch to the header.
function setupLanguageToggle() {
  const host = document.querySelector('.top .top-actions');
  if (!host) return;
  const other = currentLang() === 'ar' ? 'en' : 'ar';
  host.prepend(el('button', {
    type: 'button',
    class: 'icon-btn lang-btn',
    lang: other,
    'aria-label': t('lang.switch'),
    title: t('lang.switch'),
    text: other === 'ar' ? 'ع' : 'EN',
    onclick: () => setLanguage(other),
  }));
}
