(async () => {
  document.getElementById('btn-add').click();
  document.getElementById('add-url').value = 'https://www.youtube.com/playlist?list=PL590L5WQmH8dpP0RyH5pCfIaDEdt9nk7r';
  document.getElementById('add-form').requestSubmit();
  const body = document.getElementById('media-body');
  const err = document.getElementById('media-error');
  const opts = () => [...document.querySelectorAll('#media-quality option')].map((o) => o.textContent).join(' | ');
  for (let i = 0; i < 120; i++) {
    await new Promise((r) => setTimeout(r, 500));
    if (!body.classList.contains('hidden')) {
      const img = document.getElementById('media-thumb');
      for (let j = 0; j < 20 && !(img.complete && img.naturalWidth > 0); j++) await new Promise((r) => setTimeout(r, 250));
      const wrap = img.closest('.media-thumb-wrap');
      const dirInput = document.getElementById('media-dir');
      dirInput.value = dirInput.value.replace(/AppData\\Local\\Temp\\myidm-smoke-dl-[^\\/]+$/i, 'Downloads\\MyIDM');
      const pl = document.getElementById('media-playlist');
      const submitLabel = document.querySelector('#media-submit span');
      return JSON.stringify({
        title: document.getElementById('media-title').textContent,
        meta: document.getElementById('media-meta').textContent,
        options: opts(),
        submitLabel: submitLabel ? submitLabel.textContent : '',
        playlistHidden: pl.classList.contains('hidden'),
        playlistRows: [...pl.querySelectorAll('.media-playlist-item')].map((r) => r.textContent.trim()),
        playlistMore: (pl.querySelector('.media-playlist-more') || {}).textContent || '',
        thumbSrc: img.src,
        complete: img.complete,
        naturalWidth: img.naturalWidth,
        wrapHidden: wrap.classList.contains('hidden'),
      });
    }
    if (!err.classList.contains('hidden')) return 'media error: ' + err.textContent;
  }
  return 'timeout waiting for playlist info';
})();
