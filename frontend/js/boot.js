// Loads before anything is drawn: sets theme and language, loads the page's CSS and scripts, and starts Sentry.

(function boot() {
  var config = window.CV_CONFIG || {};
  var version = config.VERSION || 'dev';
  var root = document.documentElement;
  var page = document.currentScript.getAttribute('data-page');

  var CORE = ['js/lib/i18n-core.js', 'js/i18n/en.js', 'js/i18n/ar.js', 'js/lib/format.js', 'js/lib/jobs.js',
    'js/core/dom.js', 'js/core/i18n.js', 'js/core/theme.js', 'js/core/toast.js', 'js/core/dialogs.js',
    'js/core/motion.js', 'js/core/api.js', 'js/core/job-ui.js', 'js/core/app-switch.js', 'js/core/page.js'];
  var PAGES = {
    careers: { css: ['public'], js: ['js/core/jobs-source.js', 'js/public/careers-filters.js', 'js/public/careers.js'] },
    job: { css: ['public'], js: ['js/core/jobs-source.js', 'js/public/share.js', 'js/public/job-page.js'] },
    apply: { css: ['public'], js: ['js/core/jobs-source.js', 'js/core/combo.js', 'js/public/apply-draft.js', 'js/public/apply-cv.js', 'js/public/apply.js'] },
    privacy: { css: ['public'], js: ['js/public/privacy.js'] },
    hr: {
      css: ['hr'],
      js: ['js/lib/stages.js', 'js/lib/candidate-filters.js', 'js/lib/sort.js', 'js/lib/paginate.js', 'js/lib/csv.js',
        'js/lib/duplicates.js', 'js/lib/hash-state.js',
        'js/hr/state.js', 'js/hr/session.js', 'js/hr/url-state.js', 'js/hr/cv.js', 'js/hr/candidates.js',
        'js/hr/jobs-sidebar.js', 'js/hr/job-header.js', 'js/hr/job-form.js', 'js/hr/job-menu.js',
        'js/hr/dashboard.js', 'js/hr/filters.js', 'js/hr/table.js', 'js/hr/selection.js',
        'js/hr/stage-change.js', 'js/hr/interview.js', 'js/hr/bulk.js', 'js/hr/scorecard.js', 'js/hr/applicant-extras.js', 'js/hr/drawer.js',
        'js/hr/screening.js', 'js/hr/compare.js', 'js/hr/export.js', 'js/hr/row-focus.js', 'js/hr/sidebar-layout.js', 'js/hr/hr.js'],
    },
  };

  // The theme the visitor picked, or else the system setting.
  function pickTheme() {
    var saved = null;
    try { saved = localStorage.getItem('cv_theme'); } catch (e) { saved = null; }
    return saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }

  // The language the visitor picked, or else Arabic for Arabic browsers and English for the rest.
  function pickLang() {
    var saved = null;
    try { saved = localStorage.getItem('cv_lang'); } catch (e) { saved = null; }
    if (saved === 'ar' || saved === 'en') return saved;
    return /^ar\b/i.test(navigator.language || '') ? 'ar' : 'en';
  }

  // An asset path with the release version, so a new release is never served from an old cache.
  function versioned(path) {
    return path + '?v=' + encodeURIComponent(version);
  }

  // Show the page once its CSS has loaded and the page script has filled in the texts.
  var cssLeft = 0;
  var pageReady = false;
  var shownCallbacks = [];
  function maybeShow() {
    if (cssLeft <= 0 && pageReady) showPage();
  }

  // Make the page visible and run what was waiting for it (like the card animations).
  function showPage() {
    root.style.visibility = '';
    var waiting = shownCallbacks;
    shownCallbacks = null;
    if (waiting) waiting.forEach(function (fn) { fn(); });
  }

  // Add a stylesheet to the <head>.
  function addCss(name) {
    cssLeft += 1;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = versioned('css/' + name + '.css');
    link.onload = link.onerror = function () { cssLeft -= 1; maybeShow(); };
    document.head.appendChild(link);
  }

  // Add a script that runs in order after the ones before it.
  function addScript(src) {
    var script = document.createElement('script');
    script.src = src;
    script.async = false;
    document.head.appendChild(script);
  }

  // Load the Sentry error reporter, only when config.js has a DSN.
  function addSentry() {
    var match = /^https:\/\/([0-9a-f]+)@/i.exec(config.SENTRY_DSN || '');
    if (!match) return;
    var script = document.createElement('script');
    script.src = 'https://js.sentry-cdn.com/' + match[1] + '.min.js';
    script.crossOrigin = 'anonymous';
    document.head.appendChild(script);
  }

  var lang = pickLang();
  var setup = PAGES[page] || PAGES.careers;
  root.dataset.theme = pickTheme();
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  root.style.visibility = 'hidden';
  window.cvPageReady = function () { pageReady = true; maybeShow(); };
  window.cvWhenShown = function (fn) { if (shownCallbacks) shownCallbacks.push(fn); else fn(); };
  setTimeout(showPage, 3000);

  addSentry();
  ['base'].concat(setup.css).forEach(addCss);
  CORE.concat(setup.js).forEach(function (src) { addScript(versioned(src)); });
})();
