// A searchable list under a text field: it opens on focus, filters as you type, and works with the keyboard.

// Turn a text input into a searchable list of options (the field still accepts typed values).
function makeCombo(input, options) {
  const list = el('ul', { class: 'combo-list', role: 'listbox', id: input.id + '-list', hidden: true });
  const combo = { input, list, options: options.map(String), shown: [], active: -1 };
  input.parentNode.insertBefore(el('div', { class: 'combo' }), input).append(input, list);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-expanded', 'false');
  input.setAttribute('aria-autocomplete', 'list');
  input.autocomplete = 'off';
  input.addEventListener('focus', () => openCombo(combo));
  input.addEventListener('click', () => openCombo(combo));
  input.addEventListener('input', (e) => { if (e.isTrusted) openCombo(combo); });
  input.addEventListener('keydown', (e) => onComboKey(combo, e));
  input.addEventListener('blur', () => closeCombo(combo));
  list.addEventListener('mousedown', (e) => e.preventDefault());
  list.addEventListener('click', (e) => {
    const option = e.target.closest('[data-value]');
    if (option) pickCombo(combo, option.dataset.value);
  });
  return combo;
}

// The options that contain the typed text (all of them when the field is empty or holds an exact option).
function comboMatches(combo) {
  const text = combo.input.value.trim();
  if (!text || combo.options.includes(text)) return combo.options;
  return combo.options.filter((option) => option.includes(text));
}

// Show the matching options under the field, with the current value highlighted.
function openCombo(combo) {
  combo.shown = comboMatches(combo);
  combo.active = combo.shown.indexOf(combo.input.value.trim());
  combo.list.replaceChildren(...combo.shown.map((value, index) => el('li', {
    class: 'combo-option' + (index === combo.active ? ' active' : ''),
    role: 'option',
    id: combo.list.id + '-' + index,
    'data-value': value,
    'aria-selected': String(index === combo.active),
    text: value,
  })));
  show(combo.list, combo.shown.length > 0);
  combo.input.setAttribute('aria-expanded', String(combo.shown.length > 0));
  scrollComboActive(combo);
}

// Hide the list.
function closeCombo(combo) {
  show(combo.list, false);
  combo.input.setAttribute('aria-expanded', 'false');
  combo.input.removeAttribute('aria-activedescendant');
}

// Put the chosen option in the field and tell the form it changed.
function pickCombo(combo, value) {
  combo.input.value = value;
  combo.input.dispatchEvent(new Event('input', { bubbles: true }));
  closeCombo(combo);
}

// Arrow keys move through the list, Enter picks, Esc closes.
function onComboKey(combo, event) {
  const open = !combo.list.hidden;
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (!open) return openCombo(combo);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    combo.active = Math.max(0, Math.min(combo.shown.length - 1, combo.active + step));
    markComboActive(combo);
  } else if (event.key === 'Enter' && open && combo.active >= 0) {
    event.preventDefault();
    pickCombo(combo, combo.shown[combo.active]);
  } else if (event.key === 'Escape' && open) {
    event.preventDefault();
    closeCombo(combo);
  }
}

// Highlight the active option and announce it to screen readers.
function markComboActive(combo) {
  [...combo.list.children].forEach((item, index) => {
    item.classList.toggle('active', index === combo.active);
    item.setAttribute('aria-selected', String(index === combo.active));
  });
  combo.input.setAttribute('aria-activedescendant', combo.list.id + '-' + combo.active);
  scrollComboActive(combo);
}

// Keep the active option visible inside the list.
function scrollComboActive(combo) {
  const item = combo.list.children[combo.active];
  if (item) item.scrollIntoView({ block: 'nearest' });
}
