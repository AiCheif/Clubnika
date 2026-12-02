(() => {
  'use strict';
  const base = 'https://clubnika-audio.aicheif.workers.dev';
  const $ = id => document.getElementById('audio-' + id);
  const audio = $('element'), dock = audio.closest('section');
  let tracks = [], visible = [], queue = [], index = -1, shuffle = false;
  let favorites = new Set();
  try { favorites = new Set(JSON.parse(localStorage.getItem('clubnika-audio-favorites') || '[]')); } catch {}
  const norm = value => String(value ?? '').trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
  const time = value => Number.isFinite(value) && value >= 0 ? `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}` : '0:00';
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('.') : value;
  const element = (tag, text, className) => { const el = document.createElement(tag); if (text != null) el.textContent = text; if (className) el.className = className; return el; };
  const button = (text, label, action) => { const el = element('button', text); el.type = 'button'; el.setAttribute('aria-label', label); el.addEventListener('click', action); return el; };
  function render() {
    const query = norm($('search').value), day = $('date').value;
    const onlyFavorites = $('favorites').getAttribute('aria-pressed') === 'true';
    visible = tracks.filter(t => (!day || t.date === day) && (!onlyFavorites || favorites.has(t.id)) && norm(`${t.title} ${t.artist}`).includes(query));
    visible.sort((a,b) => $('sort').value === 'newest' ? b.date.localeCompare(a.date) : a.title.localeCompare(b.title,'ru'));
    const groups = new Map();
    for (const t of visible) { const key = `${norm(t.title)}\n${norm(t.artist)}`; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(t); }
    const fragment = document.createDocumentFragment();
    for (const list of groups.values()) {
      const group = element('details', null, 'audio-group');
      const summary = element('summary', list[0].title + (list[0].artist ? ` — ${list[0].artist}` : ''));
      summary.append(element('small', `${list.length} исп.`)); group.append(summary);
      if (list.length === 1 || query) group.open = true;
      for (const t of list) {
        const row = element('div', null, 'audio-track');
        const info = element('div', null, 'audio-track-info');
        info.append(element('small', [date(t.date), time(t.duration)].filter(Boolean).join(' · ')));
        const favorite = button(favorites.has(t.id) ? '♥' : '♡', 'Избранное: ' + t.title, () => {
          if (favorites.has(t.id)) favorites.delete(t.id); else favorites.add(t.id);
          try { localStorage.setItem('clubnika-audio-favorites', JSON.stringify([...favorites])); } catch {}
          favorite.textContent = favorites.has(t.id) ? '♥' : '♡'; favorite.setAttribute('aria-pressed', String(favorites.has(t.id)));
          if (onlyFavorites) render();
        });
        favorite.setAttribute('aria-pressed', String(favorites.has(t.id)));
        row.append(button('▶', 'Слушать: ' + t.title, () => { queue = [...visible]; playTrack(queue.indexOf(t)); }), info, favorite);
        if (/^[\w-]{11}$/.test(t.videoId)) { const link = element('a', 'YouTube ↗'); link.href = `https://www.youtube.com/watch?v=${t.videoId}&t=${Math.max(0, Math.floor(t.startSeconds || 0))}s`; link.target = '_blank'; link.rel = 'noopener noreferrer'; row.append(link); }
        group.append(row);
      }
      fragment.append(group);
    }
    $('list').replaceChildren(fragment);
    $('status').textContent = `${groups.size} песен · ${visible.length} исполнений${visible.length ? '' : ' — ничего не найдено'}`;
  }
  async function load() {
    $('retry').hidden = true; $('status').textContent = 'Загрузка аудиотеки…';
    try {
      const response = await fetch(base + '/catalog.json'); if (!response.ok) throw Error(`HTTP ${response.status}`);
      const data = await response.json(); const items = Array.isArray(data) ? data : data.tracks;
      if (!Array.isArray(items)) throw Error('Некорректный каталог');
      tracks = items.filter(t => t && (t.message_id ?? t.id) != null && t.title).map(t => ({...t,id:String(t.message_id ?? t.id),title:String(t.title),artist:String(t.artist ?? ''),date:String(t.date ?? ''),duration:Number(t.duration),videoId:String(t.videoId ?? '')}));
      $('date').replaceChildren(new Option('Все эфиры', ''));
      for (const day of [...new Set(tracks.map(t => t.date).filter(Boolean))].sort().reverse()) $('date').append(new Option(date(day),day));
      render();
    } catch (error) { $('status').textContent = 'Не удалось загрузить аудиотеку. Проверьте подключение к интернету.'; $('retry').hidden = false; console.warn('Audio catalog:', error); }
  }
  function resume() { $('error').textContent = ''; audio.play().catch(() => { $('error').textContent = 'Не удалось начать воспроизведение. Нажмите ▶ ещё раз.'; }); }
  function playTrack(i) {
    if (i < 0 || i >= queue.length) return;
    index = i; const t = queue[i]; dock.hidden = false; document.body.classList.add('audio-playing');
    $('title').textContent = t.title; $('meta').textContent = [t.artist, date(t.date)].filter(Boolean).join(' · ');
    $('queue').textContent = `${i+1} / ${queue.length}`; audio.src = base + '/audio/' + encodeURIComponent(t.id); resume();
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') navigator.mediaSession.metadata = new MediaMetadata({title:t.title,artist:'Ника Моисеева',album:t.artist ? 'Кавер: ' + t.artist : 'Песни из эфиров',artwork:[{src:new URL('icon-192.png',location.href).href,sizes:'192x192',type:'image/png'}]});
  }
  function next() { if (index < 0) return; if (shuffle && queue.length > 1) playTrack((index + 1 + Math.floor(Math.random()*(queue.length-1))) % queue.length); else if(index+1 < queue.length) playTrack(index+1); }
  function prev() { if(audio.currentTime > 3) audio.currentTime=0; else playTrack(Math.max(0,index-1)); }
  function updateTime() { const duration = audio.duration; $('elapsed').textContent=time(audio.currentTime); $('duration').textContent=time(duration); $('seek').disabled=!Number.isFinite(duration); $('seek').value=Number.isFinite(duration)&&duration>0?audio.currentTime/duration*100:0; }
  function playbackState() { $('play').textContent=audio.paused?'▶':'❚❚'; $('play').setAttribute('aria-label',audio.paused?'Воспроизвести':'Пауза'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState=audio.paused?'paused':'playing'; }
  $('play').onclick=()=>audio.paused?resume():audio.pause(); $('next').onclick=next; $('prev').onclick=prev;
  $('shuffle').onclick=()=>{shuffle=!shuffle;$('shuffle').setAttribute('aria-pressed',String(shuffle));};
  $('repeat').onclick=()=>{audio.loop=!audio.loop;$('repeat').setAttribute('aria-pressed',String(audio.loop));};
  $('seek').oninput=()=>{if(Number.isFinite(audio.duration))audio.currentTime=Number($('seek').value)*audio.duration/100;};
  $('close').onclick=()=>{audio.pause();audio.removeAttribute('src');audio.load();index=-1;dock.hidden=true;document.body.classList.remove('audio-playing');if('mediaSession' in navigator)navigator.mediaSession.metadata=null;};
  for(const name of ['play','pause','ended']) audio.addEventListener(name,playbackState);
  for(const name of ['timeupdate','durationchange','loadedmetadata']) audio.addEventListener(name,updateTime);
  audio.addEventListener('ended',next);
  audio.addEventListener('error',()=>{if(index>=0)$('error').textContent='Аудиозапись недоступна. Попробуйте другую песню.';});
  $('search').addEventListener('input',render); $('date').onchange=render; $('sort').onchange=render;
  $('favorites').onclick=()=>{$('favorites').setAttribute('aria-pressed',String($('favorites').getAttribute('aria-pressed')!=='true'));render();};
  $('retry').onclick=load;
  if ('mediaSession' in navigator) {
    for(const [action,handler] of Object.entries({play:resume,pause:()=>audio.pause(),previoustrack:prev,nexttrack:next,seekto:d=>{if(Number.isFinite(audio.duration)) audio.currentTime=Math.max(0,Math.min(audio.duration,d.seekTime));}})) { try {navigator.mediaSession.setActionHandler(action,handler);}catch{} }
  }
  load();
})();
