(async () => {
  document.querySelector('.nav-item[data-view="settings"]').click();
  await new Promise((r) => setTimeout(r, 400));
  const card = document.querySelector('.about-card');
  card.scrollIntoView({ block: 'center' });
  await new Promise((r) => setTimeout(r, 300));
  const links = [...document.querySelectorAll('a.credit-link')].map((a) => {
    const cs = getComputedStyle(a);
    return {
      text: a.textContent,
      href: a.getAttribute('href'),
      target: a.getAttribute('target'),
      rel: a.getAttribute('rel'),
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
    };
  });
  const line = card.querySelector('.about-creator');
  return JSON.stringify({
    links,
    aboutLineFontSize: getComputedStyle(line).fontSize,
    aboutLinkFontSize: getComputedStyle(line.querySelector('a')).fontSize,
  });
})();
