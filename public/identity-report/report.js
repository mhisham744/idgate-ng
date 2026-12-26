// This publication works without JavaScript. Enhancements stay in this page:
// no app session, shared-workspace requests, analytics or browser storage.
(() => {
  const contents = document.querySelector('.contents');
  const mobile = window.matchMedia('(max-width: 780px)');
  const syncContents = () => { if (contents) contents.open = !mobile.matches; };
  syncContents();
  if (mobile.addEventListener) mobile.addEventListener('change', syncContents);
  else mobile.addListener(syncContents);
  document.querySelectorAll('.contents-body a').forEach(link => {
    link.addEventListener('click', () => {
      if (mobile.matches && contents) contents.open = false;
    });
  });
  const printButton = document.getElementById('print-report');
  if (printButton) {
    printButton.hidden = false;
    printButton.addEventListener('click', () => window.print());
  }
  const shareButton = document.getElementById('share-report');
  const shareStatus = document.getElementById('share-status');
  const shareFallback = document.getElementById('share-fallback');
  const shareLink = document.getElementById('share-link');
  if (shareButton && shareStatus && shareFallback && shareLink) {
    shareButton.hidden = false;
    shareButton.addEventListener('click', async () => {
      // Never include a preview token, query string or current section in the shared link.
      const url = new URL('/identity-report/', window.location.origin);
      url.hash = '';
      url.search = '';
      const address = url.href;
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(address);
        shareFallback.hidden = true;
        shareStatus.textContent = 'Page link copied.';
      } catch {
        shareStatus.textContent = 'Select and copy the link below.';
        shareLink.value = address;
        shareFallback.hidden = false;
        shareLink.focus();
        shareLink.select();
      }
    });
    shareLink.addEventListener('click', () => shareLink.select());
  }
  // Mark the closest current heading without changing the address bar.
  const links = [...document.querySelectorAll('.contents-body a[href^="#"]')];
  const entries = links.map(link => ({ link, target: document.getElementById(link.hash.slice(1)) })).filter(entry => entry.target);
  let scheduled = false;
  const markPosition = () => {
    scheduled = false;
    const offset = mobile.matches ? 150 : 115;
    let current = entries[0];
    for (const entry of entries) {
      if (entry.target.getBoundingClientRect().top <= offset) current = entry;
    }
    for (const entry of entries) {
      if (entry === current) entry.link.setAttribute('aria-current', 'location');
      else entry.link.removeAttribute('aria-current');
    }
  };
  window.addEventListener('scroll', () => {
    if (!scheduled) { scheduled = true; window.requestAnimationFrame(markPosition); }
  }, { passive: true });
  markPosition();
})();
