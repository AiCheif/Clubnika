(() => {
  const block = document.getElementById('song-popularity');
  const facade = document.querySelector('.song-video-facade[data-video-type="short"]');
  if (!block || !facade) return;
  const valid = value => Number.isSafeInteger(value) && value >= 0;
  const format = new Intl.NumberFormat('ru-RU');
  const render = (kind, count) => {
    if (!valid(count)) return;
    block.querySelector('[data-views="'+kind+'"]').textContent = format.format(count);
    block.querySelector('[data-views-row="'+kind+'"]').hidden = false;
    block.hidden = false;
  };
  const youtube = typeof shortsCatalog !== 'undefined'
    ? shortsCatalog.items.find(item => item.id === facade.dataset.videoId)?.views
    : undefined;
  render('youtube', youtube);
  async function loadVK() {
    try {
      const url = new URL(facade.dataset.vkUrl);
      if (url.origin !== 'https://vkvideo.ru' || url.pathname !== '/video_ext.php') return;
      const id = url.searchParams.get('oid')+'_'+url.searchParams.get('id');
      if (!/^-\d+_\d+$/.test(id)) return;
      const response = await fetch('data/vk-clips.json', {cache:'no-cache'});
      if (!response.ok) return;
      const catalog = await response.json();
      const vk = catalog.items.find(item => item.id === id)?.views;
      render('vk', vk);
      if (valid(youtube) && valid(vk)) render('total', youtube + vk);
    } catch { /* Missing statistics should not prevent playback. */ }
  }
  loadVK();
})();
