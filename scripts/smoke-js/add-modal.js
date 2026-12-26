(() => {
  document.getElementById('btn-add').click();
  document.getElementById('add-url').value = 'https://download.samplelib.com/mp4/sample-5s.mp4';
  document.getElementById('add-filename').value = 'sample-video.mp4';
  document.getElementById('add-referer').value = 'https://download.samplelib.com/';
  const adv = document.querySelector('details.advanced');
  if (adv) adv.open = true;
  return 'add modal opened';
})();
