// DOM helpers shared by every page: finding, building, showing and waiting for elements.

// Find an element by its id.
const $ = (id) => document.getElementById(id);

// Build an element; text always goes through textContent, so data can never inject HTML.
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

// A small line icon from SVG path data, drawn in the current text colour.
function svgIcon(paths, className = '') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (className) svg.setAttribute('class', className);
  for (const d of [].concat(paths)) {
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

// Call make n times and return the results, e.g. a few loading placeholders.
function times(n, make) {
  return Array.from({ length: n }, make);
}

// A small spinning circle for loading states.
function spinner() {
  return el('span', { class: 'spinner', 'aria-hidden': 'true' });
}

// Show or hide an element.
function show(node, visible) {
  node.hidden = !visible;
}

// Show a coloured message box under a form (info, success, warn, error); an empty message hides it.
function setNotice(node, kind, message) {
  node.className = 'notice ' + kind;
  node.textContent = message;
  node.hidden = !message;
}

// Hide a message box.
function clearNotice(node) {
  setNotice(node, 'info', '');
}

// An info message box with a spinner, for "please wait" messages.
function setLoadingNotice(node, message) {
  node.className = 'notice info';
  node.replaceChildren(spinner(), message);
  node.hidden = false;
}

// Swap a button's label for a spinner while its request is running.
function setButtonLoading(button, loading, label) {
  button.disabled = loading;
  if (loading) button.replaceChildren(spinner(), label);
  else button.textContent = label;
}

// Run fn once the page's HTML is ready (at once if it already is).
function onReady(fn) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn, { once: true });
  else fn();
}

// Wrap fn so it only runs after the calls have stopped for wait milliseconds.
function debounce(fn, wait) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

