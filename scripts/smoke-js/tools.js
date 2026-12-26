(async () => {
  document.querySelector('.nav-item[data-view="settings"]').click();
  await new Promise((r) => setTimeout(r, 400));
  const view = document.getElementById('settings-view');
  view.scrollTop = view.scrollHeight;
  await new Promise((r) => setTimeout(r, 300));
  return JSON.stringify({
    ext: document.getElementById('int-ext-path').value,
    api: document.getElementById('int-status').textContent,
    ytdlp: document.getElementById('tool-ytdlp').textContent,
    ffmpeg: document.getElementById('tool-ffmpeg').textContent,
    runtime: document.getElementById('tool-runtime').textContent,
  });
})();
