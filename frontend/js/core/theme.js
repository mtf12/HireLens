// Light and dark mode: the toggle button, and following the system until the visitor picks one.

const THEME_KEY = 'cv_theme';

// The mode the visitor picked earlier, or null if they never picked one.
function savedTheme() {
  try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}

// Switch the page to light or dark and keep the toggle and the browser bar colour in step.
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const button = $('theme-btn');
  if (button) button.setAttribute('aria-label', t(theme === 'dark' ? 'theme.toLight' : 'theme.toDark'));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#000000' : '#f5f5f7';
}

// Flip between light and dark and remember the choice.
function toggleTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, next); } catch { return; }
  applyTheme(next);
}

// Add the theme button to the header and follow system changes until the visitor picks a mode.
function setupTheme() {
  const host = document.querySelector('.top .top-actions');
  if (host) {
    host.prepend(el('button', { type: 'button', class: 'icon-btn theme-btn', id: 'theme-btn', onclick: toggleTheme },
      el('span', { class: 'theme-icon', 'aria-hidden': 'true' })));
  }
  const system = matchMedia('(prefers-color-scheme: dark)');
  applyTheme(savedTheme() || (system.matches ? 'dark' : 'light'));
  system.addEventListener('change', (e) => { if (!savedTheme()) applyTheme(e.matches ? 'dark' : 'light'); });
}
