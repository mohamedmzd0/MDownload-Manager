(async () => {
  document.querySelector('.nav-item[data-view="media"]').click();
  await new Promise((r) => setTimeout(r, 500));
  const empty = document.getElementById('empty-state');
  const img = empty.querySelector('.empty-icon img');
  const brand = document.querySelector('#brand-logo img');
  return JSON.stringify({
    emptyVisible: !empty.classList.contains('hidden'),
    title: document.getElementById('empty-title').textContent,
    logoLoaded: !!(img && img.complete && img.naturalWidth > 0),
    brandLoaded: !!(brand && brand.complete && brand.naturalWidth > 0),
    brandSrc: brand ? brand.getAttribute('src') : null,
  });
})();
