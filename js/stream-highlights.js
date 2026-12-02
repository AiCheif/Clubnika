(() => {
  const panel = document.getElementById('moments');
  if (!panel) return;
  const search = document.getElementById('moments-search');
  const filters = document.getElementById('moments-filters');
  const list = document.getElementById('moments-grid');
  const count = document.getElementById('moments-count');
  const total = document.getElementById('moments-total');
  const more = document.getElementById('moments-more');
  const batchSize = 20;
  const isPrivateUrl = new URLSearchParams(location.search).get('private') === '1';
  const normalize = value => String(value || '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  const itemKey = item => item.id || `${item.videoId}-${item.start}`;
  const make = (tag, cls, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  };
  const filterMatches = (item, filter) => {
    switch (filter) {
      case 'funny': return item.category.startsWith('Юмор') || item.category === 'Импровизация';
      case 'curious': return ['Курьёз во время песни', 'Оговорка', 'Технический курьёз'].includes(item.category);
      case 'performance': return item.duringPerformance;
      case 'story': return ['История', 'Интересная история', 'Памятное событие'].includes(item.category);
      case 'touching': return item.category === 'Трогательный момент';
      default: return true;
    }
  };
  let items = [], result = [], shown = 0, limit = batchSize, filter = 'all', loaded = false, loading = false;
  let privateApi = null, privateLoading = false;

  function getVisibleItems() {
    return privateApi?.isDeleted
      ? items.filter(item => !privateApi.isDeleted(item))
      : items;
  }

  function row(item) {
    const link = make('a', 'moment-item');
    link.href = `https://www.youtube.com/watch?v=${item.videoId}&t=${item.start}s`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const date = item.date.split('-').reverse().join('.');
    link.dataset.videoId = item.videoId;
    link.dataset.videoType = 'short';
    link.dataset.start = String(item.start);
    link.dataset.videoTitle = item.title;
    link.dataset.videoMeta = date;
    link.setAttribute('aria-label', `${item.title} (${date}). ${item.description}`);

    const head = make('span', 'moment-head');
    head.append(
      make('strong', 'moment-title', item.title),
      make('span', 'moment-date', date)
    );

    link.append(head, make('span', 'moment-description', item.description));
    const node = privateApi?.wrapRow ? privateApi.wrapRow(link, item) : link;
    node.dataset.momentId = itemKey(item);
    return node;
  }

  function buildBatch(startIndex, batchCount = batchSize) {
    const fragment = document.createDocumentFragment();
    for (const item of result.slice(startIndex, startIndex + batchCount)) fragment.append(row(item));
    return fragment;
  }

  function appendBatch() {
    list.append(buildBatch(shown, batchSize));
    shown = Math.min(shown + batchSize, result.length);
    limit = Math.max(limit, shown);
    more.hidden = shown >= result.length;
  }

  function captureScrollAnchors() {
    const anchors = [];
    for (const el of list.children) {
      const id = el.dataset.momentId;
      if (!id) continue;
      const rect = el.getBoundingClientRect();
      if (rect.bottom > 0) {
        anchors.push({ id, top: rect.top });
        if (anchors.length >= 5) break;
      }
    }
    return anchors;
  }

  function restoreScrollAnchors(anchors, fallbackY) {
    for (const anchor of anchors) {
      for (const el of list.children) {
        if (el.dataset.momentId === anchor.id) {
          const delta = el.getBoundingClientRect().top - anchor.top;
          if (Math.abs(delta) > 1) {
            window.scrollTo({ top: Math.max(0, window.scrollY + delta), behavior: 'instant' });
          }
          return;
        }
      }
    }
    window.scrollTo({ top: fallbackY, behavior: 'instant' });
  }

  function removeRenderedItem(id, rowEl) {
    if (!loaded) return;
    const idx = result.findIndex(item => itemKey(item) === id);
    if (idx !== -1) {
      result.splice(idx, 1);
      if (idx < shown) shown--;
    }

    if (rowEl && rowEl.parentNode === list) {
      rowEl.remove();
    } else {
      for (const el of list.children) {
        if (el.dataset.momentId === id) {
          el.remove();
          break;
        }
      }
    }

    const visibleItems = getVisibleItems();
    count.textContent = `Найдено: ${result.length} из ${visibleItems.length}`;

    if (!result.length) {
      list.replaceChildren(make('p', 'moments-empty', 'Моменты не найдены. Попробуйте изменить запрос или категорию.'));
      shown = 0;
      more.hidden = true;
      return;
    }

    if (shown === 0) appendBatch();
    else more.hidden = shown >= result.length;
  }

  function render({ keepLimit = false, preserveScroll = false } = {}) {
    if (!loaded) return;
    const anchors = preserveScroll ? captureScrollAnchors() : [];
    const fallbackY = preserveScroll ? window.scrollY : 0;

    if (!keepLimit) limit = batchSize;

    const words = normalize(search.value).split(' ').filter(Boolean);
    const visibleItems = getVisibleItems();
    result = visibleItems.filter(item => filterMatches(item, filter) && words.every(word => item.searchKey.includes(word)));
    count.textContent = `Найдено: ${result.length} из ${visibleItems.length}`;

    if (!result.length) {
      list.replaceChildren(make('p', 'moments-empty', 'Моменты не найдены. Попробуйте изменить запрос или категорию.'));
      shown = 0;
      more.hidden = true;
      return;
    }

    shown = Math.min(limit, result.length);
    list.replaceChildren(buildBatch(0, shown));
    more.textContent = 'Показать ещё';
    more.hidden = shown >= result.length;

    if (preserveScroll) restoreScrollAnchors(anchors, fallbackY);
  }

  async function load() {
    if (loaded || loading) return;
    loading = true;
    more.hidden = true;
    count.textContent = 'Загрузка моментов…';
    try {
      const response = await fetch('data/stream-highlights.json', {cache: 'no-cache'});
      if (!response.ok) throw new Error('Highlights unavailable');
      const data = await response.json();
      if (!Array.isArray(data)) throw new Error('Invalid highlights');
      const seen = new Set();
      items = data.filter(item => item && /^[\w-]{11}$/.test(item.videoId) && typeof item.title === 'string' && typeof item.description === 'string' && typeof item.category === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.date) && Number.isSafeInteger(item.start) && Number.isSafeInteger(item.end) && item.start >= 0 && item.end > item.start).filter(item => {
        const key = `${item.videoId}-${item.start}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).map(item => ({...item, searchKey: normalize(`${item.title} ${item.description} ${item.category} ${item.date.split('-').reverse().join('.')}`)}));
      items.sort((a, b) => b.date.localeCompare(a.date) || a.start - b.start);
      total.querySelector('strong').textContent = items.length;
      total.hidden = false;
      loaded = true;
      render({ keepLimit: true, preserveScroll: true });
    } catch {
      count.textContent = 'Не удалось загрузить моменты. Попробуйте ещё раз.';
      more.textContent = 'Повторить загрузку';
      more.hidden = false;
    } finally {
      loading = false;
    }
  }

  async function loadPrivateMode() {
    if (!isPrivateUrl || privateApi || privateLoading) return;
    privateLoading = true;
    try {
      const mod = await import('./stream-highlights-private.js');
      privateApi = await mod.initHighlightsPrivate({
        panel,
        getItems: () => items,
        onRemoveItem: removeRenderedItem,
        onChange: opts => { if (loaded) render(opts); }
      });
      if (loaded) render({ keepLimit: true, preserveScroll: true });
    } catch (err) {
      console.error('Private mode failed:', err);
    } finally {
      privateLoading = false;
    }
  }

  filters.addEventListener('click', event => {
    const button = event.target.closest('button[data-filter]');
    if (!button) return;
    filter = button.dataset.filter;
    filters.querySelectorAll('button').forEach(el => {
      const active = el === button;
      el.classList.toggle('active', active);
      el.setAttribute('aria-pressed', String(active));
    });
    render();
  });
  search.addEventListener('input', () => render());
  more.addEventListener('click', () => loaded ? appendBatch() : load());
  document.addEventListener('video-tab-change', event => {
    if (event.detail.panelId === 'moments') {
      load();
      loadPrivateMode();
    }
  });
  if (!panel.hidden) {
    load();
    loadPrivateMode();
  }
})();