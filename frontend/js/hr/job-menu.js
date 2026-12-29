// The position's "More" menu: edit, duplicate, change status, archive (with Undo) and restore.

// Open or close the menu.
function toggleJobMenu() {
  if ($('job-menu').hidden) openJobMenu();
  else closeJobMenu();
}

// Build the menu for the selected position and show it.
function openJobMenu() {
  const status = jobStatus(hr.job);
  const item = (label, onClick, extra = '') => el('button', { type: 'button', role: 'menuitem', class: 'menu-item ' + extra, text: label, onclick: () => { closeJobMenu(); onClick(); } });
  const statusItems = ['draft', 'open', 'closed'].map((value) => el('button', {
    type: 'button', role: 'menuitemradio', class: 'menu-item', 'aria-checked': String(status === value),
    text: t('status.' + value), onclick: () => { closeJobMenu(); setJobStatus(value); },
  }));
  $('job-menu').replaceChildren(
    item(t('menu.edit'), () => openJobForm('edit', hr.job)),
    item(t('menu.duplicate'), () => openJobForm('duplicate', hr.job)),
    el('div', { class: 'menu-sep', role: 'separator' }),
    el('div', { class: 'menu-label', text: t('menu.status') }),
    ...statusItems,
    el('div', { class: 'menu-sep', role: 'separator' }),
    status === 'archived' ? item(t('menu.restore'), () => setJobStatus('open')) : item(t('menu.archive'), archiveJob, 'danger'),
  );
  show($('job-menu'), true);
  $('menu-btn').setAttribute('aria-expanded', 'true');
  $('job-menu').querySelector('.menu-item').focus();
}

// Hide the menu.
function closeJobMenu() {
  show($('job-menu'), false);
  $('menu-btn').setAttribute('aria-expanded', 'false');
}

// Close the menu on a click outside it or on Esc.
function onMenuOutside(event) {
  if ($('job-menu').hidden) return;
  if (event.type === 'keydown' && event.key !== 'Escape') return;
  if (event.type === 'click' && event.target.closest('#job-menu, #menu-btn')) return;
  closeJobMenu();
  if (event.type === 'keydown') $('menu-btn').focus();
}

// Change the status of the selected position and say so.
async function setJobStatus(status) {
  const job = hr.job;
  if (jobStatus(job) === status) return;
  const update = await updateJob(job, { status });
  if (!update.ok) return toast(notSavedText(update, 'menu.statusError'), 'error');
  if (status !== 'archived' && jobStatus(job) === 'archived') hr.showArchived = false;
  replaceJob(update.job);
  toast(t('menu.statusSaved', { status: t('status.' + status) }));
}

// Archive the selected position after HR confirms, with Undo in the toast.
async function archiveJob() {
  const job = hr.job;
  const previous = jobStatus(job);
  const sure = await confirmDialog({
    title: t('archive.title', { title: job.title }),
    message: t('archive.text'),
    confirmLabel: t('archive.confirm'),
    danger: true,
  });
  if (!sure) return;
  const update = await updateJob(job, { status: 'archived' });
  if (!update.ok) return toast(notSavedText(update, 'archive.error'), 'error');
  replaceJob(update.job);
  showEmptyState();
  saveViewToHash();
  renderSidebar();
  toast(t('archive.done'), 'success', { duration: 8000, action: { label: t('common.undo'), onClick: () => undoArchive(update.job, previous) } });
}

// Put an archived position back to the status it had before.
async function undoArchive(job, previous) {
  const update = await updateJob(job, { status: previous });
  if (!update.ok) return toast(t('archive.undoError'), 'error');
  hr.showArchived = false;
  replaceJob(update.job);
  await selectJob(update.job);
  toast(t('archive.restored'));
}
