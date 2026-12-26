(() => {
  document.querySelector('.nav-item[data-view="settings"]').click();
  return document.getElementById('int-status').textContent;
})();
