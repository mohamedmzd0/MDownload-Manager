(() => {
  document.getElementById('btn-add').click();
  const m = document.getElementById('modal-add');
  const cs = getComputedStyle(m);
  return JSON.stringify({
    cls: m.className,
    display: cs.display,
    zIndex: cs.zIndex,
    dir: document.getElementById('add-dir').value,
    rect: m.getBoundingClientRect().toJSON(),
  });
})();
