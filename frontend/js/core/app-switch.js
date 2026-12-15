// The app switcher: the brand button opens a small menu to move between the careers site and the HR console.

// Open or close the switcher menu.
function setSwitchOpen(open) {
  $('switch-btn').setAttribute('aria-expanded', String(open));
  $('switch-menu').hidden = !open;
}

// Close the menu when the visitor clicks anywhere outside it.
function onSwitchOutsideClick(event) {
  if (!event.target.closest('.switch')) setSwitchOpen(false);
}

// Close the menu with Escape and give the focus back to the button.
function onSwitchKey(event) {
  if (event.key !== 'Escape' || $('switch-menu').hidden) return;
  setSwitchOpen(false);
  $('switch-btn').focus();
}

// Connect the switcher, on pages that have one.
function setupAppSwitch() {
  if (!$('switch-btn')) return;
  $('switch-btn').addEventListener('click', () => setSwitchOpen($('switch-menu').hidden));
  document.addEventListener('click', onSwitchOutsideClick);
  document.addEventListener('keydown', onSwitchKey);
}
