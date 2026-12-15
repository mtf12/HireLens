// Motion: cards that fade in whenever they scroll into view (both directions), count-ups and entrance replays.

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const scrollDriven = window.CSS && CSS.supports('animation-timeline: view()');
const canReveal = !reduceMotion && (scrollDriven || 'IntersectionObserver' in window);
const revealObserver = canReveal && !scrollDriven ? new IntersectionObserver(onReveal, { threshold: [0, 0.15] }) : null;

// Show a card once 15% of it is on screen; hide it again only when it is fully off screen (not during Safari's bounce).
function onReveal(entries) {
  for (const entry of entries) {
    const node = entry.target;
    if (entry.intersectionRatio >= 0.15) node.classList.add('in');
    else if (!entry.isIntersecting && !isOverscrolled()) node.classList.remove('in');
  }
}

// True while Safari stretches the page past its top or bottom edge (the scroll position goes out of range).
function isOverscrolled() {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return window.scrollY < 0 || window.scrollY > max;
}

// Fade the given elements in each time they scroll into view: by CSS tied to the scroll when the browser can, otherwise by the observer.
function reveal(nodes) {
  if (!canReveal) return;
  for (const node of nodes) {
    if (node.dataset.reveal) continue;
    node.dataset.reveal = '1';
    node.classList.add('reveal');
  }
  if (revealObserver) afterPaint(() => { for (const node of nodes) revealObserver.observe(node); });
}

// Run a function once the page is visible and has painted its current state, so transitions start from it.
function afterPaint(fn) {
  const paint = () => requestAnimationFrame(() => requestAnimationFrame(fn));
  if (window.cvWhenShown) window.cvWhenShown(paint);
  else paint();
}

// Animate a number from 0 up to value (shown at once when motion is reduced).
function countTo(node, value, suffix = '') {
  if (reduceMotion || !value) { node.textContent = String(value) + suffix; return; }
  const start = performance.now();
  const duration = 600;
  const step = (now) => {
    const progress = Math.min(1, (now - start) / duration);
    node.textContent = String(Math.round(value * (1 - Math.pow(1 - progress, 3)))) + suffix;
    if (progress < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Replay an element's entrance animation (e.g. when HR switches positions).
function replayEnter(node) {
  node.classList.remove('enter');
  void node.offsetWidth;
  node.classList.add('enter');
}
