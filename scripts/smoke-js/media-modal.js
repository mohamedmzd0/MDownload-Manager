(async () => {
  document.getElementById('btn-add').click();
  document.getElementById('add-url').value = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
  document.getElementById('add-form').requestSubmit();
  const body = document.getElementById('media-body');
  const err = document.getElementById('media-error');
  const opts = () => [...document.querySelectorAll('#media-quality option')].map((o) => o.textContent).join(' | ');
  for (let i = 0; i < 90; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (!body.classList.contains('hidden')) {
      const img = document.getElementById('media-thumb');
      for (let j = 0; j < 20 && !(img.complete && img.naturalWidth > 0); j++) await new Promise((r) => setTimeout(r, 250));
      const wrap = img.closest('.media-thumb-wrap');
      // For README screenshots show the normal default folder instead of the
      // smoke test's temporary download folder.
      const dirInput = document.getElementById('media-dir');
      dirInput.value = dirInput.value.replace(/AppData\\Local\\Temp\\myidm-smoke-dl-[^\\/]+$/i, 'Downloads\\MyIDM');
      return JSON.stringify({
        options: opts(),
        thumbSrc: img.src,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        wrapHidden: wrap.classList.contains('hidden'),
      });
    }
    if (!err.classList.contains('hidden')) return 'media error: ' + err.textContent;
  }
  return 'timeout waiting for media info';
})();
