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
  const readLocal = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
  const writeLocal = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };
  const PERSONAL = 'clubnika-vfp-personal';
  const SESSION = 'clubnika-vfp-session';
  const validIds = ids => Array.isArray(ids) ? [...new Set(ids.filter(id => typeof id === 'string' && /^[\w-]{11}:\d+$/.test(id)))] : [];
  const personal = readLocal(PERSONAL, {});
  let favorites = validIds(personal.favorites), recent = validIds(personal.recent).slice(0, 100);
  const savePersonal = () => writeLocal(PERSONAL, { favorites, recent });
  let resume = readLocal(SESSION, null), lastCheckpoint = 0;
  let resumeOffset = 0;
  function checkpoint(offset = resumeOffset) {
    const t = queue[qIndex];
    if (!t) return;
    resume = { ids: queue.map(x => x.id), id: t.id, offset: Math.max(0, offset), shuffle, repeat };
    writeLocal(SESSION, resume);
  }
  function toggleFavorite(id) {
    favorites = favorites.includes(id) ? favorites.filter(x => x !== id) : [id, ...favorites];
    savePersonal();
    document.querySelectorAll('[data-favorite]').forEach(btn => {
      const selected = favorites.includes(btn.dataset.favorite);
      btn.textContent = selected ? '♥' : '♡';
      btn.setAttribute('aria-pressed', String(selected));
    });
    if (mode === 'playlists') renderPlaylists();
  }

  // --- Состояние ---
  let tracks = [];          // плоский список всех исполнений
  let allTracks = [], vkLinks = new Map(), archiveReady = false;
  let platform = window.NikaVideoPreference?.get() || 'youtube';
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
  let vkPlayer = null, vkReady = false, vkPlaying = false, vkApi = null;
  let mediaGeneration = 0;
  let ytReady = false;
  let pendingTrack = null;
  let ticker = null;
  let endedFired = false;
  let skipTimer = null;
  let scrubbing = false;
  let noticeTimer = null;

  // События аналитики: общий dataLayer сайта, только после согласия.
  // Тексты поиска и пользовательские названия плейлистов не передаются.
  const analyticsAllowed = () => location.protocol === 'https:' &&
    new URLSearchParams(location.search).get('demo') !== '1' &&
    window.NikaCookieConsent?.allowsAnalytics() === true;
  let analyticsOpened = false;
  function playerEvent(event, track = null, details = {}) {
    if (!analyticsAllowed()) { analyticsOpened = false; return false; }
    const layer = window.dataLayer = window.dataLayer || [];
    if (!analyticsOpened) {
      analyticsOpened = true;
      layer.push({ event: 'vfp_open', source_page: 'video-player.html', platform });
    }
    if (event === 'vfp_open') return true;
    layer.push({ event, source_page: 'video-player.html', platform: track?.platform || platform,
      video_id: track?.videoId ?? null, song_title: track?.song?.slice(0, 100) ?? null,
      song_artist: track?.artist?.slice(0, 100) ?? null, fragment_start: track?.start ?? null,
      fragment_duration: track?.duration ?? null, exact_end: track?.exact ?? null,
      watch_seconds: null, progress_percent: null, player_mode: null, switch_reason: null, ...details });
    return true;
  }
  let playback = null;
  function flushWatch(p = playback) {
    if (!p || p.unreported < 1) return;
    const seconds = Math.floor(p.unreported);
    if (playerEvent('vfp_watch_time', p.track, { watch_seconds: seconds })) p.unreported -= seconds;
    else p.unreported = 0;
  }
  function finishPlayback(reason) {
    if (!playback) return;
    flushWatch();
    if (playback.started && reason !== 'ended') playerEvent('vfp_track_exit', playback.track, { switch_reason: reason });
    playback = null;
  }
  function beginPlayback(track, reason = 'selection') {
    const previous = playback?.track;
    finishPlayback(reason);
    if (previous && previous.id !== track.id) playerEvent('vfp_track_switch', track, { switch_reason: reason });
    playback = { track, started: false, last: null, intervals: [], milestones: new Set(), unreported: 0 };
  }
  function samplePlayback(track, abs) {
    const p = playback;
    if (!p || p.track.id !== track.id) return;
    if (!analyticsAllowed()) {
      p.last = null; p.started = false; p.intervals = []; p.milestones.clear(); p.unreported = 0;
      analyticsOpened = false;
      return;
    }
    if ((track.platform !== 'vk' && ytPlayer?.getVideoData?.()?.video_id !== track.videoId) || abs < track.start || (track.end && abs > track.end + 1)) {
      p.last = null; return;
    }
    const now = performance.now();
    const last = p.last;
    if (last && abs === last.abs && now - last.now < 3000) return;
    p.last = { abs, now };
    if (!last) return;
    const wall = (now - last.now) / 1000;
    const delta = abs - last.abs;
    const rate = track.platform === 'vk' ? 1 : (ytPlayer?.getPlaybackRate?.() || 1);
    // Не засчитываем перемотки, паузы и пропуски таймера.
    if (delta <= 0 || wall > 3 || delta > wall * rate + 0.35) return;
    if (!p.started) p.started = playerEvent('vfp_play_start', track);
    p.unreported += Math.min(wall, delta / rate);
    if (p.unreported >= 30) flushWatch(p);
    if (!track.duration) return;
    const start = Math.max(track.start, last.abs), end = Math.min(track.start + track.duration, abs);
    if (end <= start) return;
    p.intervals.push([start, end]);
    p.intervals.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const interval of p.intervals) {
      const tail = merged[merged.length - 1];
      if (tail && interval[0] <= tail[1]) tail[1] = Math.max(tail[1], interval[1]);
      else merged.push(interval);
    }
    p.intervals = merged;
    const covered = merged.reduce((sum, [a, b]) => sum + b - a, 0);
    for (const percent of [25, 50, 75, 100]) {
      const threshold = track.duration * percent / 100 - (percent === 100 ? 1 : 0);
      if (covered >= threshold && !p.milestones.has(percent) && playerEvent('vfp_progress', track, { progress_percent: percent })) p.milestones.add(percent);
    }
  }
  window.addEventListener('pagehide', () => { flushWatch(); if (playback) playback.last = null; });

  function notify(msg) {
    const box = $('notice');
    box.textContent = msg;
    box.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { box.hidden = true; }, 3000);
  }

  // --- YouTube IFrame Player API ---
 let ytApiLoaded = false, ytApiRequested = false;
  let loadedVideoId = null;
  let ytStartAllowed = false;

  // YouTube должен оставаться видимым: скрытый плеер не воспроизводит видео.
  function youtubeVisible() {
    if (document.hidden || viewMode === 'collapsed') return false;
    const frame = document.querySelector('.vfp-frame-wrap');
    if (!frame) return false;
    const rect = frame.getBoundingClientRect();
    if (rect.width < 200 || rect.height < 200) return false;
    const width = Math.max(0, Math.min(rect.right, window.innerWidth) - Math.max(rect.left, 0));
    const height = Math.max(0, Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0));
    return width * height > rect.width * rect.height / 2;
  }

  function pauseHiddenYouTube(force = false) {
    if (platform !== 'youtube' || (!force && youtubeVisible())) return;
    ytStartAllowed = false;
    if (ytReady && ytPlayer) {
      try { ytPlayer.pauseVideo(); } catch {}
      stopTicker();
      $('play').textContent = '▶';
    }
  }

  function initYouTubeApi() {
    if (window.YT?.Player) { ytApiLoaded = true; return; }
    if (ytApiRequested) return;
    ytApiRequested = true;
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      ytApiLoaded = true;
      if (platform === 'youtube' && pendingTrack && !ytPlayer) {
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
    const generation = mediaGeneration;
    loadedVideoId = initialTrack.videoId;
    ytPlayer = new YT.Player('vfp-yt-player', {
      host: 'https://www.youtube-nocookie.com',
      videoId: initialTrack.videoId,
      playerVars: {
        autoplay: 0,
        start: initialTrack.start,
        rel: 0,
        playsinline: 1,
        modestbranding: 1
      },
      events: {
        onReady: e => {
          if (generation !== mediaGeneration || platform !== 'youtube') return;
          ytReady = true;
          if (pendingTrack) {
            const t = pendingTrack;
            pendingTrack = null;
            loadIntoYT(t, ytStartAllowed);
          } else {
            if (ytStartAllowed && youtubeVisible()) e.target.playVideo();
          }
        },
        onStateChange: e => {
          if (generation !== mediaGeneration || platform !== 'youtube') return;
          const playing = e.data === YT.PlayerState.PLAYING;
          if (playing && !youtubeVisible()) { pauseHiddenYouTube(); return; }
          if (playing) ytStartAllowed = true;
          $('play').textContent = playing ? '⏸' : '▶';
          playing ? startTicker() : stopTicker();
          if (e.data === YT.PlayerState.ENDED && !endedFired) {
            endedFired = true;
            if (youtubeVisible()) next(true);
            else finishPlayback('ended');
          }
        },
        onError: e => {
          if (generation !== mediaGeneration || platform !== 'youtube') return;
          finishPlayback('error');
          const cur = queue[qIndex];
          $('error').textContent = `Не удалось встроить видео (код ${e.data}). Переходим дальше…`;
          clearTimeout(skipTimer);
          if (queue.length > 1) {
            skipTimer = setTimeout(() => {
              if (youtubeVisible() && queue[qIndex]?.id === cur?.id) next(true);
            }, 2500);
          }
        }
      }
    });
  }

  function loadIntoYT(t, allowStart = true) {
    $('placeholder').hidden = true;
    $('error').textContent = '';
    clearTimeout(skipTimer);
    endedFired = false;

    if (t.platform === 'vk') { loadIntoVK(t); return; }
    ytStartAllowed = allowStart && youtubeVisible();
    initYouTubeApi();

    if (!ytPlayer) {
      if (ytApiLoaded) createYTPlayer(t);
      else pendingTrack = t;
      return;
    }
    if (!ytReady) { pendingTrack = t; return; }

    if (!ytStartAllowed) {
      loadedVideoId = t.videoId;
      ytPlayer.cueVideoById({ videoId: t.videoId, startSeconds: t.start });
    } else if (loadedVideoId === t.videoId && typeof ytPlayer.seekTo === 'function') {
      ytPlayer.seekTo(t.start, true);
      ytPlayer.playVideo();
    } else {
      loadedVideoId = t.videoId;
      ytPlayer.loadVideoById({ videoId: t.videoId, startSeconds: t.start });
    }
  }

  function resetMedia() {
    ++mediaGeneration;
    ytStartAllowed = false;
    stopTicker();
    clearTimeout(skipTimer);
    pendingTrack = null;
    try { ytPlayer?.destroy(); } catch {}
    try { vkPlayer?.destroy(); } catch {}
    ytPlayer = vkPlayer = null;
    ytReady = vkReady = vkPlaying = false;
    loadedVideoId = null;
    const frame = document.querySelector('.vfp-frame-wrap');
    frame.querySelectorAll('iframe, #vfp-yt-player').forEach(node => node.remove());
    const host = document.createElement('div');
    host.id = 'vfp-yt-player';
    frame.prepend(host);
    $('play').textContent = '▶';
  }

  function loadVkApi() {
    if (window.VK?.VideoPlayer) return Promise.resolve(window.VK);
    if (!vkApi) vkApi = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://vk.com/js/api/videoplayer.js';
      script.onload = () => window.VK?.VideoPlayer ? resolve(window.VK) : reject(new Error('VK API unavailable'));
      script.onerror = reject;
      document.head.append(script);
    }).catch(error => { vkApi = null; throw error; });
    return vkApi;
  }

  async function loadIntoVK(t) {
    resetMedia();
    const generation = mediaGeneration;
    const current = () => generation === mediaGeneration && platform === 'vk' && queue[qIndex]?.id === t.id;
    const url = new URL(t.embedUrl);
    url.searchParams.set('js_api', '1');
    url.searchParams.set('muted', '0');
    url.searchParams.set('loop', '0');
    const frame = document.createElement('iframe');
    frame.title = 'VK Видео';
    frame.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen = true;
    const attach = () => {
      frame.src = url.href;
      $('yt-player').replaceWith(frame);
    };
    try {
      const api = await loadVkApi();
      if (!current()) return;
      attach();
      const player = vkPlayer = api.VideoPlayer(frame);
      let initialized = false, started = false, adPlaying = false;
      const setPlaying = value => {
        if (!current()) return;
        vkPlaying = value;
        $('play').textContent = value ? '⏸' : '▶';
        value ? startTicker() : stopTicker();
      };
      const unmute = () => { try { player.unmute(); } catch {} };
      player.on('inited', () => {
        if (!current()) return;
        initialized = vkReady = true;
        // URL содержит сопоставленный таймкод; API дополнительно гарантирует позицию.
        try { player.seek(t.start); } catch {}
        unmute();
        try { player.play(); } catch {}
      });
      player.on('started', () => {
        if (!current()) return;
        vkReady = true;
        if (!started) {
          started = true;
          if (!initialized || Number(player.getCurrentTime?.()) < t.start - 2) { try { player.seek(t.start); } catch {} }
          unmute();
        }
        if (!adPlaying) setPlaying(true);
      });
      player.on('resumed', () => { if (!adPlaying) setPlaying(true); });
      player.on('paused', () => setPlaying(false));
      player.on('adStarted', () => { adPlaying = true; setPlaying(false); });
      player.on('adCompleted', () => { adPlaying = false; });
      player.on('timeupdate', state => {
        if (current() && !adPlaying && state?.state === 'playing' && !vkPlaying) { vkReady = true; setPlaying(true); }
      });
      player.on('ended', () => {
        if (!current() || endedFired) return;
        setPlaying(false); endedFired = true; next(true);
      });
      player.on('error', () => {
        if (!current()) return;
        setPlaying(false); finishPlayback('error');
        $('error').textContent = 'Не удалось воспроизвести видео VK. Можно открыть его на площадке.';
      });
    } catch {
      if (!current()) return;
      if (!frame.isConnected) attach();
      $('error').textContent = 'Управление VK недоступно. Используйте кнопки самого видео.';
    }
  }

  const mediaReady = () => platform === 'vk' ? vkReady : ytReady;
  const mediaTime = () => Number(platform === 'vk' ? vkPlayer?.getCurrentTime?.() : ytPlayer?.getCurrentTime?.()) || 0;
  const mediaPlaying = () => platform === 'vk' ? vkPlaying : ytPlayer?.getPlayerState?.() === window.YT?.PlayerState?.PLAYING;
  function mediaPause() { if (platform === 'vk') vkPlayer?.pause(); else ytPlayer?.pauseVideo(); }
  function mediaPlay() {
    if (platform === 'vk') vkPlayer?.play();
    else if (youtubeVisible()) { ytStartAllowed = true; ytPlayer?.playVideo(); }
  }
  function mediaSeek(seconds) { if (platform === 'vk') vkPlayer?.seek(seconds); else ytPlayer?.seekTo(seconds, true); }

  function startTicker() {
    stopTicker();
    ticker = setInterval(() => {
      const t = queue[qIndex];
      if (platform === 'youtube' && !youtubeVisible()) { pauseHiddenYouTube(); return; }
      if (!t || !mediaReady() || !mediaPlaying()) return;
      const abs = mediaTime();
      samplePlayback(t, abs);
      const elapsed = Math.max(0, abs - t.start);
      if (abs >= t.start && (!t.end || abs < t.end)) {
        resumeOffset = elapsed;
        if (recent[0] !== t.id) { recent = [t.id, ...recent.filter(id => id !== t.id)].slice(0, 100); savePersonal(); }
        if (Date.now() - lastCheckpoint > 5000) { checkpoint(elapsed); lastCheckpoint = Date.now(); }
      }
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
    if (playback) playback.last = null;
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

  function playAt(i, record = true, reason = 'selection', offset = 0) {
    if (i < 0 || i >= queue.length) return;
    if (platform === 'youtube' && viewMode === 'collapsed' && !document.hidden && reason !== 'ended') setViewMode('controls');
    if (record && qIndex >= 0 && qIndex !== i) history.push(qIndex);
    qIndex = i;
    remaining.delete(i);

    const t = queue[i];
    resumeOffset = Math.min(Math.max(0, Number(offset) || 0), Math.max(0, t.duration - 1));
    $('resume').hidden = true;
    checkpoint(resumeOffset);
    beginPlayback(t, reason);
    $('title').textContent = t.song;
    $('meta').textContent = `${t.artist} · Эфир ${t.dateLabel}${t.exact ? '' : ' (приблизительная длительность)'}`;
    const ext = $('external');
    ext.href = t.url;
    ext.textContent = t.platform === 'vk' ? 'Открыть в VK Видео ↗' : 'Открыть на YouTube ↗';
    ext.hidden = false;
    $('duration').textContent = fmtTime(t.duration);
    $('elapsed').textContent = fmtTime(resumeOffset);
    $('seek').value = t.duration ? resumeOffset / t.duration * 100 : 0;
    $('seek').disabled = !(t.duration > 0);
    $('queue-toggle').textContent = `≡ ${i + 1} / ${queue.length}`;

    loadIntoYT(resumeOffset ? { ...t, start: t.start + resumeOffset } : t);
    markCurrent();
    renderQueue();
  }

  function next(auto = false) {
    if (qIndex < 0) return;
    if (auto && repeat === 'one') { beginPlayback(queue[qIndex], 'ended'); loadIntoYT(queue[qIndex]); return; }
    if (shuffle) {
      if (!remaining.size) {
        if (auto && repeat !== 'all') { mediaPause(); finishPlayback('ended'); return; }
        remaining = new Set(shuffledIndices());
        if (queue.length === 1) remaining.add(qIndex);
      }
      const nextIdx = [...remaining][0];
      if (nextIdx !== undefined) playAt(nextIdx, true, auto ? 'ended' : 'next');
    } else if (qIndex + 1 < queue.length) {
      playAt(qIndex + 1, true, auto ? 'ended' : 'next');
    } else if (!auto || repeat === 'all') {
      playAt(0, true, auto ? 'ended' : 'next');
    } else {
      mediaPause();
      finishPlayback('ended');
    }
  }

  function prev() {
    if (qIndex < 0) return;
    const t = queue[qIndex];
    const abs = mediaReady() ? mediaTime() : 0;
    if (abs - t.start > 4) { beginPlayback(t, 'restart'); loadIntoYT(t); return; }
    if (history.length) {
      if (shuffle) remaining = new Set([qIndex, ...remaining]);
      playAt(history.pop(), false, 'previous');
    } else if (!shuffle && qIndex > 0) {
      playAt(qIndex - 1, false, 'previous');
    } else {
      beginPlayback(t, 'restart'); loadIntoYT(t);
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

      allTracks = [];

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
            platform: 'youtube',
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
          allTracks.push(track);
        });
      }

      archiveReady = true;
      await applyPlatform(platform);
    } catch {
      $('status').textContent = 'Не удалось загрузить архив исполнений.';
    }
  }

  function toVkTrack(t) {
    const link = vkLinks.get(t.id);
    if (!link || !Number.isSafeInteger(link.seconds)) return null;
    const embed = new URL(link.url);
    const vkId = `${embed.searchParams.get('oid')}_${embed.searchParams.get('id')}`;
    if (embed.origin !== 'https://vkvideo.ru' || embed.pathname !== '/video_ext.php' || !/^-[0-9]+_[0-9]+$/.test(vkId)) return null;
    const next = t.end ? vkLinks.get(`${t.videoId}:${t.end}`) : null;
    const end = next && next.seconds > link.seconds ? next.seconds : t.duration > 0 ? link.seconds + t.duration : null;
    const external = new URL(`https://vkvideo.ru/live${vkId}`);
    external.searchParams.set('t', `${Math.floor(link.seconds / 3600)}h${Math.floor(link.seconds % 3600 / 60)}m${link.seconds % 60}s`);
    return { ...t, platform: 'vk', videoId: vkId, youtubeId: t.videoId, start: link.seconds, end,
      duration: end ? end - link.seconds : 0, exact: false, embedUrl: embed.href, url: external.href };
  }

  const platformButtons = [...document.querySelectorAll('[data-vfp-platform]')];
  let platformGeneration = 0;
  function syncPlatform() {
    document.body.dataset.vfpPlatform = platform;
    platformButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.vfpPlatform === platform)));
    const picker = document.getElementById('video-platform-picker');
    if (picker) picker.value = platform;
    if (viewMode === 'mini') requestAnimationFrame(() => applyMiniPos(pos.x ?? 16, pos.y ?? 16));
  }
  async function applyPlatform(value) {
    const generation = ++platformGeneration;
    const changed = platform !== value;
    const currentId = queue[qIndex]?.id;
    const previousQueue = queue.map(t => t.id);
    if (changed) {
      finishPlayback('platform_change');
      resetMedia();
      setQueue([]);
      $('placeholder').hidden = false;
      $('title').textContent = 'Ничего не воспроизводится';
      $('meta').textContent = '';
      $('external').hidden = true;
      $('duration').textContent = $('elapsed').textContent = '0:00';
      $('seek').value = 0;
      $('seek').disabled = true;
      $('queue-toggle').textContent = '≡ 0';
      $('error').textContent = '';
      for (const id of ['versions-dialog', 'picker-dialog']) if ($(id).open) $(id).close();
    }
    platform = value;
    syncPlatform();
    if (changed) playerEvent('vfp_platform_change');
    if (!archiveReady) return;
    if (value === 'vk') {
      $('status').textContent = 'Загрузка каталога VK…';
      tracks = []; trackById = new Map(); groups = [];
      $('list').replaceChildren();
      $('play-all').disabled = $('mix-all').disabled = true;
      $('more').hidden = true;
      if (mode === 'playlists') renderPlaylists();
      vkLinks = await window.NikaVideoPreference.loadLinks();
      if (generation !== platformGeneration) return;
    }
    tracks = value === 'vk' ? allTracks.map(toVkTrack).filter(Boolean) : allTracks;
    trackById = new Map(tracks.map(t => [t.id, t]));
    if (qIndex < 0 && !previousQueue.length) {
      $('resume').hidden = !resume || !trackById.has(resume.id);
      if (!$('resume').hidden) $('resume').textContent = `▶ Продолжить: ${trackById.get(resume.id).song} · ${fmtTime(resume.offset)}`;
    }
    renderCatalog();
    if (mode === 'playlists') renderPlaylists();
    if (changed && previousQueue.length) {
      const available = previousQueue.map(id => trackById.get(id)).filter(Boolean);
      setQueue(available);
      const index = available.findIndex(t => t.id === currentId);
      if (index >= 0) playAt(index, false, 'platform_change');
      else if (available.length) notify('Текущая песня отсутствует на выбранной площадке. Выберите другую.');
      else notify('В очереди нет исполнений на выбранной площадке.');
    }
    renderQueue();
    if (value === 'vk' && !tracks.length) $('status').textContent = 'Нет доступных исполнений VK. Попробуйте YouTube.';
  }
  platformButtons.forEach(btn => btn.onclick = () => window.NikaVideoPreference?.set(btn.dataset.vfpPlatform));
  document.addEventListener('clubnika:video-platform-change', e => applyPlatform(e.detail.platform));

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

    const fav = el('button', 'vfp-icon-btn', favorites.includes(t.id) ? '♥' : '♡');
    fav.type = 'button';
    fav.dataset.favorite = t.id;
    fav.title = 'Избранное';
    fav.setAttribute('aria-label', 'Избранное');
    fav.setAttribute('aria-pressed', String(favorites.includes(t.id)));
    fav.onclick = () => toggleFavorite(t.id);
    row.append(playBtn, info, fav, nextBtn, plBtn);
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
  const personalLists = () => [{ id: '@favorites', name: '♥ Избранное', ids: favorites }, { id: '@recent', name: 'Недавно просмотренные', ids: recent }];
  function renderPlaylists() {
    if (activePlId) { renderPlaylistDetail(); return; }
    $('pl-index').hidden = false;
    $('pl-detail').hidden = true;
    const box = $('pl-cards');
    box.replaceChildren();
    for (const pl of [...personalLists(), ...playlists]) {
      const btn = el('button', 'vfp-pl-card');
      btn.type = 'button';
      const available = pl.ids.filter(id => trackById.has(id)).length;
      btn.append(el('strong', null, pl.name), el('small', null, `${available} из ${pl.ids.length} треков`));
      btn.onclick = () => { activePlId = pl.id; renderPlaylistDetail(); };
      box.append(btn);
    }
  }

  function renderPlaylistDetail() {
    const pl = [...personalLists(), ...playlists].find(p => p.id === activePlId);
    if (!pl) { activePlId = null; renderPlaylists(); return; }
    $('pl-index').hidden = true;
    $('pl-detail').hidden = false;
    $('pl-title').textContent = pl.name;
    const system = pl.id.startsWith('@');
    $('pl-delete').hidden = system;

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
      box.append(el('p', 'vfp-empty', pl.ids.length ? 'Нет исполнений на выбранной площадке.' : 'В плейлисте пусто. Добавьте фрагменты через кнопку «＋» в каталоге.'));
      return;
    }
    list.forEach((t, idx) => box.append(buildRow(t, {
      onPlay: () => { setQueue(list); setShuffle(false); playAt(idx); },
      removeFromPl: id => {
        if (pl.id === '@favorites') { toggleFavorite(id); return; }
        if (pl.id === '@recent') { recent = recent.filter(x => x !== id); savePersonal(); }
        else { pl.ids = pl.ids.filter(x => x !== id); savePlaylists(); }
        renderPlaylistDetail();
      }
    })));
    markCurrent();
  }

  $('pl-back').onclick = () => { activePlId = null; renderPlaylists(); };
  $('pl-export').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, playlists, favorites }, null, 2)], { type: 'application/json' }));
    const a = el('a'); a.href = url; a.download = 'clubnika-playlists.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  $('pl-import').onclick = () => $('pl-file').click();
  $('pl-file').onchange = async () => {
    const file = $('pl-file').files?.[0]; $('pl-file').value = '';
    if (!file) return;
    try {
      if (file.size > 2000000) throw new Error();
      const data = JSON.parse(await file.text());
      if (data.version !== 1 || !Array.isArray(data.playlists) || !Array.isArray(data.favorites) || !data.playlists.every(p => p && typeof p.name === 'string' && Array.isArray(p.ids))) throw new Error();
      for (const p of data.playlists) {
        const name = p.name.trim().slice(0, 40); if (!name) continue;
        const existing = playlists.find(x => x.name === name);
        if (existing) existing.ids = validIds([...existing.ids, ...p.ids]);
        else playlists.push({ id: `import-${Date.now()}-${playlists.length}`, name, ids: validIds(p.ids) });
      }
      favorites = validIds([...favorites, ...data.favorites]); savePersonal(); savePlaylists(); renderPlaylists(); renderCatalog(); notify('Плейлисты импортированы');
    } catch { notify('Не удалось импортировать файл плейлистов'); }
  };
  $('pl-create').onsubmit = e => {
    e.preventDefault();
    const name = $('pl-name').value.trim();
    if (!name) return;
    playlists.unshift({ id: Date.now().toString(36), name, ids: [] });
    savePlaylists();
    playerEvent('vfp_playlist_create');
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
    playerEvent('vfp_playlist_create');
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
    if (!mediaReady() || qIndex < 0) return;
    if (endedFired) { const t = queue[qIndex]; beginPlayback(t, 'restart'); loadIntoYT(t); return; }
    mediaPlaying() ? mediaPause() : mediaPlay();
  };
  $('resume').onclick = () => {
    if (!resume) return;
    const saved = resume;
    const list = validIds(saved.ids).map(id => trackById.get(id)).filter(Boolean);
    const index = list.findIndex(t => t.id === saved.id);
    if (index < 0) return;
    setQueue(list); setShuffle(!!saved.shuffle);
    if (['off', 'all', 'one'].includes(saved.repeat)) { repeat = saved.repeat; $('repeat').setAttribute('aria-pressed', String(repeat !== 'off')); $('repeat').textContent = repeat === 'one' ? '↻1' : '↻'; }
    playAt(index, false, 'resume', saved.offset);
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
    if (playback) playback.last = null;
    const t = queue[qIndex];
    if (t?.duration && mediaReady()) {
      resumeOffset = Number($('seek').value) / 100 * t.duration;
      mediaSeek(t.start + resumeOffset); checkpoint();
    }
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
    const previousMode = viewMode;
    viewMode = ['collapsed', 'mini', 'controls', 'full'].includes(nextMode) ? nextMode : 'controls';
    if (viewMode !== previousMode) playerEvent('vfp_mode', null, { player_mode: viewMode });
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
        pauseHiddenYouTube();
      });
    }
    if (viewMode === 'collapsed') pauseHiddenYouTube();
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
    pauseHiddenYouTube();
  });

  document.addEventListener('visibilitychange', () => pauseHiddenYouTube());
  window.addEventListener('pagehide', () => pauseHiddenYouTube(true));
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(() => pauseHiddenYouTube(), { threshold: [0, 0.5, 1] });
    observer.observe(document.querySelector('.vfp-frame-wrap'));
  }

  let keyboardMuted = false;
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && viewMode === 'full') setViewMode('controls');
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.target.closest?.('input, textarea, select, button, a, [contenteditable], dialog') || document.querySelector('dialog[open]')) return;
    const key = e.code;
    const t = queue[qIndex];
    if (key === 'Space') $('play').click();
    else if (key === 'KeyN') next();
    else if (key === 'KeyP') prev();
    else if (key === 'KeyS') setShuffle(!shuffle);
    else if (key === 'KeyF') setViewMode(viewMode === 'full' ? 'controls' : 'full');
    else if (key === 'KeyM' && mediaReady()) {
      const player = platform === 'vk' ? vkPlayer : ytPlayer;
      keyboardMuted = !(typeof player?.isMuted === 'function' ? player.isMuted() : keyboardMuted);
      if (keyboardMuted) player?.mute?.();
      else if (platform === 'vk') player?.unmute?.();
      else player?.unMute?.();
    }
    else if (['ArrowLeft', 'ArrowRight'].includes(key) && t?.duration && mediaReady()) mediaSeek(Math.max(t.start, Math.min(t.end - 0.1, mediaTime() + (key === 'ArrowLeft' ? -5 : 5))));
    else return;
    e.preventDefault();
  });
  window.addEventListener('pagehide', () => checkpoint());

  setViewMode('controls');
  syncPlatform();
  playerEvent('vfp_open');
  loadData();
})();
