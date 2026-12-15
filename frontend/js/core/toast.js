// Toasts: short messages at the bottom of the screen (success, error, info), with an optional Undo button.

const TOAST_TIMES = { success: 4000, info: 4000, error: 7000 };
let toastHost = null;

// The fixed box that holds the toasts, created the first time it is needed.
function toastContainer() {
  if (!toastHost) {
    toastHost = el('div', { class: 'toasts', role: 'status', 'aria-live': 'polite', popover: 'manual' });
    document.body.append(toastHost);
  }
  bringToFront(toastHost);
  return toastHost;
}

// Lift the toasts above any open dialog (the top layer), so they are never hidden behind its backdrop.
function bringToFront(host) {
  if (!host.showPopover) return;
  if (host.matches(':popover-open')) host.hidePopover();
  host.showPopover();
}

// Show a toast; returns { update(text), close() }. Options: action { label, onClick }, duration (0 keeps it open).
function toast(message, kind = 'success', options = {}) {
  const text = el('span', { class: 'toast-text', text: message });
  const item = el('div', { class: 'toast ' + kind, role: kind === 'error' ? 'alert' : null },
    el('span', { class: 'toast-dot', 'aria-hidden': 'true' }), text);
  let timer = 0;
  const handle = {
    update(next) { text.textContent = next; },
    close() { closeToast(item, timer); },
  };
  if (options.action) {
    item.append(el('button', {
      type: 'button',
      class: 'toast-action',
      text: options.action.label,
      onclick: () => { handle.close(); options.action.onClick(); },
    }));
  }
  toastContainer().append(item);
  requestAnimationFrame(() => requestAnimationFrame(() => item.classList.add('show')));
  const duration = options.duration ?? TOAST_TIMES[kind] ?? 4000;
  if (duration > 0) timer = setTimeout(() => handle.close(), duration);
  return handle;
}

// Slide a toast away and remove it.
function closeToast(item, timer) {
  clearTimeout(timer);
  item.classList.remove('show');
  setTimeout(() => item.remove(), 400);
}
