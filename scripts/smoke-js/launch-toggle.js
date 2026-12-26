(async () => {
  document.querySelector('.nav-item[data-view="settings"]').click();
  await new Promise((r) => setTimeout(r, 500));
  const box = document.getElementById('set-launch');
  const before = box.checked;
  box.click();
  await new Promise((r) => setTimeout(r, 1500));
  const toasts = [...document.querySelectorAll('.toast')].map((t) => t.textContent.trim());
  return JSON.stringify({ before, after: box.checked, toasts });
})();
