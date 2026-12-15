// The sidebar layout: collapse it to icons only, and drag its edge to change its width (both remembered on this browser).

const SIDEBAR_KEYS = { collapsed: 'cv_hr_sidebar_collapsed', width: 'cv_hr_sidebar_width' };
const SIDEBAR_WIDTH = { min: 200, max: 480, normal: 270, step: 16 };

// A value saved on this browser, or the fallback when there is none or storage is blocked.
function readSaved(key, fallback) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

// Save a value on this browser (skipped when storage is blocked).
function writeSaved(key, value) {
  try { localStorage.setItem(key, value); } catch { return; }
}

// The two-column layout that holds the sidebar.
function layoutNode() {
  return document.querySelector('.layout');
}

// Keep a width inside the allowed range.
function clampWidth(px) {
  return Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, Math.round(px)));
}

// Apply a sidebar width and return the width that was used.
function setSidebarWidth(px) {
  const width = clampWidth(px);
  layoutNode().style.setProperty('--sidebar-w', width + 'px');
  $('sidebar-resize').setAttribute('aria-valuenow', String(width));
  return width;
}

// The sidebar's current width on screen.
function currentSidebarWidth() {
  return document.querySelector('.sidebar').getBoundingClientRect().width;
}

// Collapse the sidebar to icons, or open it again, and remember the choice.
function setSidebarCollapsed(collapsed) {
  layoutNode().classList.toggle('sidebar-collapsed', collapsed);
  const button = $('sidebar-toggle');
  const label = t(collapsed ? 'sidebar.expand' : 'sidebar.collapse');
  button.setAttribute('aria-expanded', String(!collapsed));
  button.setAttribute('aria-label', label);
  button.title = label;
  writeSaved(SIDEBAR_KEYS.collapsed, collapsed ? '1' : '0');
}

// Switch between the full sidebar and the icons-only sidebar.
function toggleSidebar() {
  setSidebarCollapsed(!layoutNode().classList.contains('sidebar-collapsed'));
}

// How far the pointer moved toward the content side (flipped on right-to-left pages).
function dragDistance(event, startX) {
  const moved = event.clientX - startX;
  return document.documentElement.dir === 'rtl' ? -moved : moved;
}

// Drag the sidebar edge to resize it; the width is saved when the drag ends.
function startSidebarResize(event) {
  event.preventDefault();
  const handle = event.currentTarget;
  const startX = event.clientX;
  const startWidth = currentSidebarWidth();
  const move = (e) => setSidebarWidth(startWidth + dragDistance(e, startX));
  const end = (e) => {
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', end);
    handle.removeEventListener('pointercancel', end);
    document.body.classList.remove('resizing');
    writeSaved(SIDEBAR_KEYS.width, setSidebarWidth(startWidth + dragDistance(e, startX)));
  };
  handle.setPointerCapture(event.pointerId);
  document.body.classList.add('resizing');
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

// Resize with the left and right arrow keys when the edge has the keyboard focus.
function onResizeKey(event) {
  const steps = { ArrowLeft: -1, ArrowRight: 1 };
  if (!(event.key in steps)) return;
  event.preventDefault();
  const direction = document.documentElement.dir === 'rtl' ? -steps[event.key] : steps[event.key];
  writeSaved(SIDEBAR_KEYS.width, setSidebarWidth(currentSidebarWidth() + direction * SIDEBAR_WIDTH.step));
}

// Double-click the edge to go back to the normal width.
function resetSidebarWidth() {
  writeSaved(SIDEBAR_KEYS.width, setSidebarWidth(SIDEBAR_WIDTH.normal));
}

// Restore the saved layout and connect the collapse button and the resize edge.
function setupSidebarLayout() {
  setSidebarWidth(Number(readSaved(SIDEBAR_KEYS.width, SIDEBAR_WIDTH.normal)) || SIDEBAR_WIDTH.normal);
  setSidebarCollapsed(readSaved(SIDEBAR_KEYS.collapsed, '0') === '1');
  $('sidebar-toggle').addEventListener('click', toggleSidebar);
  $('sidebar-resize').addEventListener('pointerdown', startSidebarResize);
  $('sidebar-resize').addEventListener('keydown', onResizeKey);
  $('sidebar-resize').addEventListener('dblclick', resetSidebarWidth);
}
