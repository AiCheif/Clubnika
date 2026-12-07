(() => {
  const tabs = [...document.querySelectorAll('.video-tabs [role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  if (!tabs.length || panels.some(panel => !panel) || !panels.some(panel => panel.id === 'performances')) return;
  const search = document.getElementById('performances-search');
  const sort = document.getElementById('performances-sort');
  const list = document.getElementById('performances-list');
  const count = document.getElementById('performances-count');
  const total = document.getElementById('performances-total');
  const more = document.getElementById('performances-more');
  const platformButtons = [...document.querySelectorAll('[data-catalog-platform]')];
  const formatCount = new Intl.NumberFormat('ru-RU');
  const normalize = text => String(text || '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  const dateFormat = new Intl.DateTimeFormat('ru-RU', {day:'2-digit', month:'2-digit', year:'numeric', timeZone:'Europe/Moscow'});
  const make = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  let groups = [], loaded = false, loading = false, limit = 20;
  let selectedKey = null, expanded = null;

  function coverFor(stream) {
    const cover = typeof stream.cover === 'string' ? stream.cover : '';
    const localPath = `img/stream-covers/${stream.videoId}.`;
    if (cover.startsWith(localPath) && /^(?:jpe?g|png|webp|avif)$/i.test(cover.slice(localPath.length))) return cover;
    if (/^https:\/\/(?:i\.ytimg\.com|img\.youtube\.com)\//i.test(cover)) return cover;
    return `https://i.ytimg.com/vi/${stream.videoId}/hqdefault.jpg`;
  }

  function collapseExpanded() {
    if (!expanded) return;
    expanded.header.setAttribute('aria-expanded','false');
    expanded.card.classList.remove('is-open');
    expanded.dates.hidden = true;
    expanded.dates.replaceChildren();
    expanded = null;
    selectedKey = null;
  }

  function expandGroup(group, card, header, dates) {
    collapseExpanded();
    selectedKey = group.id;
    expanded = {card,header,dates};
    header.setAttribute('aria-expanded','true');
    card.classList.add('is-open');
    const fragment = document.createDocumentFragment();
    for (const entry of group.entries) {
      const date = entry.date ? dateFormat.format(new Date(entry.date)) : 'Дата неизвестна';
      const link = make('a','performance-link');
      const vk = window.NikaVideoPreference?.find(entry.videoId,entry.seconds);
      link.href = vk?.url || `https://www.youtube.com/watch?v=${entry.videoId}&t=${entry.seconds}s`;
      link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.dataset.videoPlatform = vk ? 'vk' : 'youtube';
      link.dataset.videoId = entry.videoId;link.dataset.start = String(entry.seconds);
      link.dataset.videoType = 'stream';
      link.dataset.videoTitle = `${group.song} — ${group.artist}`;
      link.dataset.videoMeta = `Эфир от ${date}`;
      link.setAttribute('aria-label', `${group.song}: смотреть исполнение (${date})`);
      link.title = `${date} · ${vk?'VK Видео':'YouTube'}`;
      link.setAttribute('aria-label',`${link.getAttribute('aria-label')} — ${vk?'VK Видео':'YouTube'}`);
      const preview = make('span','performance-preview');
      const image = make('img'); image.alt = ''; image.loading = 'lazy'; image.decoding = 'async';
      const fallback = `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`;
      image.addEventListener('error',()=>{
        if (image.src !== fallback) image.src = fallback;
        else image.hidden = true;
      });
      image.src = entry.cover;
      preview.append(image);
      preview.append(make('span','performance-platform',vk?'VK Видео':'YouTube'));
      link.append(preview,make('span','performance-entry-date',date));
      fragment.append(link);
    }
    dates.replaceChildren(fragment);
    dates.hidden = false;
  }

  function render() {
    if (!loaded) return;
    window.NikaVideoPreference?.setCatalogCounts('performances',{youtube:groups.length,vk:window.NikaVideoPreference.linksReady()?groups.filter(group=>group.entries.some(entry=>window.NikaVideoPreference.findMatch(entry.videoId,entry.seconds))).length:null});
    const isVk = window.NikaVideoPreference?.get()==='vk';
    const available = isVk ? groups.map(group=>{
      const entries=group.entries.filter(entry=>window.NikaVideoPreference.find(entry.videoId,entry.seconds));
      return {...group,entries,latest:entries.length ? Date.parse(entries[0].date)||0 : 0};
    }).filter(group=>group.entries.length) : groups;
    total.querySelector('strong').textContent = available.reduce((n,g)=>n+g.entries.length,0);
    document.getElementById('performances-tab-count').textContent = formatCount.format(available.length);
    const words = normalize(search.value).split(' ').filter(Boolean);
    const filtered = available.filter(group => words.every(word => group.searchKey.includes(word)));
    filtered.sort((a,b) => sort.value === 'newest' ? b.latest-a.latest : sort.value === 'count' ? b.entries.length-a.entries.length || a.song.localeCompare(b.song,'ru') : a.song.localeCompare(b.song,'ru') || a.artist.localeCompare(b.artist,'ru'));
    const fragment = document.createDocumentFragment();
    const previouslySelected = selectedKey;
    expanded = null;
    selectedKey = null;
    for (const [index,group] of filtered.slice(0,limit).entries()) {
      const card = make('article','performance-card');
      const header = make('button','performance-card-header'); header.type = 'button';
      header.setAttribute('aria-expanded','false');
      const copy = make('span','performance-card-copy');
      copy.append(make('span','performance-song',group.song),make('span','performance-artist',group.artist));
      const toggle = make('span','performance-toggle'); toggle.setAttribute('aria-hidden','true');
      header.append(copy,make('span','performance-count',`${group.entries.length} ${group.entries.length%10>=2 && group.entries.length%10<=4 && !(group.entries.length%100>=12 && group.entries.length%100<=14) ? 'раза' : 'раз'}`),toggle);
      const dates = make('div','performance-dates');
      dates.id = `performance-details-${index}`;
      dates.hidden = true;
      header.setAttribute('aria-controls',dates.id);
      header.addEventListener('click',()=>{
        if (selectedKey === group.id) collapseExpanded();
        else expandGroup(group,card,header,dates);
      });
      card.append(header);
      const songPage=window.NikaPerformancePages?.[group.id];
      if(songPage&&/^music\/[a-z0-9-]+\.html$/.test(songPage)){
        const info=make('a','performance-song-info','О песне →');
        info.href=songPage;
        info.setAttribute('aria-label',`О песне: ${group.song}`);
        card.append(info);
      }
      card.append(dates); fragment.append(card);
      if (previouslySelected === group.id) expandGroup(group,card,header,dates);
    }
    list.replaceChildren(fragment);
    count.textContent = filtered.length ? `Найдено: ${filtered.length} из ${available.length} песен · ${filtered.reduce((n,g)=>n+g.entries.length,0)} исполнений` : !available.length && isVk ? 'Нет доступных исполнений в VK Видео. Попробуйте YouTube.' : 'Песни не найдены. Попробуйте изменить запрос.';
    more.hidden = filtered.length <= limit;
  }

  async function load() {
    if (loaded || loading) return;
    loading = true;
    count.textContent = 'Загрузка архива…';
    try {
      const response = await fetch('data/performances.json',{cache:'no-cache'});
      if (!response.ok) throw new Error('Archive unavailable');
      const streams = await response.json();
      await window.NikaVideoPreference?.loadLinks();
      const map = new Map();
      for (const stream of streams) {
        if (!/^[\w-]{11}$/.test(stream.videoId)) continue;
        const date = stream.date && Number.isFinite(Date.parse(stream.date)) ? stream.date : null;
        const cover = coverFor(stream);
        for (const item of stream.performances || []) {
          if (!item.song || !item.artist || !Number.isSafeInteger(item.seconds) || item.seconds < 0) continue;
          const artist = item.artist.replace(/\s*\(авторская(?: песня)?\)\s*$/i,'').trim();
          const nameKey = normalize(item.song)+' | '+normalize(artist);
          const songId = item.songId == null ? '' : String(item.songId).trim();
          const key = songId ? `id:${songId}` : `name:${nameKey}`;
          if (!map.has(key)) map.set(key,{id:key,searchKey:nameKey,song:item.song,artist,entries:[],latest:0});
          const group = map.get(key);
          const searchable = normalize([item.song,item.artist,item.sourceSong,item.sourceArtist].filter(Boolean).join(' '));
          if (searchable && !group.searchKey.includes(searchable)) group.searchKey += ` ${searchable}`;
          if (group.entries.some(entry=>entry.videoId===stream.videoId && entry.seconds===item.seconds)) continue;
          group.entries.push({videoId:stream.videoId,date,seconds:item.seconds,cover});
          group.latest = Math.max(group.latest,date ? Date.parse(date) : 0);
        }
      }
      groups = [...map.values()];
      for (const group of groups) group.entries.sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0)||a.seconds-b.seconds);
      total.querySelector('strong').textContent = groups.reduce((n,g)=>n+g.entries.length,0);
      total.hidden = false;
      loaded = true;
      render();
    } catch { count.textContent = 'Не удалось загрузить архив. Попробуйте открыть вкладку ещё раз.'; }
    finally { loading = false; }
  }

  function activate(index, updateUrl = true) {
    tabs.forEach((tab,i)=>{tab.setAttribute('aria-selected',String(i===index));tab.tabIndex=i===index?0:-1;panels[i].hidden=i!==index;});
    const panelId = panels[index].id;
    syncPlatform();
    if (panelId==='performances') load(); else collapseExpanded();
    if (updateUrl) {
      const url = new URL(location.href);
      if (panelId==='translations') url.searchParams.delete('view'); else url.searchParams.set('view',panelId);
      history.replaceState(history.state,'',url);
    }
    document.dispatchEvent(new CustomEvent('video-tab-change',{detail:{panelId}}));
  }
  tabs.forEach((tab,index)=>{
    tab.addEventListener('click',()=>activate(index));
    tab.addEventListener('keydown',event=>{
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
      activate(next);tabs[next].focus();
    });
  });
  search.addEventListener('input',()=>{limit=20;render();});
  sort.addEventListener('change',()=>{limit=20;render();});
  more.addEventListener('click',()=>{limit+=20;render();});
  function syncPlatform() {
    const value=window.NikaVideoPreference?.get()||'youtube';
    platformButtons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.catalogPlatform===value)));
    const settingsPicker=document.getElementById('video-platform-picker');
    if(settingsPicker)settingsPicker.value=value;
  }
  platformButtons.forEach(button=>button.addEventListener('click',()=>window.NikaVideoPreference?.set(button.dataset.catalogPlatform)));
  syncPlatform();
  document.addEventListener('clubnika:video-platform-change',async()=>{
    syncPlatform();
    limit=20;
    if(window.NikaVideoPreference?.get()==='vk'){
      document.getElementById('performances-tab-count').textContent='…';
      if(loaded){collapseExpanded();list.replaceChildren();more.hidden=true;total.hidden=true;count.textContent='Загрузка исполнений VK Видео…';}
      await window.NikaVideoPreference.loadLinks();
    }
    if(loaded){total.hidden=false;render();}
  });
  const params = new URLSearchParams(location.search);
  const initial = panels.findIndex(panel => panel.id === params.get('view'));
  if (initial>=0) {
    if (panels[initial].id==='performances') search.value=params.get('q')||'';
    activate(initial,false);
  }
  load();
})();
