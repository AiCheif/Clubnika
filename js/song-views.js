(() => {
  const block = document.getElementById('song-popularity');
  if (!block) return;
  const ids = kind => (block.dataset[kind + 'Ids'] || '').split(',').filter(Boolean);
  const format = new Intl.NumberFormat('ru-RU');
  const valid = value => Number.isSafeInteger(value) && value >= 0;
  const sum = (items, selected) => {
    if (!selected.length) return null;
    const byId = new Map(items.map(item => [item.id, item.views]));
    const views = selected.map(id => byId.get(id));
    return views.every(valid) ? views.reduce((a,b) => a+b, 0) : null;
  };
  const render = (kind, count) => {
    const row = block.querySelector('[data-views-row="'+kind+'"]');
    row.hidden = !valid(count);
    if (!row.hidden) block.querySelector('[data-views="'+kind+'"]').textContent = format.format(count);
  };
  const youtubeIds = ids('youtube'), vkIds = ids('vk');
  let youtube = typeof shortsCatalog !== 'undefined' ? sum(shortsCatalog.items, youtubeIds) : null;
  let vk = null;
  // Keep the generated snapshot if refreshing the catalog fails (including offline).
  const snapshot = kind => {
    const row = block.querySelector('[data-views-row="'+kind+'"]');
    return row.hidden ? null : Number(row.dataset.count);
  };
  youtube ??= snapshot('youtube');
  vk = snapshot('vk');
  function update() {
    render('youtube',youtube); render('vk',vk);
    render('total',valid(youtube)&&valid(vk)?youtube+vk:null);
    block.hidden = !valid(youtube)&&!valid(vk);
  }
  update();
  if (vkIds.length) fetch('data/vk-clips.json',{cache:'no-cache'}).then(response => {
    if (!response.ok) throw Error('VK catalog unavailable');
    return response.json();
  }).then(catalog => { vk = sum(catalog.items,vkIds); update(); }).catch(() => {});
})();
