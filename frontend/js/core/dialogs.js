// Dialogs: an in-page confirm() and the shared open/close behaviour of the page's <dialog> elements.

// Ask a yes/no question; resolves true only when the action button is pressed (Cancel has focus, so Enter is safe).
function confirmDialog({ title, message, confirmLabel, danger = false }) {
  return new Promise((resolve) => {
    let dialog;
    const finish = (ok) => {
      dialog.close();
      dialog.remove();
      resolve(ok);
    };
    const cancel = el('button', { type: 'button', class: 'ghost', text: t('common.cancel'), onclick: () => finish(false) });
    dialog = el('dialog', { class: 'confirm-dialog', 'aria-labelledby': 'confirm-title', 'aria-describedby': 'confirm-text' },
      el('div', { class: 'dialog-body' },
        el('h2', { id: 'confirm-title', class: 'confirm-title', text: title }),
        el('p', { id: 'confirm-text', class: 'hint', text: message }),
      ),
      el('div', { class: 'dialog-foot' },
        cancel,
        el('button', { type: 'button', class: danger ? 'danger-solid' : '', text: confirmLabel || t('common.confirm'), onclick: () => finish(true) }),
      ),
    );
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
    dialog.addEventListener('click', (e) => { if (e.target === dialog) finish(false); });
    document.body.append(dialog);
    dialog.showModal();
    cancel.focus();
  });
}

// Close a page dialog on a backdrop click or Esc, unless isBusy() says it is still saving.
function wireDialog(dialog, isBusy = () => false, onClose = () => {}) {
  dialog.addEventListener('cancel', (e) => { if (isBusy()) e.preventDefault(); });
  dialog.addEventListener('click', (e) => { if (e.target === dialog && !isBusy()) dialog.close(); });
  dialog.addEventListener('close', onClose);
  for (const button of dialog.querySelectorAll('[data-close]')) {
    button.addEventListener('click', () => { if (!isBusy()) dialog.close(); });
  }
}
