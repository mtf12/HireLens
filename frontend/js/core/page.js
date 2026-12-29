// Starting a page: texts, theme and language buttons, the footer year, then the page's own start function.

// Set up the shared parts of the page, run start, then let boot.js show the page.
function initPage(start) {
  onReady(() => {
    applyI18n();
    setupLanguageToggle();
    setupTheme();
    setupAppSwitch();
    fillYear();
    showDemoNotices();
    start();
    if (window.cvPageReady) window.cvPageReady();
  });
}

// Show the public demo notices, unless config.js says this is a private site.
function showDemoNotices() {
  if (window.CV_CONFIG.DEMO === false) return;
  for (const notice of document.querySelectorAll('[data-demo]')) show(notice, true);
}

// Put the current year in the footer.
function fillYear() {
  const year = $('year');
  if (year) year.textContent = new Date().getFullYear();
}

// Set the browser tab title, e.g. "Backend Engineer | Careers".
function setTitle(text) {
  document.title = text + ' | ' + t('brand.name');
}
