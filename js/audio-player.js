(() => {
  'use strict';
  const base = 'https://clubnika-audio.aicheif.workers.dev';
  const $ = id => document.getElementById('audio-' + id);
  const audio = $('element'), dock = audio.closest('section');
  let tracks = [], visible = [], queue = [], index = -1, shuffle = false;
  let groups = [], shown = 0, searchTimer, catalogOffline = false, mode='songs', queueMode='songs';
  const pageSize = 50;
  let history = [], remaining = new Set(), repeat = 'off', lastSave = 0, pendingSeek = null;
  let retryTimer=0,retryAttempts=0,retryPosition=0,wantsPlayback=false,noticeTimer=0;
  const store = {get(key, fallback) {try {return JSON.parse(localStorage.getItem('clubnika-audio-'+key)) ?? fallback;} catch {return fallback;}}, set(key,value) {try {localStorage.setItem('clubnika-audio-'+key, JSON.stringify(value));} catch {}}};
  const icons = {play:'M8 5v14l11-7z',pause:'M6 5h4v14H6zM14 5h4v14h-4z',prev:'M6 6h2v12H6zM9.5 12 18 6v12z',next:'M16 6h2v12h-2zM6 18V6l8.5 6z',shuffle:'M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5',repeat:'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3',close:'M6 6l12 12M18 6 6 18',heart:'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z'};
  Object.assign(icons,{volume:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6M22 9l-6 6'});
  function icon(el, name) {el.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" class="${['shuffle','repeat','close','heart','volume','muted'].includes(name)?'stroke':''}"><path d="${icons[name]}"/></svg>`;}
  for (const name of ['play','prev','next','shuffle','repeat']) icon($(name),name);
  icon($('now-heart'),'heart');icon($('mix-all'),'shuffle');
  const currentId = () => queue[index]?.id;
  function notify(message){const notice=$('notice');notice.textContent=message;notice.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>notice.hidden=true,3500);}
  function shareTrack(t){if(!t)return;const url=new URL(document.querySelector('link[rel=canonical]').href);url.searchParams.set('song',t.id);const data={title:t.title+' — Ника Моисеева',url:url.href};if(navigator.share){navigator.share(data).catch(e=>{if(e.name!=='AbortError')copyLink(url.href);});}else copyLink(url.href);}
  async function copyLink(url){try{await navigator.clipboard.writeText(url);notify('Ссылка на исполнение скопирована');}catch{window.prompt('Скопируйте ссылку на исполнение',url);}}
  $('share').onclick=()=>shareTrack(queue[index]);
  function markCurrent() { const current=queue[index];for(const row of document.querySelectorAll('#audio-list .audio-track,#audio-versions-items .audio-track')) {const active=row.dataset.id===currentId()||!!(current&&row.dataset.songKey===songKey(current));row.classList.toggle('is-current',active);const btn=row.querySelector('.audio-row-play');const name=active&&!audio.paused?'pause':'play';if(btn.dataset.icon!==name){if(name==='pause')btn.innerHTML='<span class="audio-equalizer" aria-hidden="true"><i></i><i></i><i></i></span>';else icon(btn,name);btn.dataset.icon=name;}btn.setAttribute('aria-label',(name==='pause'?'Пауза: ':'Слушать: ')+row.dataset.title);const note=row.querySelector('.audio-playing-version');if(note){note.hidden=!active||row.dataset.id===currentId();note.textContent=current?'Выбрано исполнение '+date(current.date):'';}}for(const card of $('list').querySelectorAll('.audio-stream'))card.classList.toggle('is-current-stream',!!current&&card.dataset.streamKey===streamKey(current)); }
  let favorites = new Set();
  try { favorites = new Set(JSON.parse(localStorage.getItem('clubnika-audio-favorites') || '[]')); } catch {}
  const norm = value => String(value ?? '').trim().toLocaleLowerCase('ru').replace(/ё/g, 'е');
  const time = value => Number.isFinite(value) && value >= 0 ? `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}` : '0:00';
  const date = value => /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('.') : value;
  const element = (tag, text, className) => { const el = document.createElement(tag); if (text != null) el.textContent = text; if (className) el.className = className; return el; };
  const button = (text, label, action) => { const el = element('button', text); el.type = 'button'; el.setAttribute('aria-label', label); el.addEventListener('click', action); return el; };
  const plural = (n,forms) => `${n} ${n%100>=11&&n%100<=14?forms[2]:n%10===1?forms[0]:n%10>=2&&n%10<=4?forms[1]:forms[2]}`;
  const songCount=n=>plural(n,['песня','песни','песен']);
  const performanceCount=n=>plural(n,['исполнение','исполнения','исполнений']);
  const songKey=t=>`${norm(t.title)}\n${norm(t.artist)}`;
  const streamKey=t=>`${t.date}|${t.videoId}`;
  const chronological=(a,b)=>Number(a.startSeconds||0)-Number(b.startSeconds||0);
  const streamCount=n=>plural(n,['эфир','эфира','эфиров']);
  const streamTracks=t=>tracks.filter(item=>streamKey(item)===streamKey(t)).sort(chronological);
  const representatives=()=>groups.map(g=>g[0]);
  const newest=(a,b)=>b.date.localeCompare(a.date)||Number(b.startSeconds||0)-Number(a.startSeconds||0);
  function updateFavorites(){ $('favorites').textContent=`♡ Избранное${favorites.size?` (${favorites.size})`:''}`;const active=favorites.has(currentId());$('now-heart').setAttribute('aria-pressed',String(active));$('now-heart').setAttribute('aria-label',active?'Удалить исполнение из избранного':'Добавить исполнение в избранное');const likedSongs=new Set(tracks.filter(t=>favorites.has(t.id)).map(songKey));for(const row of $('list').querySelectorAll('[data-song-key]')){const heart=row.querySelector('.audio-heart');heart.classList.toggle('has-liked-version',likedSongs.has(row.dataset.songKey));heart.title=favorites.has(row.dataset.id)?'Это исполнение в избранном':likedSongs.has(row.dataset.songKey)?'Другое исполнение в избранном':'Добавить это исполнение в избранное';} }
  function toggleFavorite(id){if(!id)return;if(favorites.has(id))favorites.delete(id);else favorites.add(id);store.set('favorites',[...favorites]);for(const el of document.querySelectorAll('#audio-list .audio-track,#audio-versions-items .audio-track'))if(el.dataset.id===id)el.querySelector('.audio-heart').setAttribute('aria-pressed',String(favorites.has(id)));updateFavorites();if($('favorites').getAttribute('aria-pressed')==='true')render();}
  $('now-heart').onclick=()=>toggleFavorite(currentId());
  const cover=$('cover');cover.onerror=()=>{if(!cover.src.endsWith('/img/icons/icon-192.png'))cover.src='img/icons/icon-192.png';};
  const mobilePlayer=window.matchMedia('(max-width:800px)'),expandPlayer=$('expand-player'),collapsePlayer=$('collapse');let playerExpanded=false, inertElements=[];
  function setPlayerExpanded(open){open=!!open&&mobilePlayer.matches&&!dock.hidden;if(open===playerExpanded)return;playerExpanded=open;dock.classList.toggle('is-expanded',open);document.body.classList.toggle('audio-player-expanded',open);expandPlayer.setAttribute('aria-expanded',String(open));expandPlayer.setAttribute('aria-label',open?'Свернуть плеер':'Развернуть плеер');collapsePlayer.hidden=!open;if(open){inertElements=[...document.body.children].filter(el=>el!==dock&&!el.matches('dialog,script,style')&&!el.inert);inertElements.forEach(el=>el.inert=true);collapsePlayer.focus({preventScroll:true});}else{inertElements.forEach(el=>el.inert=false);inertElements=[];showQueue(false);if(mobilePlayer.matches)expandPlayer.focus({preventScroll:true});}}
  function syncPlayerSize(){expandPlayer.disabled=!mobilePlayer.matches;if(!mobilePlayer.matches)setPlayerExpanded(false);}
  expandPlayer.onclick=()=>setPlayerExpanded(!playerExpanded);collapsePlayer.onclick=()=>setPlayerExpanded(false);$('title').addEventListener('click',()=>{if(mobilePlayer.matches&&!playerExpanded)setPlayerExpanded(true);});mobilePlayer.addEventListener('change',syncPlayerSize);syncPlayerSize();
  let touchStart=null;dock.addEventListener('touchstart',e=>{if(!mobilePlayer.matches||e.target.closest('input,a,.audio-queue-list')||(e.target.closest('button')&&!e.target.closest('.audio-cover-button')))return;touchStart={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});dock.addEventListener('touchend',e=>{if(touchStart===null)return;const dy=e.changedTouches[0].clientY-touchStart.y,dx=e.changedTouches[0].clientX-touchStart.x;touchStart=null;if(playerExpanded&&Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)){dx<0?next():prev();}else if(dy < -55&&!playerExpanded)setPlayerExpanded(true);else if(dy>65&&playerExpanded)setPlayerExpanded(false);},{passive:true});dock.addEventListener('touchcancel',()=>{touchStart=null;});
  function shuffledIndices(){const list=[...queue.keys()].filter(i=>i!==index);for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}return list;}
  function setShuffle(value){shuffle=value;history=[];remaining=new Set(value?shuffledIndices():queue.keys());remaining.delete(index);$('shuffle').setAttribute('aria-pressed',String(shuffle));renderQueue();}
  function startStream(t){setQueue(streamTracks(t),'streams');setShuffle(false);playTrack(queue.findIndex(item=>item.id===t.id));}
  function start(t){if(currentId()===t.id){audio.paused?resume():audio.pause();return;}if(mode==='streams'){startStream(t);return;}setQueue(representatives().map(item=>songKey(item)===songKey(t)?t:item));if(!queue.includes(t))setQueue([t,...queue]);playTrack(queue.indexOf(t));}
  function videoLink(link,t){const valid=/^[\w-]{11}$/.test(t.videoId);link.hidden=!valid;if(!valid){link.removeAttribute('href');delete link.dataset.videoId;return;}const start=Math.max(0,Math.floor(Number(t.startSeconds)||0));link.href=`https://www.youtube.com/watch?v=${t.videoId}&t=${start}s`;link.target='_blank';link.rel='noopener noreferrer';Object.assign(link.dataset,{videoId:t.videoId,videoPlayer:'always',start:String(start),videoTitle:t.title,videoMeta:[t.artist,date(t.date)].filter(Boolean).join(' · ')});}
  const versionsPanel=$('versions-panel');
  function rowFor(t, showTitle=true, parent=false, latest=false) {
    const row=element('div',null,'audio-track');row.dataset.id=t.id;row.dataset.title=t.title;
    if(parent)row.dataset.songKey=songKey(t);
    const playRow=()=>{const current=queue[index];if(parent&&current&&row.classList.contains('is-current')&&songKey(current)===songKey(t)){audio.paused?resume():audio.pause();}else start(t);};
    const play=button('','Слушать: '+t.title,playRow);play.className='audio-row-play';icon(play,'play');play.dataset.icon='play';
    const info=element('div',null,'audio-track-info');
    if(showTitle){const name=element('strong',t.title);info.append(name);if(t.artist){const artist=button(t.artist,'Песни исполнителя: '+t.artist,()=>{$('search').value=t.artist;$('date').value='';render();});artist.className='audio-artist';info.append(artist);}}
    const meta=element('small');if(t.date){const day=button('Эфир '+date(t.date),'Песни из эфира '+date(t.date),()=>{if(versionsPanel.open)versionsPanel.close();$('date').value=t.date;$('search').value='';setMode('streams');});day.className='audio-date-link';meta.append(day);}if(Number.isFinite(t.duration))meta.append(document.createTextNode((t.date?' · ':'')+time(t.duration)));info.append(meta);if(parent){const note=element('small',null,'audio-playing-version');note.hidden=true;info.append(note);}else if(latest)info.append(element('small','Самое свежее','audio-version-tag'));
    const favorite=button('','Избранное: '+t.title+' · '+date(t.date),()=>toggleFavorite(t.id));
    favorite.className='audio-heart';favorite.setAttribute('aria-pressed',String(favorites.has(t.id)));icon(favorite,'heart');row.append(play,info,favorite);
    if(/^[\w-]{11}$/.test(t.videoId)){const link=element('a','▶','audio-row-video');link.setAttribute('aria-label','Смотреть в эфире: '+t.title);link.title='Смотреть в эфире';videoLink(link,t);row.append(link);}
    const menu=button('⋯','Действия: '+t.title,()=>openTrackMenu(t,menu));menu.className='audio-row-menu';menu.setAttribute('aria-haspopup','dialog');row.append(menu);
    row.addEventListener('click',e=>{if(!e.target.closest('button,a'))playRow();});
    return row;
  }
  const trackMenu=$('track-menu');let menuTrack=null,menuTrigger=null;
  function openTrackMenu(t,trigger){menuTrack=t;menuTrigger=trigger;$('menu-title').textContent=t.title;trackMenu.showModal();}
  $('menu-close').onclick=()=>trackMenu.close();trackMenu.addEventListener('close',()=>{menuTrigger?.focus({preventScroll:true});});
  $('menu-share').onclick=()=>{trackMenu.close();shareTrack(menuTrack);};$('menu-next').onclick=()=>{trackMenu.close();enqueue(menuTrack,true);};$('menu-add').onclick=()=>{trackMenu.close();enqueue(menuTrack,false);};
  function groupFor(list){
    const group=element('div',null,'audio-group');const main=rowFor(list[0],true,true);group.append(main);
    const versions=tracks.filter(t=>songKey(t)===songKey(list[0])).sort(newest);
    if(versions.length>1){const toggle=button(performanceCount(versions.length),'Показать исполнения: '+list[0].title,()=>showVersions(versions,toggle));
      toggle.className='audio-expand';toggle.setAttribute('aria-haspopup','dialog');toggle.setAttribute('aria-controls','audio-versions-panel');main.querySelector('.audio-track-info').append(toggle);
    }
    return group;
  }
  let versionTrigger=null;
  function showVersions(list,trigger){versionTrigger=trigger;$('versions-title').textContent=list[0].title;$('versions-meta').textContent=[list[0].artist,performanceCount(list.length)].filter(Boolean).join(' · ');$('versions-play').onclick=()=>{setQueue([...list],'versions');setShuffle(false);versionsPanel.close();playTrack(0);};const fragment=document.createDocumentFragment();list.forEach((t,i)=>fragment.append(rowFor(t,false,false,i===0)));$('versions-items').replaceChildren(fragment);versionsPanel.showModal();markCurrent();$('versions-close').focus();}
  $('versions-close').onclick=()=>versionsPanel.close();versionsPanel.addEventListener('click',e=>{if(e.target===versionsPanel){const r=versionsPanel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)versionsPanel.close();}});versionsPanel.addEventListener('close',()=>{if(versionTrigger?.isConnected)versionTrigger.focus({preventScroll:true});$('versions-items').replaceChildren();versionTrigger=null;});
  function streamFor(list){const t=list[0],all=streamTracks(t),card=element('article',null,'audio-stream');card.dataset.streamKey=streamKey(t);const head=element('div',null,'audio-stream-head');const img=element('img');img.alt='';img.loading='lazy';img.src=/^[\w-]{11}$/.test(t.videoId)?`https://i.ytimg.com/vi/${t.videoId}/mqdefault.jpg`:'img/icons/icon-192.png';img.onerror=()=>{img.onerror=null;img.src='img/icons/icon-192.png';};const info=element('div',null,'audio-stream-info');info.append(element('strong',t.date?date(t.date):'Эфир'),element('small',`${songCount(all.length)} · ${time(all.reduce((sum,item)=>sum+(Number.isFinite(item.duration)?item.duration:0),0))}`));const play=button('▶','Слушать эфир '+date(t.date),()=>startStream(all[0]));play.className='audio-stream-play';play.title='Слушать эфир';const extra=element('div',null,'audio-stream-tracks');extra.hidden=true;extra.id=`audio-stream-${shown++}`;let built=false;const toggle=button('Треклист','Показать треклист эфира '+date(t.date),()=>{if(!built){for(const item of list)extra.append(rowFor(item));built=true;}extra.hidden=!extra.hidden;toggle.setAttribute('aria-expanded',String(!extra.hidden));markCurrent();});toggle.className='audio-expand';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',extra.id);info.append(toggle);head.append(img,info,play);card.append(head,extra);return card;}
  let loadedGroups=0;
  function appendPage(){const fragment=document.createDocumentFragment();for(const list of groups.slice(loadedGroups,loadedGroups+pageSize))fragment.append(mode==='streams'?streamFor(list):groupFor(list));loadedGroups=Math.min(groups.length,loadedGroups+pageSize);$('list').append(fragment);$('more').hidden=loadedGroups>=groups.length;markCurrent();updateFavorites();}
  function setMode(value){mode=value;$('mode-songs').setAttribute('aria-pressed',String(value==='songs'));$('mode-streams').setAttribute('aria-pressed',String(value==='streams'));$('sort').hidden=value==='streams';$('play-all').textContent=value==='streams'?'▶ Слушать все эфиры':'▶ Слушать всё';render();}
  function render() {
    clearTimeout(searchTimer);
    const query = norm($('search').value), day = $('date').value;
    const onlyFavorites = $('favorites').getAttribute('aria-pressed') === 'true';
    const filtered=tracks.filter(t=>(!day||t.date===day)&&(!onlyFavorites||favorites.has(t.id))&&norm(`${t.title} ${t.artist} ${t.date} ${date(t.date)}`).includes(query));
    const grouped=new Map();for(const t of filtered){const key=mode==='streams'?streamKey(t):songKey(t);if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(t);}
    groups=[...grouped.values()].map(list=>list.sort(mode==='streams'?chronological:newest));const sort=$('sort').value;const counts=new Map();for(const t of tracks)counts.set(songKey(t),(counts.get(songKey(t))||0)+1);groups.sort((a,b)=>{const x=a[0],y=b[0],byTitle=x.title.localeCompare(y.title,'ru'),byArtist=x.artist.localeCompare(y.artist,'ru');const primary=mode==='streams'||sort==='newest'?newest(x,y):sort==='artist'?byArtist:sort==='versions'?(counts.get(songKey(y))||0)-(counts.get(songKey(x))||0):sort==='duration'?(Number.isFinite(y.duration)?y.duration:0)-(Number.isFinite(x.duration)?x.duration:0):byTitle;return primary||byTitle||byArtist||newest(x,y)||x.id.localeCompare(y.id);});
    visible=groups.flat();loadedGroups=0;shown=0;$('list').replaceChildren();appendPage();updateFavorites();
    $('play-all').disabled=$('mix-all').disabled=!visible.length;
    $('play-all').title=`Слушать ${mode==='streams'?performanceCount(visible.length):songCount(groups.length)} из текущего списка${mode==='songs'?' — по одному исполнению каждой песни':''}`;
    $('status').textContent=`${mode==='streams'?streamCount(groups.length):songCount(groups.length)} · ${performanceCount(visible.length)}${visible.length?'':' — ничего не найдено'}${catalogOffline?' · сохранённый каталог':''}`;
  }
  function applyCatalog(items) {
    const day=$('date').value;
    tracks = items.filter(t => t && (t.message_id ?? t.id) != null && t.title).map(t => ({...t,id:String(t.message_id ?? t.id),title:String(t.title),artist:String(t.artist ?? ''),date:String(t.date ?? ''),duration:Number(t.duration),videoId:String(t.videoId ?? '')}));
    $('search').placeholder=`Поиск песен, исполнителей и дат эфиров`;
    $('date').replaceChildren(new Option('Все эфиры', ''));
    const months=new Map();for(const d of [...new Set(tracks.map(t => t.date).filter(Boolean))].sort().reverse()){const key=d.slice(0,7);if(!months.has(key)){const group=element('optgroup');group.label=new Date(`${key}-01T12:00:00Z`).toLocaleDateString('ru-RU',{month:'long',year:'numeric',timeZone:'UTC'});months.set(key,group);$('date').append(group);}months.get(key).append(new Option(date(d),d));}
    if([...$('date').options].some(o=>o.value===day)) $('date').value=day;
    render();
  }
  let restored=false;const sharedId=new URLSearchParams(location.search).get('song');
  function restore() {if(restored)return;if(sharedId){const shared=tracks.find(t=>t.id===sharedId);if(!shared)return;restored=true;setQueue([shared]);playTrack(0,{autoplay:false});return;}const last=store.get('last',null);if(!last||index>=0){restored=true;return;}const t=tracks.find(t=>t.id===last.id);if(!t)return;restored=true;const saved=store.get('queue',null),byId=new Map(tracks.map(item=>[item.id,item])),items=Array.isArray(saved?.ids)?saved.ids.map(id=>byId.get(id)).filter(Boolean):[];if(items.some(item=>item.id===t.id))setQueue(items,['streams','custom','versions'].includes(saved.mode)?saved.mode:'songs');else{const list=representatives().map(item=>songKey(item)===songKey(t)?t:item);if(!list.some(item=>item.id===t.id))list.unshift(t);setQueue(list);}playTrack(queue.findIndex(item=>item.id===t.id),{autoplay:false,position:Number(last.position)||0});}
  async function load() {
    $('retry').hidden = true; $('status').textContent = 'Загрузка аудиотеки…';
    const cached=store.get('catalog',null);if(!tracks.length&&Array.isArray(cached)&&cached.length){applyCatalog(cached);restore();}
    try {
      const response = await fetch(base + '/catalog.json'); if (!response.ok) throw Error(`HTTP ${response.status}`);
      const data = await response.json(); const items = Array.isArray(data) ? data : data.tracks;
      if (!Array.isArray(items)) throw Error('Некорректный каталог');
      catalogOffline=false;store.set('catalog',items);applyCatalog(items);restore();
    } catch (error) {if(tracks.length){catalogOffline=true;render();}else $('status').textContent = 'Не удалось загрузить аудиотеку. Проверьте подключение к интернету.'; $('retry').hidden = false; console.warn('Audio catalog:', error); }
  }
  function resume() { if(index<0)return; wantsPlayback=true;$('error').textContent = '';if(audio.error){retryAttempts=0;reloadTrack();return;}const id=currentId();audio.play().catch(e => { if(e.name!=='AbortError'&&currentId()===id&&!retryTimer){$('error').textContent = 'Не удалось начать воспроизведение. Нажмите ▶ ещё раз.';setLoading(false);} }); }
  function persistQueue(){store.set('queue',{mode:queueMode,ids:queue.map(t=>t.id)});}
  function setQueue(list,type='songs'){queue=list;queueMode=type;index=-1;history=[];remaining=new Set(shuffle?shuffledIndices():queue.keys());persistQueue();}
  function replaceQueue(list,pendingIds){const current=currentId(),previous=history.map(i=>queue[i]?.id);queue=list;index=queue.findIndex(t=>t.id===current);history=previous.map(id=>queue.findIndex(t=>t.id===id)).filter(i=>i>=0);remaining=new Set(pendingIds.map(id=>queue.findIndex(t=>t.id===id)).filter(i=>i>=0&&i!==index));queueMode='custom';persistQueue();$('queue').textContent=`≡ ${index+1} / ${queue.length}`;renderQueue();}
  function enqueue(t,first){if(!t)return;if(index<0){setQueue([t],'custom');playTrack(0,{autoplay:false});notify('Добавлено в очередь');return;}if(t.id===currentId()){notify('Это исполнение уже играет');return;}const current=currentId(),pending=[...remaining].map(i=>queue[i]?.id).filter(id=>id&&id!==t.id),list=queue.filter(item=>item.id!==t.id);const pos=list.findIndex(item=>item.id===current);list.splice(first?pos+1:list.length,0,t);if(first)pending.unshift(t.id);else pending.push(t.id);replaceQueue(list,pending);notify(first?'Будет играть следующим':'Добавлено в конец очереди');}
  function moveQueued(i,delta){const upcoming=shuffle?[...remaining]:queue.map((_,p)=>p).slice(index+1),at=upcoming.indexOf(i),other=upcoming[at+delta];if(at<0||other===undefined)return;if(shuffle){[upcoming[at],upcoming[at+delta]]=[upcoming[at+delta],upcoming[at]];remaining=new Set(upcoming);renderQueue();}else{const list=[...queue];[list[i],list[other]]=[list[other],list[i]];replaceQueue(list,upcoming.map(p=>list[p].id));}}
  function removeQueued(i){if(i===index||!queue[i])return;const id=queue[i].id;replaceQueue(queue.filter((_,p)=>p!==i),[...remaining].map(p=>queue[p]?.id).filter(value=>value&&value!==id));}
  function updateQueueDuration(){if($('queue-list').hidden||index<0)return;const length=t=>Number.isFinite(t?.duration)?Math.max(0,t.duration):0;const upcoming=shuffle?[...remaining]:queue.map((_,p)=>p).slice(index+1);const total=queue.reduce((sum,t)=>sum+length(t),0);const current=Number.isFinite(audio.duration)?audio.duration:length(queue[index]);const left=Math.max(0,current-(audio.currentTime||0))+upcoming.reduce((sum,p)=>sum+length(queue[p]),0);const format=s=>{const n=Math.ceil(s/60);return n>=60?`${Math.floor(n/60)} ч ${n%60} мин`:`${n} мин`;};$('queue-duration').textContent=`Всего ${format(total)} · осталось ${format(left)}${repeat!=='off'?' (без повторов)':''}`;}
  function playTrack(i,{autoplay=true,position=0,record=true}={}) {
    if (i < 0 || i >= queue.length) return;
    clearTimeout(retryTimer);retryTimer=0;retryAttempts=0;retryPosition=position;wantsPlayback=autoplay;if(record&&index>=0&&index!==i)history.push(index);
    index = i; const t = queue[i]; dock.hidden = false; document.body.classList.add('audio-playing');
    remaining.delete(i);pendingSeek=Math.max(0,position);setLoading(autoplay);
    $('title').textContent = t.title; $('meta').textContent = [t.artist, date(t.date)].filter(Boolean).join(' · ');
    $('queue').textContent = `≡ ${i+1} / ${queue.length}`;videoLink($('video'),t);cover.src=/^[\w-]{11}$/.test(t.videoId)?`https://i.ytimg.com/vi/${t.videoId}/mqdefault.jpg`:'img/icons/icon-192.png';updateFavorites();renderQueue(); audio.src = base + '/audio/' + encodeURIComponent(t.id); $('error').textContent=''; playbackState();if(autoplay)resume();store.set('last',{id:t.id,position});
    if ('mediaSession' in navigator && typeof MediaMetadata !== 'undefined') navigator.mediaSession.metadata = new MediaMetadata({title:t.title,artist:'Ника Моисеева',album:t.artist ? 'Кавер: ' + t.artist : 'Песни из эфиров',artwork:[{src:new URL('img/icons/icon-192.png',location.href).href,sizes:'192x192',type:'image/png'}]});
  }
  function next(auto=false) {if(index<0)return;if(auto&&repeat==='one'){audio.currentTime=0;resume();return;}if(shuffle){if(!remaining.size){if(auto&&repeat!=='all')return;remaining=new Set(shuffledIndices());if(queue.length===1)remaining.add(index);}const pool=[...remaining];if(pool.length)playTrack(pool[0]);}else if(index+1<queue.length)playTrack(index+1);else if(!auto||repeat==='all')playTrack(0);}
  function prev() {if(index<0)return;if(audio.currentTime>3)audio.currentTime=0;else if(history.length){if(shuffle)remaining=new Set([index,...remaining]);playTrack(history.pop(),{record:false});}else if(!shuffle&&index>0)playTrack(index-1,{record:false});else audio.currentTime=0;}
  function save(force=false){if(index<0||pendingSeek!==null||(!force&&Date.now()-lastSave<3000))return;lastSave=Date.now();store.set('last',{id:currentId(),position:Math.floor(audio.currentTime||0)});}
  let scrubbing=false;
  function updateTime() { const duration = audio.duration, valid=Number.isFinite(duration)&&duration>0; if(!scrubbing){$('elapsed').textContent=time(audio.currentTime);$('seek').value=valid?audio.currentTime/duration*100:0;}$('duration').textContent=time(duration);$('seek').disabled=!valid;if(valid&&navigator.mediaSession?.setPositionState)try{navigator.mediaSession.setPositionState({duration,position:Math.max(0,Math.min(duration,audio.currentTime)),playbackRate:audio.playbackRate});}catch{} }
  function playbackState() {icon($('play'),audio.paused?'play':'pause');markCurrent();$('play').setAttribute('aria-label',audio.paused?'Воспроизвести':'Пауза'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState=index<0?'none':audio.paused?'paused':'playing'; }
  function togglePlayback(){if(retryTimer){clearTimeout(retryTimer);retryTimer=0;wantsPlayback=false;setLoading(false);$('error').textContent='Загрузка приостановлена';return;}audio.paused?resume():audio.pause();}
  $('play').onclick=togglePlayback; $('next').onclick=()=>next(); $('prev').onclick=prev;
  $('shuffle').onclick=()=>setShuffle(!shuffle);
  function setRepeat(mode){repeat=mode;audio.loop=mode==='one';$('repeat').dataset.mode=mode;$('repeat').setAttribute('aria-pressed',String(mode!=='off'));$('repeat').setAttribute('aria-label',({off:'Повтор выключен',all:'Повтор очереди',one:'Повтор песни'})[mode]);store.set('repeat',mode);}
  $('repeat').onclick=()=>setRepeat(({off:'all',all:'one',one:'off'})[repeat]);setRepeat(['off','all','one'].includes(store.get('repeat','off'))?store.get('repeat','off'):'off');
  const volume=$('volume'),savedVolume=Number(store.get('volume',1));audio.volume=Number.isFinite(savedVolume)?Math.max(0,Math.min(1,savedVolume)):1;volume.value=audio.volume;volume.oninput=()=>{audio.volume=Number(volume.value);store.set('volume',audio.volume);};
  $('seek').addEventListener('pointerdown',()=>{scrubbing=true;});
  $('seek').addEventListener('pointercancel',()=>{scrubbing=false;updateTime();});
  $('seek').oninput=()=>{paintRange($('seek'));if(Number.isFinite(audio.duration))$('elapsed').textContent=time(Number($('seek').value)*audio.duration/100);};
  $('seek').onchange=()=>{scrubbing=false;if(Number.isFinite(audio.duration))audio.currentTime=Number($('seek').value)*audio.duration/100;};
  window.addEventListener('pointerup',()=>{scrubbing=false;});
  function renderQueue(){const list=$('queue-list');if(list.hidden)return;const items=$('queue-items'),fragment=document.createDocumentFragment();const upcoming=shuffle?[...remaining]:queue.map((_,i)=>i).slice(index+1);const nextTitle=queue[upcoming[0]]?.title;$('queue-summary').textContent=`${index+1} из ${queue.length} · ${queueMode==='versions'?'Все исполнения песни':queueMode==='custom'?'Моя очередь':queueMode==='streams'?'Порядок эфиров':'По одному исполнению песни'}${shuffle?' · перемешано':''}${nextTitle?' · Следующая: '+nextTitle:''}`;function add(i){const t=queue[i];if(!t)return;const item=button(null,'Слушать: '+t.title,()=>{history=[];playTrack(i);});item.className='audio-queue-item';item.append(element('strong',t.title),element('small',[t.artist,t.date?'Эфир '+date(t.date):'',time(t.duration)].filter(Boolean).join(' · ')));if(i===index){item.setAttribute('aria-current','true');fragment.append(item);}else{const row=element('div',null,'audio-queue-row');const up=button('↑','Переместить выше: '+t.title,()=>moveQueued(i,-1)),down=button('↓','Переместить ниже: '+t.title,()=>moveQueued(i,1)),remove=button('×','Удалить из очереди: '+t.title,()=>removeQueued(i));up.disabled=upcoming[0]===i;down.disabled=upcoming.at(-1)===i;row.append(item,up,down,remove);fragment.append(row);}}fragment.append(element('h3','Сейчас играет'));add(index);fragment.append(element('h3','Далее'));if(!upcoming.length)fragment.append(element('p','Конец очереди'));else upcoming.forEach(add);const scroll=items.scrollTop;items.replaceChildren(fragment);items.scrollTop=scroll;updateQueueDuration();}
  function showQueue(open){$('queue-list').hidden=!open;$('queue').setAttribute('aria-expanded',String(open));renderQueue();} $('queue').onclick=()=>showQueue($('queue-list').hidden);$('queue-close').onclick=()=>{showQueue(false);$('queue').focus();};
  function paintRange(el){el.style.setProperty('--range-fill',`${100*Number(el.value)/Number(el.max)}%`);}
  const mute=$('mute'), volumeToggle=$('volume-toggle'), volumePanel=$('volume-panel');function updateMute(){const name=audio.muted||audio.volume===0?'muted':'volume';icon(mute,name);icon(volumeToggle,name);mute.setAttribute('aria-pressed',String(audio.muted));mute.setAttribute('aria-label',audio.muted?'Включить звук':'Отключить звук');paintRange(volume);}audio.muted=!!store.get('muted',false);updateMute();mute.onclick=()=>{audio.muted=!audio.muted;store.set('muted',audio.muted);updateMute();};audio.addEventListener('volumechange',updateMute);
  function showVolume(open){volumePanel.hidden=!open;volumeToggle.setAttribute('aria-expanded',String(open));}volumeToggle.onclick=()=>showVolume(volumePanel.hidden);document.addEventListener('click',e=>{if(!e.target.closest('.audio-volume-control'))showVolume(false);});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!volumePanel.hidden){showVolume(false);volumeToggle.focus();}});
  for(const event of ['timeupdate','durationchange','loadedmetadata','seeked'])audio.addEventListener(event,()=>paintRange($('seek')));
  document.addEventListener('click',e=>{if(!e.target.closest('a[data-video-player="always"]')||e.button!==0)return;clearTimeout(retryTimer);retryTimer=0;wantsPlayback=false;audio.pause();setLoading(false);},true);
  for(const event of ['timeupdate','durationchange','seeked'])audio.addEventListener(event,updateQueueDuration);
  for(const name of ['play','pause','ended']) audio.addEventListener(name,playbackState);
  for(const name of ['timeupdate','durationchange','loadedmetadata']) audio.addEventListener(name,updateTime);
  audio.addEventListener('loadedmetadata',()=>{if(pendingSeek!==null){const value=pendingSeek;pendingSeek=null;if(value>0&&Number.isFinite(audio.duration))audio.currentTime=Math.max(0,Math.min(audio.duration,value));save(true);}});
  audio.addEventListener('timeupdate',()=>save());audio.addEventListener('pause',()=>save(true));audio.addEventListener('seeked',()=>save(true));window.addEventListener('pagehide',()=>save(true));
  audio.addEventListener('ended',()=>next(true));
  function setLoading(value){dock.classList.toggle('is-loading',value);document.body.classList.toggle('audio-buffering',value);}
  function reloadTrack(){if(index<0)return;pendingSeek=retryPosition;setLoading(true);audio.load();wantsPlayback=true;const id=currentId();audio.play().catch(e=>{if(e.name!=='AbortError'&&currentId()===id&&!retryTimer){setLoading(false);$('error').textContent='Не удалось возобновить загрузку. Нажмите ▶ ещё раз.';}});}
  audio.addEventListener('waiting',()=>{if(index>=0&&!audio.paused)setLoading(true);});
  for(const name of ['playing','canplay'])audio.addEventListener(name,()=>{setLoading(false);if(name==='playing'){retryAttempts=0;wantsPlayback=true;}});
  audio.addEventListener('pause',()=>{if(!audio.error&&!retryTimer){wantsPlayback=false;setLoading(false);}});
  audio.addEventListener('error',()=>{if(index<0)return;retryPosition=pendingSeek??audio.currentTime??0;const id=currentId();if(wantsPlayback&&audio.error?.code===2&&retryAttempts<2){const wait=1000*2**retryAttempts++;setLoading(true);$('error').textContent='Связь прервалась. Повторяем загрузку…';retryTimer=setTimeout(()=>{retryTimer=0;if(currentId()===id&&wantsPlayback)reloadTrack();},wait);}else{setLoading(false);$('error').textContent='Аудиозапись недоступна. Нажмите ▶ для повторной попытки.';}});
  $('search').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(render,250);}); $('date').onchange=render; $('sort').onchange=render;
  $('more').onclick=appendPage;
  const header=document.querySelector('.top[data-page]');if(header&&typeof ResizeObserver==='function'){const measure=()=>document.documentElement.style.setProperty('--audio-header-height',`${header.offsetHeight}px`);measure();new ResizeObserver(measure).observe(header);}
  $('mode-songs').onclick=()=>setMode('songs');$('mode-streams').onclick=()=>setMode('streams');
  function startAll(random){render();if(!visible.length)return;setQueue(mode==='streams'?visible:representatives(),mode);setShuffle(random);playTrack(random?Math.floor(Math.random()*queue.length):0);}
  $('play-all').onclick=()=>startAll(false);$('mix-all').onclick=()=>startAll(true);
  $('favorites').onclick=()=>{$('favorites').setAttribute('aria-pressed',String($('favorites').getAttribute('aria-pressed')!=='true'));render();};
  $('retry').onclick=load;
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!versionsPanel.open&&!document.querySelector('#video-modal[open]')){if(!$('queue-list').hidden){showQueue(false);$('queue').focus();return;}if(playerExpanded){setPlayerExpanded(false);return;}}if(index<0||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,select,textarea,button,a,[contenteditable]'))return;if(e.code==='KeyL'){e.preventDefault();toggleFavorite(currentId());}else if(e.code==='Space'){e.preventDefault();audio.paused?resume():audio.pause();}else if(Number.isFinite(audio.duration)&&(e.key==='ArrowRight'||e.key==='ArrowLeft')){e.preventDefault();audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+(e.key==='ArrowRight'?5:-5)));}});
  if ('mediaSession' in navigator) {
    for(const [action,handler] of Object.entries({play:resume,pause:()=>audio.pause(),previoustrack:prev,nexttrack:next,seekto:d=>{if(Number.isFinite(audio.duration)) audio.currentTime=Math.max(0,Math.min(audio.duration,d.seekTime));}})) { try {navigator.mediaSession.setActionHandler(action,handler);}catch{} }
  }
  load();
})();
