(() => {
  'use strict';

  const PERFORMANCES_URL = 'data/performances.json';

  const PAGE_SIZE = 40;

  const $ = id => document.getElementById('vfp-' + id);
  const norm = s => String(s || '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  const fmtTime = s => Number.isFinite(s) && s >= 0
    ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
    : '0:00';
  const fmtDate = iso => iso && Number.isFinite(Date.parse(iso))
    ? new Date(iso).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Moscow' })
    : 'Дата неизвестна';
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };

  // --- Хранилище плейлистов ---
  const PL_KEY = 'clubnika-video-playlists';
  let playlists = [];
  try { playlists = JSON.parse(localStorage.getItem(PL_KEY) || '[]'); } catch { playlists = []; }
  const savePlaylists = () => { try { localStorage.setItem(PL_KEY, JSON.stringify(playlists)); } catch {} };

  // --- Состояние ---
  let tracks = [];          // плоский список всех исполнений
  let trackById = new Map();// id ("videoId:seconds") -> track
  let groups = [];          // текущие группы (по песне или по эфиру)
  let shown = 0;
  let mode = 'songs';       // 'songs' | 'streams' | 'playlists'
  let activePlId = null;
  let pickerTrackId = null;

  let queue = [];
  let qIndex = -1;
  let shuffle = false;
  let repeat = 'off';       // 'off' | 'all' | 'one'
  let history = [];
  let remaining = new Set();

  let ytPlayer = null;
  let ytReady = false;
  let pendingTrack = null;
  let ticker = null;
  let endedFired = false;
  let skipTimer = null;
  let scrubbing = false;
  let noticeTimer = null;

  function notify(msg) {
    const box = $('notice');
    box.textContent = msg;
    box.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { box.hidden = true; }, 3000);
  }

  // --- YouTube IFrame Player API ---
 let ytApiLoaded = false;
  let loadedVideoId = null;

  function initYouTubeApi() {
    if (window.YT?.Player) { ytApiLoaded = true; return; }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      ytApiLoaded = true;
      if (pendingTrack && !ytPlayer) {
        const t = pendingTrack;
        pendingTrack = null;
        createYTPlayer(t);
      }
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      document.head.append(s);
    }
  }

  function createYTPlayer(initialTrack) {
    loadedVideoId = initialTrack.videoId;
    ytPlayer = new YT.Player('vfp-yt-player', {
      host: 'https://www.youtube-nocookie.com',
      videoId: initialTrack.videoId,
      playerVars: {
        autoplay: 1,
        start: initialTrack.start,
        rel: 0,
        playsinline: 1,
        modestbranding: 1
      },
      events: {
        onReady: e => {
          ytReady = true;
          if (pendingTrack) {
            const t = pendingTrack;
            pendingTrack = null;
            loadIntoYT(t);
          } else {
            e.target.playVideo();
          }
        },
        onStateChange: e => {
          const playing = e.data === YT.PlayerState.PLAYING;
          $('play').textContent = playing ? '⏸' : '▶';
          playing ? startTicker() : stopTicker();
          if (e.data === YT.PlayerState.ENDED && !endedFired) {
            endedFired = true;
            next(true);
          }
        },
        onError: e => {
          const cur = queue[qIndex];
          $('error').textContent = `Не удалось встроить видео (код ${e.data}). Переходим дальше…`;
          clearTimeout(skipTimer);
          if (queue.length > 1) {
            skipTimer = setTimeout(() => {
              if (queue[qIndex]?.id === cur?.id) next(true);
            }, 2500);
          }
        }
      }
    });
  }

  function loadIntoYT(t) {
    $('placeholder').hidden = true;
    $('error').textContent = '';
    clearTimeout(skipTimer);
    endedFired = false;

    if (!ytPlayer) {
      if (ytApiLoaded) createYTPlayer(t);
      else pendingTrack = t;
      return;
    }
    if (!ytReady) { pendingTrack = t; return; }

    if (loadedVideoId === t.videoId && typeof ytPlayer.seekTo === 'function') {
      ytPlayer.seekTo(t.start, true);
      ytPlayer.playVideo();
    } else {
      loadedVideoId = t.videoId;
      ytPlayer.loadVideoById({ videoId: t.videoId, startSeconds: t.start });
    }
  }

  function startTicker() {
    stopTicker();
    ticker = setInterval(() => {
      const t = queue[qIndex];
      if (!t || !ytReady || typeof ytPlayer.getCurrentTime !== 'function') return;
      const abs = ytPlayer.getCurrentTime() || 0;
      const elapsed = Math.max(0, abs - t.start);
      if (!scrubbing) {
        $('elapsed').textContent = fmtTime(elapsed);
        $('seek').value = t.duration > 0 ? Math.min(100, (elapsed / t.duration) * 100) : 0;
      }
      if (t.end && abs >= t.end && !endedFired) {
        endedFired = true;
        stopTicker();
        next(true);
      }
    }, 250);
  }

  function stopTicker() {
    if (ticker) { clearInterval(ticker); ticker = null; }
  }

  // --- Управление очередью ---
  function shuffledIndices() {
    const arr = [...queue.keys()].filter(i => i !== qIndex);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function setShuffle(val) {
    shuffle = val;
    history = [];
    remaining = new Set(val ? shuffledIndices() : queue.keys());
    remaining.delete(qIndex);
    $('shuffle').setAttribute('aria-pressed', String(val));
    renderQueue();
  }

  function setQueue(list) {
    queue = list;
    qIndex = -1;
    history = [];
    remaining = new Set(shuffle ? shuffledIndices() : queue.keys());
  }

  function playAt(i, record = true) {
    if (i < 0 || i >= queue.length) return;
    if (record && qIndex >= 0 && qIndex !== i) history.push(qIndex);
    qIndex = i;
    remaining.delete(i);

    const t = queue[i];
    $('title').textContent = t.song;
    $('meta').textContent = `${t.artist} · Эфир ${t.dateLabel}${t.exact ? '' : ' (до следующей песни)'}`;
    const ext = $('external');
    ext.href = t.url;
    ext.hidden = false;
    $('duration').textContent = fmtTime(t.duration);
    $('elapsed').textContent = '0:00';
    $('seek').value = 0;
    $('seek').disabled = !(t.duration > 0);
    $('queue-toggle').textContent = `≡ ${i + 1} / ${queue.length}`;

    loadIntoYT(t);
    markCurrent();
    renderQueue();
  }

  function next(auto = false) {
    if (qIndex < 0) return;
    if (auto && repeat === 'one') { loadIntoYT(queue[qIndex]); return; }
    if (shuffle) {
      if (!remaining.size) {
        if (auto && repeat !== 'all') return;
        remaining = new Set(shuffledIndices());
        if (queue.length === 1) remaining.add(qIndex);
      }
      const nextIdx = [...remaining][0];
      if (nextIdx !== undefined) playAt(nextIdx);
    } else if (qIndex + 1 < queue.length) {
      playAt(qIndex + 1);
    } else if (!auto || repeat === 'all') {
      playAt(0);
    }
  }

  function prev() {
    if (qIndex < 0) return;
    const t = queue[qIndex];
    const abs = ytReady ? (ytPlayer.getCurrentTime?.() || 0) : 0;
    if (abs - t.start > 4) { loadIntoYT(t); return; }
    if (history.length) {
      if (shuffle) remaining = new Set([qIndex, ...remaining]);
      playAt(history.pop(), false);
    } else if (!shuffle && qIndex > 0) {
      playAt(qIndex - 1, false);
    } else {
      loadIntoYT(t);
    }
  }

  function enqueueNext(t) {
    if (qIndex < 0) { setQueue([t]); playAt(0); return; }
    queue.splice(qIndex + 1, 0, t);
    if (shuffle) remaining = new Set([qIndex + 1, ...[...remaining].map(i => (i > qIndex ? i + 1 : i))]);
    $('queue-toggle').textContent = `≡ ${qIndex + 1} / ${queue.length}`;
    renderQueue();
    notify('Будет играть следующим');
  }

  function markCurrent() {
    const curId = queue[qIndex]?.id;
    document.querySelectorAll('.vfp-row').forEach(r => {
      r.classList.toggle('is-current', r.dataset.id === curId);
    });
  }

  function renderQueue() {
    if ($('queue-panel').hidden) return;
    const box = $('queue-items');
    box.replaceChildren();
    $('queue-summary').textContent = `${qIndex + 1} из ${queue.length}`;
    queue.forEach((t, i) => {
      const btn = el('button', 'vfp-q-item' + (i === qIndex ? ' is-current' : ''));
      btn.type = 'button';
      btn.append(el('strong', null, t.song), el('small', null, `${t.artist} · ${t.dateLabel} · ${fmtTime(t.duration)}`));
      btn.onclick = () => playAt(i);
      box.append(btn);
    });
  }

  async function loadData() {
    $('status').textContent = 'Загрузка архива…';
    try {
      const perfRes = await fetch(PERFORMANCES_URL, { cache: 'no-cache' });
      if (!perfRes.ok) throw new Error('JSON недоступен');
      const streams = await perfRes.json();

      tracks = [];
      trackById.clear();

      for (const s of streams) {
        if (!/^[\w-]{11}$/.test(s.videoId)) continue;
        const perfs = [...(s.performances || [])]
          .filter(p => p.song && Number.isSafeInteger(p.seconds) && p.seconds >= 0)
          .sort((a, b) => a.seconds - b.seconds);

        const streamDur = Number(s.duration) || 0;
        const dateMs = s.date ? Date.parse(s.date) || 0 : 0;
        const dateLabel = fmtDate(s.date);

        perfs.forEach((p, idx) => {
          const nextStart = idx + 1 < perfs.length ? perfs[idx + 1].seconds : streamDur;
          const hasExactEnd = Number.isSafeInteger(p.endSeconds) && p.endSeconds > p.seconds;
          const end = hasExactEnd ? p.endSeconds : (nextStart > p.seconds ? nextStart : null);
          const duration = end ? end - p.seconds : 0;

          const artist = String(p.artist || '').replace(/\s*\(авторская(?: песня)?\)\s*$/i, '').trim();
          const songKey = p.songId ? `id:${p.songId}` : `name:${norm(p.song)}|${norm(artist)}`;
          const id = `${s.videoId}:${p.seconds}`;

          const track = {
            id,
            songKey,
            videoId: s.videoId,
            streamTitle: s.title || dateLabel,
            dateMs,
            dateLabel,
            song: p.song,
            artist,
            start: p.seconds,
            end,
            duration,
            exact: hasExactEnd,
            url: p.url || `https://www.youtube.com/watch?v=${s.videoId}&t=${p.seconds}s`,
            searchKey: norm([p.song, artist, p.sourceSong, p.sourceArtist, dateLabel].filter(Boolean).join(' '))
          };
          tracks.push(track);
          trackById.set(id, track);
        });
      }

      renderCatalog();
    } catch {
      $('status').textContent = 'Не удалось загрузить архив исполнений.';
    }
  }

  // --- Рендер строк и каталога ---
  function buildRow(t, { onPlay, versions = null, removeFromPl = null } = {}) {
    const row = el('div', 'vfp-row');
    row.dataset.id = t.id;

    const playBtn = el('button', 'vfp-row-play', '▶');
    playBtn.type = 'button';
    playBtn.onclick = onPlay;

    const info = el('div', 'vfp-row-info');
    info.append(
      el('strong', null, t.song),
      el('small', null, `${t.artist} · ${t.dateLabel} · ${fmtTime(t.duration)}${t.exact ? '' : '~'}`)
    );
    if (versions && versions.length > 1) {
      const verBtn = el('button', 'vfp-ver-btn', `${versions.length} исполнений`);
      verBtn.type = 'button';
      verBtn.onclick = e => { e.stopPropagation(); openVersions(versions); };
      info.append(verBtn);
    }

    const nextBtn = el('button', 'vfp-icon-btn', '⏭');
    nextBtn.type = 'button';
    nextBtn.title = 'Смотреть следующим';
    nextBtn.onclick = e => { e.stopPropagation(); enqueueNext(t); };

    const plBtn = el('button', 'vfp-icon-btn', removeFromPl ? '×' : '＋');
    plBtn.type = 'button';
    plBtn.title = removeFromPl ? 'Убрать из плейлиста' : 'Добавить в плейлист';
    plBtn.onclick = e => {
      e.stopPropagation();
      removeFromPl ? removeFromPl(t.id) : openPicker(t);
    };

    row.append(playBtn, info, nextBtn, plBtn);
    row.onclick = e => { if (!e.target.closest('button')) onPlay(); };
    return row;
  }

  function renderCatalog() {
    const q = norm($('search').value);
    const words = q ? q.split(' ') : [];
    const filtered = tracks.filter(t => words.every(w => t.searchKey.includes(w)));

    const map = new Map();
    for (const t of filtered) {
      const key = mode === 'streams' ? t.videoId : t.songKey;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    }

    groups = [...map.values()].map(list =>
      list.sort(mode === 'streams' ? (a, b) => a.start - b.start : (a, b) => b.dateMs - a.dateMs || a.start - b.start)
    );

    const sort = $('sort').value;
    groups.sort((a, b) => {
      if (mode === 'streams' || sort === 'newest') return b[0].dateMs - a[0].dateMs;
      if (sort === 'count') return b.length - a.length || a[0].song.localeCompare(b[0].song, 'ru');
      return a[0].song.localeCompare(b[0].song, 'ru');
    });

    shown = 0;
    $('list').replaceChildren();
    appendPage();

    const totalPerf = filtered.length;
    $('play-all').disabled = $('mix-all').disabled = !totalPerf;
    $('status').textContent = mode === 'streams'
      ? `${groups.length} эфиров · ${totalPerf} исполнений`
      : `${groups.length} песен · ${totalPerf} исполнений`;
  }

  function appendPage() {
    const frag = document.createDocumentFragment();
    for (const list of groups.slice(shown, shown + PAGE_SIZE)) {
    if (mode === 'streams') {
        const card = el('article', 'vfp-stream-card');
        const head = el('div', 'vfp-stream-head');
        const info = el('div', 'vfp-row-info');
        info.append(
          el('strong', null, list[0].dateLabel),
          el('small', null, `${list.length} песен · ${list[0].streamTitle}`)
        );

        const playBtn = el('button', 'primary vfp-stream-play', '▶');
        playBtn.type = 'button';
        playBtn.title = 'Смотреть эфир';
        playBtn.onclick = () => { setQueue([...list]); setShuffle(false); playAt(0); };

        const body = el('div', 'vfp-stream-body');
        body.hidden = true;
        let built = false;

        const toggle = el('button', 'outline vfp-stream-toggle', 'Треклист ▾');
        toggle.type = 'button';
        toggle.setAttribute('aria-expanded', 'false');

        const setOpen = open => {
          if (open && !built) {
            list.forEach((t, idx) =>
              body.append(buildRow(t, { onPlay: () => { setQueue([...list]); setShuffle(false); playAt(idx); } }))
            );
            const closeBottom = el('button', 'outline vfp-stream-collapse', 'Свернуть треклист ▴');
            closeBottom.type = 'button';
            closeBottom.onclick = () => {
              setOpen(false);
              card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            };
            body.append(closeBottom);
            built = true;
          }
          body.hidden = !open;
          card.classList.toggle('is-open', open);
          toggle.setAttribute('aria-expanded', String(open));
          toggle.textContent = open ? 'Свернуть ▴' : 'Треклист ▾';
          if (open) markCurrent();
        };

        toggle.onclick = () => setOpen(body.hidden);

        head.append(info, toggle, playBtn);
        card.append(head, body);
        frag.append(card);
      } else {
        const rep = list[0];
        frag.append(buildRow(rep, {
          versions: list,
          onPlay: () => {
            const reps = groups.map(g => g[0]);
            setQueue(reps);
            playAt(reps.indexOf(rep));
          }
        }));
      }
    }
    shown = Math.min(groups.length, shown + PAGE_SIZE);
    $('list').append(frag);
    $('more').hidden = shown >= groups.length;
    markCurrent();
  }

  // --- Диалог всех исполнений ---
  function openVersions(list) {
    $('versions-title').textContent = list[0].song;
    $('versions-meta').textContent = `${list[0].artist} · ${list.length} исполнений`;
    $('versions-play').onclick = () => { setQueue([...list]); setShuffle(false); $('versions-dialog').close(); playAt(0); };
    const box = $('versions-items');
    box.replaceChildren();
    list.forEach((t, idx) => box.append(buildRow(t, {
      onPlay: () => { setQueue([...list]); setShuffle(false); $('versions-dialog').close(); playAt(idx); }
    })));
    $('versions-dialog').showModal();
    markCurrent();
  }
  $('versions-close').onclick = () => $('versions-dialog').close();

  // --- Пользовательские плейлисты ---
  function renderPlaylists() {
    if (activePlId) { renderPlaylistDetail(); return; }
    $('pl-index').hidden = false;
    $('pl-detail').hidden = true;
    const box = $('pl-cards');
    box.replaceChildren();
    if (!playlists.length) {
      box.append(el('p', 'vfp-empty', 'Плейлистов пока нет. Создайте первый выше или нажмите «＋» на любой песне.'));
      return;
    }
    for (const pl of playlists) {
      const btn = el('button', 'vfp-pl-card');
      btn.type = 'button';
      btn.append(el('strong', null, pl.name), el('small', null, `${pl.ids.length} трек(ов)`));
      btn.onclick = () => { activePlId = pl.id; renderPlaylistDetail(); };
      box.append(btn);
    }
  }

  function renderPlaylistDetail() {
    const pl = playlists.find(p => p.id === activePlId);
    if (!pl) { activePlId = null; renderPlaylists(); return; }
    $('pl-index').hidden = true;
    $('pl-detail').hidden = false;
    $('pl-title').textContent = pl.name;

    const list = pl.ids.map(id => trackById.get(id)).filter(Boolean);
    $('pl-play').disabled = $('pl-shuffle').disabled = !list.length;
    $('pl-play').onclick = () => { setQueue(list); setShuffle(false); playAt(0); };
    $('pl-shuffle').onclick = () => { setQueue(list); setShuffle(true); playAt(Math.floor(Math.random() * list.length)); };
    $('pl-delete').onclick = () => {
      playlists = playlists.filter(p => p.id !== pl.id);
      savePlaylists();
      activePlId = null;
      renderPlaylists();
    };

    const box = $('pl-tracks');
    box.replaceChildren();
    if (!list.length) {
      box.append(el('p', 'vfp-empty', 'В плейлисте пусто. Добавьте фрагменты через кнопку «＋» в каталоге.'));
      return;
    }
    list.forEach((t, idx) => box.append(buildRow(t, {
      onPlay: () => { setQueue(list); setShuffle(false); playAt(idx); },
      removeFromPl: id => {
        pl.ids = pl.ids.filter(x => x !== id);
        savePlaylists();
        renderPlaylistDetail();
      }
    })));
    markCurrent();
  }

  $('pl-back').onclick = () => { activePlId = null; renderPlaylists(); };
  $('pl-create').onsubmit = e => {
    e.preventDefault();
    const name = $('pl-name').value.trim();
    if (!name) return;
    playlists.unshift({ id: Date.now().toString(36), name, ids: [] });
    savePlaylists();
    $('pl-name').value = '';
    renderPlaylists();
  };

  function openPicker(t) {
    pickerTrackId = t.id;
    $('picker-title').textContent = t.song;
    renderPicker();
    $('picker-dialog').showModal();
  }

  function renderPicker() {
    const box = $('picker-list');
    box.replaceChildren();
    if (!playlists.length) {
      box.append(el('p', 'vfp-empty', 'Создайте первый плейлист ниже'));
      return;
    }
    for (const pl of playlists) {
      const has = pl.ids.includes(pickerTrackId);
      const btn = el('button', 'vfp-picker-item', `${has ? '✓ ' : '+ '}${pl.name}`);
      btn.type = 'button';
      btn.onclick = () => {
        pl.ids = has ? pl.ids.filter(id => id !== pickerTrackId) : [...pl.ids, pickerTrackId];
        savePlaylists();
        notify(has ? `Убрано из «${pl.name}»` : `Добавлено в «${pl.name}»`);
        renderPicker();
      };
      box.append(btn);
    }
  }

  $('picker-create').onsubmit = e => {
    e.preventDefault();
    const name = $('picker-new').value.trim();
    if (!name) return;
    const pl = { id: Date.now().toString(36), name, ids: pickerTrackId ? [pickerTrackId] : [] };
    playlists.unshift(pl);
    savePlaylists();
    $('picker-new').value = '';
    notify(`Создан плейлист «${name}»`);
    renderPicker();
  };
  $('picker-close').onclick = () => $('picker-dialog').close();

  // --- События интерфейса ---
  function setMode(m) {
    mode = m;
    $('tab-songs').setAttribute('aria-pressed', String(m === 'songs'));
    $('tab-streams').setAttribute('aria-pressed', String(m === 'streams'));
    $('tab-playlists').setAttribute('aria-pressed', String(m === 'playlists'));
    $('catalog-view').hidden = m === 'playlists';
    $('playlists-view').hidden = m !== 'playlists';
    $('sort').hidden = m === 'streams';
    if (m === 'playlists') renderPlaylists();
    else renderCatalog();
  }

  $('tab-songs').onclick = () => setMode('songs');
  $('tab-streams').onclick = () => setMode('streams');
  $('tab-playlists').onclick = () => setMode('playlists');

  let searchTimer;
  $('search').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderCatalog, 200); };
  $('sort').onchange = renderCatalog;
  $('more').onclick = appendPage;

  $('play-all').onclick = () => {
    const list = mode === 'streams' ? groups.flat() : groups.map(g => g[0]);
    if (!list.length) return;
    setQueue(list); setShuffle(false); playAt(0);
  };
  $('mix-all').onclick = () => {
    const list = mode === 'streams' ? groups.flat() : groups.map(g => g[0]);
    if (!list.length) return;
    setQueue(list); setShuffle(true); playAt(Math.floor(Math.random() * list.length));
  };

  $('play').onclick = () => {
    if (!ytReady || qIndex < 0) return;
    ytPlayer.getPlayerState() === YT.PlayerState.PLAYING ? ytPlayer.pauseVideo() : ytPlayer.playVideo();
  };
  $('next').onclick = () => next(false);
  $('prev').onclick = prev;
  $('shuffle').onclick = () => setShuffle(!shuffle);
  $('repeat').onclick = () => {
    repeat = ({ off: 'all', all: 'one', one: 'off' })[repeat];
    $('repeat').setAttribute('aria-pressed', String(repeat !== 'off'));
    $('repeat').textContent = repeat === 'one' ? '↻1' : '↻';
  };
  $('queue-toggle').onclick = () => {
    const open = $('queue-panel').hidden;
    $('queue-panel').hidden = !open;
    $('queue-toggle').setAttribute('aria-expanded', String(open));
    if (open) renderQueue();
  };

  $('seek').onpointerdown = () => { scrubbing = true; };
  $('seek').oninput = () => {
    const t = queue[qIndex];
    if (t?.duration) $('elapsed').textContent = fmtTime((Number($('seek').value) / 100) * t.duration);
  };
  $('seek').onchange = () => {
    scrubbing = false;
    const t = queue[qIndex];
    if (t?.duration && ytReady) ytPlayer.seekTo(t.start + (Number($('seek').value) / 100) * t.duration, true);
  };
// --- Режимы плеера (mini / controls / full) и перетаскивание ---
  const stage = $('stage');
  const dragHandle = $('drag-handle');
  const POS_KEY = 'clubnika-vfp-mini-pos';
  let viewMode = 'controls';
  let pos = { x: null, y: null };

  try {
    const saved = JSON.parse(localStorage.getItem(POS_KEY) || 'null');
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) pos = saved;
  } catch {}

  function applyMiniPos(x, y, save = false) {
    const rect = stage.getBoundingClientRect();
    const w = rect.width || 204;
    const h = rect.height || 390;
    const pad = 8;
    const clampedX = Math.max(pad, Math.min(window.innerWidth - w - pad, x));
    const clampedY = Math.max(pad, Math.min(window.innerHeight - h - pad, y));
    pos = { x: clampedX, y: clampedY };
    stage.style.setProperty('--vfp-x', `${clampedX}px`);
    stage.style.setProperty('--vfp-y', `${clampedY}px`);
    if (save) { try { localStorage.setItem(POS_KEY, JSON.stringify(pos)); } catch {} }
  }

  function setViewMode(nextMode) {
    viewMode = ['collapsed', 'mini', 'controls', 'full'].includes(nextMode) ? nextMode : 'controls';
    stage.dataset.mode = viewMode;
    document.body.classList.toggle('vfp-mode-collapsed', viewMode === 'collapsed');
    document.body.classList.toggle('vfp-mode-mini', viewMode === 'mini');
    document.body.classList.toggle('vfp-mode-full', viewMode === 'full');
    stage.querySelectorAll('[data-set-mode]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.setMode === viewMode));
    });
    const collapseButton = stage.querySelector('[data-set-mode="collapsed"]');
    const collapsed = viewMode === 'collapsed';
    collapseButton.textContent = collapsed ? '＋' : '−';
    collapseButton.title = collapsed ? 'Развернуть плеер' : 'Свернуть плеер';
    collapseButton.setAttribute('aria-label', collapseButton.title);
    const fullButton = stage.querySelector('[data-set-mode="full"]');
    fullButton.title = viewMode === 'full' ? 'Выйти из полноэкранного режима' : 'На весь экран';
    fullButton.setAttribute('aria-label', fullButton.title);
    fullButton.textContent = viewMode === 'full' ? '×' : '⛶';

    if (viewMode === 'full' && !document.fullscreenElement && stage.requestFullscreen) {
      stage.requestFullscreen().catch(() => {});
    } else if (viewMode !== 'full' && document.fullscreenElement === stage) {
      document.exitFullscreen().catch(() => {});
    }

    if (viewMode === 'mini') {
      requestAnimationFrame(() => {
        const startX = pos.x ?? (window.innerWidth - 216);
        const startY = pos.y ?? (window.innerHeight - 400);
        applyMiniPos(startX, startY);
      });
    }
  }

  stage.querySelectorAll('[data-set-mode]').forEach(btn => {
    btn.onclick = () => setViewMode(['collapsed', 'full'].includes(viewMode) && btn.dataset.setMode === viewMode ? 'controls' : btn.dataset.setMode);
  });

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && viewMode === 'full') setViewMode('controls');
  });

  // Перетаскивание в мини-режиме (работает и мышью, и пальцем)
  let drag = null;
  dragHandle.addEventListener('pointerdown', e => {
    if (viewMode !== 'mini' || e.target.closest('button')) return;
    dragHandle.setPointerCapture(e.pointerId);
    document.body.classList.add('vfp-dragging');
    drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, origX: pos.x || 0, origY: pos.y || 0 };
  });

  dragHandle.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    applyMiniPos(drag.origX + (e.clientX - drag.startX), drag.origY + (e.clientY - drag.startY));
  });

  const endDrag = e => {
    if (!drag || e.pointerId !== drag.id) return;
    document.body.classList.remove('vfp-dragging');
    applyMiniPos(pos.x, pos.y, true);
    drag = null;
  };
  dragHandle.addEventListener('pointerup', endDrag);
  dragHandle.addEventListener('pointercancel', endDrag);

  window.addEventListener('resize', () => {
    if (viewMode === 'mini') applyMiniPos(pos.x ?? 16, pos.y ?? 16);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && viewMode === 'full') setViewMode('controls');
  });

  setViewMode('controls');
  initYouTubeApi();
  loadData();
})();
