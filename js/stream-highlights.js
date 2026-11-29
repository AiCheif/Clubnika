(() => {
  const panel = document.getElementById('moments');
  if (!panel) return;
  const search = document.getElementById('moments-search');
  const filters = document.getElementById('moments-filters');
  const grid = document.getElementById('moments-grid');
  const count = document.getElementById('moments-count');
  const total = document.getElementById('moments-total');
  const more = document.getElementById('moments-more');
  const batchSize = 12;
  const normalize = value => String(value || '').toLocaleLowerCase('ru-RU').replace(/ё/g,'е').replace(/\s+/g,' ').trim();
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const filterMatches = (item, filter) => {
    switch (filter) {
      case 'funny': return item.category.startsWith('Юмор') || item.category === 'Импровизация';
      case 'curious': return ['Курьёз во время песни','Оговорка','Технический курьёз'].includes(item.category);
      case 'performance': return item.duringPerformance;
      case 'story': return ['История','Интересная история','Памятное событие'].includes(item.category);
      case 'touching': return item.category === 'Трогательный момент';
      default: return true;
    }
  };
  const formatTime = seconds => {
    const h = Math.floor(seconds / 3600), m = Math.floor(seconds / 60) % 60, s = seconds % 60;
    return h ? `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}` : `${m}:${String(s).padStart(2,'0')}`;
  };
  let items = [], result = [], shown = 0, filter = 'all', loaded = false, loading = false;

  function card(item) {
    const link = make('a','moment-card');
    link.href = `https://www.youtube.com/watch?v=${item.videoId}&t=${item.start}s`;
    link.target = '_blank'; link.rel = 'noopener noreferrer';
    link.dataset.videoTitle = item.title;
    const date = item.date.split('-').reverse().join('.');
    const timestamp = formatTime(item.start);
    link.setAttribute('aria-label',`${item.title}. ${item.description} ${date}, ${timestamp}. Смотреть на YouTube (новая вкладка)`);
    const preview = make('span','moment-preview');
    const image = make('img');
    image.alt = ''; image.loading = 'lazy'; image.decoding = 'async';
    const covers = [`data/stream-covers/${item.videoId}.webp`,`data/stream-covers/${item.videoId}.jpg`,`https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`];
    let coverIndex = 0;
    image.addEventListener('error',()=>{
      if (++coverIndex < covers.length) image.src = covers[coverIndex];
      else image.hidden = true;
    });
    image.src = covers[coverIndex];
    const play = make('span','moment-play','▶'); play.setAttribute('aria-hidden','true');
    preview.append(image,play,make('span','moment-time',timestamp));
    const copy = make('span','moment-copy');
    copy.append(make('span','moment-category',item.category),make('strong','moment-title',item.title),make('span','moment-description',item.description),make('span','moment-date',`${date} · фрагмент ${formatTime(item.end-item.start)}`));
    link.append(preview,copy);
    return link;
  }

  function appendBatch() {
    const fragment = document.createDocumentFragment();
    for (const item of result.slice(shown,shown+batchSize)) fragment.append(card(item));
    grid.append(fragment);
    shown = Math.min(shown+batchSize,result.length);
    more.hidden = shown >= result.length;
  }

  function render() {
    if (!loaded) return;
    const words = normalize(search.value).split(' ').filter(Boolean);
    result = items.filter(item=>filterMatches(item,filter)&&words.every(word=>item.searchKey.includes(word)));
    grid.replaceChildren(); shown = 0;
    count.textContent = `Найдено: ${result.length} из ${items.length}`;
    if (!result.length) {
      grid.append(make('p','moments-empty','Моменты не найдены. Попробуйте изменить запрос или категорию.'));
      more.hidden = true;
      return;
    }
    more.textContent = 'Показать ещё';
    appendBatch();
  }

  async function load() {
    if (loaded || loading) return;
    loading = true;
    more.hidden = true;
    count.textContent = 'Загрузка моментов…';
    try {
      const response = await fetch('data/stream-highlights.json',{cache:'no-cache'});
      if (!response.ok) throw new Error('Highlights unavailable');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Invalid highlights');
      const seen = new Set();
      items = data.filter(item=>item && /^[\w-]{11}$/.test(item.videoId) && typeof item.title==='string' && typeof item.description==='string' && typeof item.category==='string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isSafeInteger(item.start) && Number.isSafeInteger(item.end) && item.start>=0 && item.end>item.start).filter(item=>{
        const key = `${item.videoId}-${item.start}`;
        if (seen.has(key)) return false;
        seen.add(key); return true;
      }).map(item=>({...item,searchKey:normalize(`${item.title} ${item.description} ${item.category} ${item.date.split('-').reverse().join('.')}`)}));
      items.sort((a,b)=>b.date.localeCompare(a.date)||a.start-b.start);
      total.querySelector('strong').textContent = items.length;
      total.hidden = false;
      loaded = true;
      render();
    } catch {
      count.textContent = 'Не удалось загрузить моменты. Попробуйте ещё раз.';
      more.textContent = 'Повторить загрузку'; more.hidden = false;
    } finally { loading = false; }
  }

  filters.addEventListener('click',event=>{
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    filter = button.dataset.filter;
    filters.querySelectorAll('button').forEach(el=>{
      const active = el===button;
      el.classList.toggle('active',active); el.setAttribute('aria-pressed',String(active));
    });
    render();
  });
  search.addEventListener('input',render);
  more.addEventListener('click',()=>loaded?appendBatch():load());
  document.addEventListener('video-tab-change',event=>{if(event.detail.panelId==='moments') load();});
  if (!panel.hidden) load();
})();
