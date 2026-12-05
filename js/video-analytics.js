/* Video catalogue events for Google Tag Manager. A click is not a playback. */
(() => {
  if (location.protocol !== 'https:' || new URLSearchParams(location.search).get('demo') === '1') return;
  const tabs = document.querySelector('.video-tabs');
  if (!tabs) return;
  const fields = ['video_section', 'video_id', 'video_title', 'video_position', 'filter_type', 'filter_value', 'search_status'];
  const section = panel => ({translations: 'shorts', performances: 'performances', moments: 'moments'}[panel?.id] || panel?.dataset.videoSection);
  const currentSection = () => {
    const tab = tabs.querySelector('[aria-selected="true"]');
    return section(document.getElementById(tab?.getAttribute('aria-controls')));
  };
  const panelOf = el => el?.closest('[role="tabpanel"]');
  const clean = value => typeof value === 'string' ? value.trim().slice(0, 100) : null;
  const emit = (event, data = {}) => {
    if (!window.NikaCookieConsent?.allowsAnalytics()) return;
    const payload = {event, source_page: 'videos.html'};
    for (const field of fields) payload[field] = clean(data[field]);
    if (!payload.video_section) return;
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);
  };

  // Observe actual tab activation, including keyboard navigation and deep links.
  let previous;
  function tabView() {
    const active = currentSection();
    if (!active || active === previous) return;
    previous = active;
    emit('video_section_view', {video_section: active});
  }
  new MutationObserver(tabView).observe(tabs, {subtree: true, childList: true, attributes: true, attributeFilter: ['aria-selected']});
  tabView();

  function click(event) {
    const el = event.target;
    const panel = panelOf(el);
    const video_section = section(panel);
    if (!video_section || panel.hidden) return;
    const filter = el.closest('button[data-filter]');
    if (filter) {
      emit('video_filter', {video_section, filter_type: 'category', filter_value: filter.dataset.filter});
      return;
    }
    const link = el.closest('a[href]');
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (!['www.youtube.com', 'youtube.com', 'youtu.be'].includes(url.hostname)) return;
    const video_id = url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts\/)?([\w-]{11})\/?$/)?.[1];
    if (!video_id || !/^[\w-]{11}$/.test(video_id)) return;
    const video_title = link.dataset.videoTitle || link.querySelector('.short-copy strong')?.textContent || link.closest('.performance-card')?.querySelector('.performance-song')?.textContent || link.querySelector('strong')?.textContent;
    const video_position = url.searchParams.get('t');
    emit('video_click', {video_section, video_id, video_title, video_position});
  }
  document.addEventListener('click', click, true);
  document.addEventListener('auxclick', event => { if (event.button === 1) click(event); }, true);

  document.addEventListener('change', event => {
    const select = event.target;
    const panel = panelOf(select);
    if (!section(panel) || !select.matches('select')) return;
    emit('video_filter', {video_section: section(panel), filter_type: select.id.endsWith('-sort') ? 'sort' : 'song', filter_value: select.value || 'all'});
  });

  // Never transmit raw, user-entered search text. Report a public catalogue title
  // only when the settled results identify one song, otherwise report the outcome.
  const pending = new WeakMap();
  const last = new WeakMap();
  document.addEventListener('input', event => {
    const input = event.target;
    if (!input.matches('input[type="search"]')) return;
    const panel = panelOf(input);
    if (!section(panel)) return;
    clearTimeout(pending.get(input));
    if (!input.value.trim()) { last.delete(input); return; }
    pending.set(input, setTimeout(() => {
      if (panel.hidden || !input.value.trim()) return;
      const query = input.value.trim().toLocaleLowerCase('ru');
      if (query === last.get(input)) return;
      last.set(input, query);
      const titles = [...new Set([...panel.querySelectorAll('.short-card .short-copy strong, .performance-song, [data-video-title]')].map(el => el.dataset.videoTitle || el.textContent.trim()).filter(Boolean))];
      const exact = titles.find(title => title.toLocaleLowerCase('ru') === query);
      const title = exact || (titles.length === 1 ? titles[0] : null);
      emit('video_search', {video_section: section(panel), video_title: title, search_status: titles.length ? (title ? 'matched' : 'multiple') : 'no_results'});
    }, 900));
  });
})();
