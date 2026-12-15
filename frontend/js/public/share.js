// Sharing a position: the device's share sheet when there is one, otherwise copying the link.

// Open the share sheet for a page, falling back to copying its link.
async function sharePage(title, url) {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch (error) {
      if (error && error.name === 'AbortError') return;
    }
  }
  await copyLink(url);
}

// Copy a link to the clipboard and say whether it worked.
async function copyLink(url) {
  try {
    await navigator.clipboard.writeText(url);
    toast(t('share.copied'));
  } catch {
    toast(t('share.copyFailed'), 'error');
  }
}
