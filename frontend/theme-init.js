// Runs in the <head> of every page, before anything is drawn, so the page never
// flashes the wrong colours. It picks the mode the visitor chose earlier
// (saved by the toggle in common.js), or else the system setting.
// It lives in its own file because the security policy (vercel.json) blocks inline scripts.
(function () {
  var theme = null;
  try { theme = localStorage.getItem('cv_theme'); } catch (e) { /* storage blocked */ }
  if (!theme) theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
})();
