// Opening applicants' CVs: CVs are private, so n8n hands out a short-lived signed link.

// Ask n8n for a signed link to a CV; returns the link or null.
async function cvLink(path) {
  const res = await hrApi('/cv-link?path=' + encodeURIComponent(path));
  if (expiredIf403(res)) return null;
  return res.ok && res.data && res.data.url ? res.data.url : null;
}

// Open a CV in a new tab; the tab opens during the click so the browser doesn't block it.
async function openCv(path, button) {
  const tab = window.open('', '_blank');
  if (button) button.disabled = true;
  const url = await cvLink(path);
  if (button) button.disabled = false;
  if (!url) {
    if (tab) tab.close();
    if (hr.key) toast(t('cv.openError'), 'error');
    return;
  }
  if (!tab) {
    window.location = url;
    return;
  }
  tab.opener = null;
  tab.location = url;
}
