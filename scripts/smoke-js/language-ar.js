(async () => {
  document.querySelector('.nav-item[data-view="settings"]').click();
  await new Promise((r) => setTimeout(r, 500));
  const sel = document.getElementById('set-language');
  const read = () => ({
    lang: document.documentElement.lang,
    dir: document.documentElement.dir,
    viewTitle: document.getElementById('view-title').textContent,
    navAll: document.querySelector('.nav-item[data-view="all"] .nav-label').textContent,
    newDownload: document.querySelector('#btn-add span').textContent,
    toggleStart: document.querySelector('[data-i18n="settings.toggle.notifyStart"]').textContent,
    languageLabel: document.querySelector('[data-i18n="settings.language"]').textContent,
  });
  const initial = read();
  sel.value = 'ar';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 1400));
  const arabic = read();
  const snapshot = await window.myidm.snapshot();
  const toasts = [...document.querySelectorAll('.toast')].map((t) => t.textContent.trim());
  window.scrollTo(0, 0);
  return JSON.stringify({
    initial,
    arabic,
    savedLanguage: snapshot.settings.language,
    selectValue: sel.value,
    toasts,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
  });
})();
