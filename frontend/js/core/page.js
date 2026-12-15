// Starting a page: texts, theme and language buttons, the footer year, then the page's own start function.

// Set up the shared parts of the page, run start, then let boot.js show the page.
function initPage(start) {
  onReady(() => {
    applyI18n();
    setupLanguageToggle();
    setupTheme();
    setupAppSwitch();
    fillYear();
    start();
    if (window.cvPageReady) window.cvPageReady();
  });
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
