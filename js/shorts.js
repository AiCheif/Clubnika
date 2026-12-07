(() => {
  const grid = document.getElementById('shorts-grid');
  if (typeof shortsCatalog === 'undefined') return;
  const {items, updated} = shortsCatalog;
  const manualTitles = Object.assign(Object.create(null), shortsCatalog.manualTitles || {});
  const getManualTitle = item => (manualTitles[item.id] || item.customTitle || '').trim();
  const getDisplayTitle = item => getManualTitle(item) || (item.platform === 'vk' ? item.title : item.song || item.title);

  const channelOrder = new Map((shortsCatalog.chronology || []).map((id, index) => [id, index]));
  const newestFirst = (a, b) => (channelOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (channelOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER);
  const countFormat = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 1});
  const formatViews = n => n >= 1000000 ? `${countFormat.format(n / 1000000)} млн` : n >= 1000 ? `${countFormat.format(n / 1000)} тыс.` : countFormat.format(n);
  const heroViews = document.getElementById('hero-views');
  if (heroViews) heroViews.textContent = formatViews(items.reduce((sum, item) => sum + (Number.isFinite(item.views) ? item.views : 0), 0));
  if (!grid) return;
  const tabCount = document.getElementById('shorts-tab-count');
  const platformNotice = document.getElementById('video-platform-notice');
  const isVk = () => !!tabCount && window.NikaVideoPreference?.get() === 'vk';
  let vkClips = [], vkPending = null, vkReady = false, vkError = false;
  function loadVkClips() {
    if (vkReady) return Promise.resolve();
    vkError = false;
    if (!vkPending) vkPending = window.NikaVideoPreference.loadVkClips().then(items => {
      vkClips = items;
      vkReady = true;
    }).catch(()=>{vkPending=null;vkError=true;});
    return vkPending;
  }
  const category = item => !item.type ? 'Без категории' : item.type === 'personal' ? 'Личное' : item.type === 'original' ? 'Авторская песня' : item.type === 'cover' ? 'Кавер' : 'Перевод песни';
  const make = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  };

  function card(item, animate = false) {
    const manualTitle = getManualTitle(item);
    const displayTitle = getDisplayTitle(item);
    const link = make('a', animate ? 'short-card is-new' : 'short-card');
    const vk = item.platform === 'vk';
    link.href = vk ? item.url : `https://www.youtube.com/shorts/${item.id}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.dataset.videoId = item.id;
    link.dataset.videoPlatform = vk ? 'vk' : 'youtube';
    link.dataset.videoType = 'short';
    link.dataset.videoTitle = displayTitle;
    link.dataset.videoMeta = category(item);
    const preview = make('span', 'short-preview');
    const img = make('img');
    const fallback = vk ? 'img/vk-clips-placeholder.svg' : `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
    img.src = item.thumbnail || fallback;
    img.addEventListener('error', () => { if (img.src !== new URL(fallback,document.baseURI).href) img.src = fallback; }, {once: true});
    img.alt = '';
    img.loading = 'lazy';
    preview.append(img, make('span', 'short-badge', vk ? 'VK Клипы' : 'Shorts'));
    const copy = make('span', 'short-copy');
    copy.append(make('span', 'short-category', category(item)), make('strong', '', displayTitle));
    if (!vk && !manualTitle && item.song && item.title && item.title !== item.song) {
      copy.append(make('span', 'short-category', item.title));
    }
    const views = item.views;
    if (Number.isFinite(views)) copy.append(make('span', 'short-views', `${formatViews(views)} просмотров`));
    link.append(preview, copy);
    const songPage = window.NikaSongPages?.[item.id];
    if (songPage && /^music\/[a-z0-9-]+\.html$/.test(songPage)) {
      const wrapper = make('div', 'short-card-with-info');
      const info = make('a', 'short-song-info', 'О песне →');
      info.href = songPage;
      info.setAttribute('aria-label', `О песне: ${displayTitle}`);
      wrapper.append(link, info);
      return wrapper;
    }
    return link;
  }

  const filters = document.getElementById('shorts-filters');
  const unclassified = filters ? make('button','filter-btn','Без категории') : null;
  if(unclassified){unclassified.type='button';unclassified.dataset.filter='unclassified';unclassified.hidden=true;filters.append(unclassified);}
  const search = document.getElementById('shorts-search');
  const sort = document.getElementById('shorts-sort');
  const count = document.getElementById('shorts-count');
  const songFilter = document.getElementById('shorts-song');
  const requested = new URLSearchParams(location.search).get('type');
  let filter = filters && ['original', 'cover', 'translation', 'personal'].includes(requested) ? requested : 'all';

  const batchSize = 20;
  let currentResult = [];
  let renderedCount = 0;

  const byViews = (a, b) => (b.views ?? -1) - (a.views ?? -1);
  const popular = items.filter(item => Number.isFinite(item.views)).sort(byViews);
  const featured = popular.filter(item => ['translation', 'cover'].includes(item.type)).slice(0, 4);
  const displayed = filters ? items : featured;

  const total = document.getElementById('shorts-total-number');
  const date = document.getElementById('shorts-updated');
  const totalLabel = total?.nextElementSibling;
  const originalTotalLabel = totalLabel?.textContent;
  if (total) total.textContent = formatViews(displayed.reduce((sum, item) => sum + (Number.isFinite(item.views) ? item.views : 0), 0));

  const daily = document.getElementById('my-music');
  const songLinks = window.NikaSiteConfig?.originalSongLinks;
  if (heroViews && daily && songLinks) {
    const songs = Object.keys(songLinks).filter(song => items.some(i => i.type === 'original' && i.song === song));
    if (songs.length) {
      const parts = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date());
      const dateParts = Object.fromEntries(parts.map(p => [p.type, p.value]));
      const day = Math.floor(Date.UTC(+dateParts.year, +dateParts.month - 1, +dateParts.day) / 86400000);
      const song = songs[day % songs.length];
      const item = items.filter(i => i.type === 'original' && i.song === song).sort(byViews)[0];
      const link = make('a', 'daily-song');
      link.href = songLinks[song];
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const img = make('img');
      img.src = item.thumbnail || `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
      img.alt = '';
      img.loading = 'lazy';
      const text = make('span', 'daily-song-copy');
      text.append(make('small', '', 'ПЕСНЯ ДНЯ'), make('strong', '', song));
      link.append(img, text, make('span', 'daily-song-action', '♪ Слушать'));
      daily.querySelector('#original-chips')?.before(link);
    }
  }

  if (date) date.textContent = `На ${updated}`;

  const sentinel = make('div', 'shorts-sentinel');
  sentinel.setAttribute('aria-hidden', 'true');
  const loadMoreWrap = make('div', 'shorts-load-more');
  const loadMoreBtn = make('button', 'outline', 'Показать ещё');
  loadMoreBtn.type = 'button';
  loadMoreWrap.append(loadMoreBtn);
  loadMoreWrap.hidden = true;

  if (filters) {
    grid.after(sentinel, loadMoreWrap);
  }

  function updateLoadMoreState() {
    if (!filters) return;
    const remaining = currentResult.length - renderedCount;
    loadMoreWrap.hidden = remaining <= 0;
    if (remaining > 0) {
      loadMoreBtn.textContent = `Показать ещё (${Math.min(batchSize, remaining)})`;
    }
  }

  function appendNextBatch(animate = true) {
    if (renderedCount >= currentResult.length) {
      updateLoadMoreState();
      return;
    }
    const nextSlice = currentResult.slice(renderedCount, renderedCount + batchSize);
    grid.append(...nextSlice.map(item => card(item, animate)));
    renderedCount += nextSlice.length;
    updateLoadMoreState();
  }

  loadMoreBtn.addEventListener('click', () => appendNextBatch(true));

  if (filters && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        appendNextBatch(true);
      }
    }, {rootMargin: '0px 0px 320px 0px'});
    observer.observe(sentinel);
  }

  if (songFilter) {
    const availableSongs = new Set(items.filter(i => i.type === 'original').map(i => i.song).filter(Boolean));
    const releaseTitle = window.NikaSiteConfig?.release?.title;
    if (releaseTitle) availableSongs.add(releaseTitle);
    const releaseOrder = window.NikaSiteConfig?.originalSongOrder || [];
    const orderedSongs = [...releaseOrder.filter(song => availableSongs.delete(song)), ...availableSongs];
    for (const song of orderedSongs) {
      const option = make('option', '', song);
      option.value = song;
      songFilter.append(option);
    }
    const requestedSong = new URLSearchParams(location.search).get('song');
    if (filter === 'original' && [...songFilter.options].some(option => option.value === requestedSong)) {
      songFilter.value = requestedSong;
    }
    songFilter.addEventListener('change', () => render());
  }

  function syncFilters() {
    filters?.querySelectorAll('button').forEach(el => {
      const active = el.dataset.filter === filter;
      el.classList.toggle('active', active);
      el.setAttribute('aria-pressed', String(active));
    });
    if (songFilter) {
      songFilter.closest('label').hidden = filter !== 'original';
      if (filter !== 'original') songFilter.value = '';
    }
  }

  function render(animate = false) {
    const available = isVk() ? vkClips : displayed;
    if(unclassified)unclassified.hidden=!available.some(item=>!item.type);
    if(tabCount)window.NikaVideoPreference?.setCatalogCounts('translations',{youtube:displayed.length,vk:vkReady?vkClips.length:null});
    if (tabCount) tabCount.textContent = isVk()&&!vkReady ? '…' : new Intl.NumberFormat('ru-RU').format(available.length);
    if (platformNotice) {
      platformNotice.hidden = !isVk() || vkReady || document.getElementById('translations')?.hidden;
      platformNotice.textContent = vkError ? 'Не удалось загрузить каталог VK Клипов. Попробуйте переключить площадку ещё раз.' : 'Загрузка каталога VK Клипов…';
    }
    if (total && tabCount) total.textContent = isVk() && !vkReady ? '…' : formatViews(available.reduce((sum,item)=>sum+(Number.isFinite(item.views)?item.views:0),0));
    if (totalLabel && tabCount) totalLabel.textContent = isVk() ? 'просмотров клипов VK в коллекции' : originalTotalLabel;
    if (date && tabCount) date.hidden = isVk();
    const query = (search?.value || '').trim().toLocaleLowerCase('ru');
    currentResult = available.filter(item =>
      (filter === 'all' || item.type === filter || (filter === 'unclassified' && !item.type)) &&
      (!songFilter?.value || item.song === songFilter.value) &&
      `${getManualTitle(item)} ${item.title} ${item.song || ''} ${item.search || ''} ${item.description || ''}`.toLocaleLowerCase('ru').includes(query)
    );
    currentResult.sort(
      sort?.value === 'newest' ? (isVk() ? (a,b)=>a.order-b.order : newestFirst) :
      sort?.value === 'title' ? (a, b) => getDisplayTitle(a).localeCompare(getDisplayTitle(b), 'ru') :
      byViews
    );

    grid.replaceChildren();
    renderedCount = 0;
    grid.setAttribute('aria-busy',String(isVk()&&!vkReady&&!vkError));

    if (isVk() && !vkReady) {
      loadMoreWrap.hidden = true;
      if(!vkError)for(let i=0;i<5;i++){
        const skeleton=make('div','short-card short-skeleton');skeleton.setAttribute('aria-hidden','true');
        skeleton.append(make('div','short-preview'),make('div','short-copy'));grid.append(skeleton);
      }
    } else if (!currentResult.length) {
      grid.append(make('p', 'empty', 'Ничего не найдено. Попробуйте изменить запрос.'));
      loadMoreWrap.hidden = true;
    } else if (!filters) {
      grid.append(...currentResult.map(item => card(item, false)));
    } else {
      appendNextBatch(animate);
    }

    if (count) count.textContent = isVk()&&!vkReady?'':`Найдено: ${currentResult.length} из ${available.length}`;
  }

  filters?.addEventListener('click', event => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    filter = button.dataset.filter;
    syncFilters();
    render();
  });

  search?.addEventListener('input', () => render());
  sort?.addEventListener('change', () => render());
  let platformRenderToken=0;
  async function syncPlatform(){
    const token=++platformRenderToken;
    const channelLink=document.getElementById('shorts-channel-link');
    if(channelLink){channelLink.href=isVk()?'https://vk.ru/nikamoiseevaa':'https://www.youtube.com/@nikamoiseeva/shorts';channelLink.textContent=isVk()?'Сообщество Ники в VK →':'Все Shorts на YouTube →';}
    if(filter==='unclassified'){filter='all';syncFilters();}
    if (isVk()&&!vkReady) { render(); await loadVkClips(); }
    if(token===platformRenderToken)render(true);
  }
  if (tabCount) {
    document.addEventListener('clubnika:video-platform-change',syncPlatform);
    document.addEventListener('video-tab-change',()=>{if(platformNotice)platformNotice.hidden=!isVk()||vkReady||document.getElementById('translations')?.hidden;});
  }
  syncFilters();
  syncPlatform();
  if(tabCount&&!isVk())loadVkClips().then(()=>window.NikaVideoPreference?.setCatalogCounts('translations',{youtube:displayed.length,vk:vkReady?vkClips.length:null}));
  fetch('data/shorts-titles.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{}).then(titles=>{for(const [id,title] of Object.entries(titles||{}))if(typeof title==='string'&&title.trim())manualTitles[id]=title.trim();render();}).catch(()=>{});
})();
