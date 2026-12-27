(async () => {
  document.querySelector('.nav-item[data-view="settings"]').click();
  await new Promise((r) => setTimeout(r, 500));
  const toggles = document.querySelector('.toggles');
  if (toggles) toggles.scrollIntoView({ block: 'center' });
  await new Promise((r) => setTimeout(r, 400));
  return JSON.stringify({
    tray: document.getElementById('set-tray').checked,
    launch: document.getElementById('set-launch').checked,
    notifyStart: document.getElementById('set-notify-start').checked,
    notify: document.getElementById('set-notify').checked,
  });
})();
