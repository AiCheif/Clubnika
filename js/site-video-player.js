/* Shared video modal with verified same-video platform alternatives. */
(() => {
  if (document.getElementById('video-modal')) return;
  document.body.insertAdjacentHTML('beforeend', `<dialog class="video-modal" id="video-modal" aria-labelledby="video-modal-title">
  <button type="button" class="close" id="video-modal-close" aria-label="Закрыть плеер">×</button>
  <div class="video-modal-head">
    <span class="video-modal-meta" id="video-modal-meta"></span>
    <h2 id="video-modal-title"></h2>
  </div>
  <div class="video-modal-frame">
    <iframe id="video-modal-iframe" title="Видеопроигрыватель YouTube" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
  </div>
  <div class="video-modal-failure" id="video-modal-failure" role="status" hidden>
    <strong id="video-modal-failure-text"></strong>
    <p id="video-modal-failure-hint">Повторите загрузку или откройте видео напрямую.</p>
    <div class="video-modal-failure-actions">
      <button type="button" class="outline" id="video-modal-switch-vk">Переключиться на VK</button>
      <button type="button" class="outline" id="video-modal-retry">Повторить</button>
      <button type="button" class="outline" id="video-modal-wait">Продолжить ожидание</button>
    </div>
  </div>
  <div class="video-modal-foot">
    <div id="video-modal-platforms" class="video-modal-platforms" role="group" aria-label="Площадка просмотра" hidden><button type="button" data-modal-platform="youtube">YouTube</button><button type="button" data-modal-platform="vk">VK Видео</button></div>
    <small id="video-modal-platform-only"></small>
    <span>Если видео не запускается из-за ограничений автора, откройте его напрямую:</span>
    <a class="outline" id="video-modal-external" href="https://www.youtube.com/@nikamoiseeva" target="_blank" rel="noopener noreferrer">Открыть на YouTube ↗</a>
  </div>
</dialog>`);
  const modal = document.getElementById('video-modal');
  let iframe = document.getElementById('video-modal-iframe');
  const titleEl = document.getElementById('video-modal-title');
  const metaEl = document.getElementById('video-modal-meta');
  const externalEl = document.getElementById('video-modal-external');
  const closeBtn = document.getElementById('video-modal-close');
  if (!modal || !iframe || typeof modal.showModal !== 'function') return;

  let savedScrollY = 0;
  let lastTrigger = null;
  let vkApi = null;
  let vkPlayer = null;
  let youtubeApi = null;
  let youtubePlayer = null;
  let loadTimer = null;
  let currentLink = null, alternatives = {}, pairPending = false;
  let playbackToken = 0;
  const failure = document.getElementById('video-modal-failure');
  const failureText = document.getElementById('video-modal-failure-text');
  const platformControls = document.getElementById('video-modal-platforms');
  const platformOnly = document.getElementById('video-modal-platform-only');
  const switchButton = document.getElementById('video-modal-switch-vk');
  const activePlatform = () => currentLink?.dataset.videoPlatform === 'vk' ? 'vk' : 'youtube';
  function syncAlternatives() {
    const active = activePlatform(), other = active === 'vk' ? 'youtube' : 'vk';
    const hasOther = !!alternatives[other];
    platformControls.hidden = !hasOther;
    platformOnly.textContent = pairPending ? '' : hasOther ? '' : `Только ${active === 'vk' ? 'VK Видео' : 'YouTube'}`;
    platformOnly.hidden = !platformOnly.textContent;
    for (const button of platformControls.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.modalPlatform === active));
    switchButton.hidden = !hasOther;
    switchButton.textContent = `Переключиться на ${other === 'vk' ? 'VK Видео' : 'YouTube'}`;
    document.getElementById('video-modal-failure-hint').textContent = hasOther ? 'Попробуйте другую площадку или повторите загрузку.' : 'Повторите загрузку или откройте видео напрямую.';
  }
  const snapshot = link => ({href:link.href,dataset:{...link.dataset},textContent:link.textContent});
  function vkEmbed(id) {
    const [oid,videoId] = id.split('_');
    return `https://vkvideo.ru/video_ext.php?${new URLSearchParams({oid,id:videoId,autoplay:'1'})}`;
  }
  async function resolveAlternatives(link, token) {
    const preference = window.NikaVideoPreference, data = link.dataset;
    const active = activePlatform();
    const found = {[active]:link};
    const start = Number(data.start || 0);
    const youtube = (id, seconds = 0) => ({...link, href:`https://www.youtube.com/watch?v=${id}${seconds ? `&t=${seconds}s` : ''}`,dataset:{...data,videoId:id,videoPlatform:'youtube',start:String(seconds)}});
    const vk = url => ({...link,href:url,dataset:{...data,videoPlatform:'vk'}});
    if (data.vkUrl && /^[\w-]{11}$/.test(data.videoId || '')) {
      found.youtube = youtube(data.videoId,start); found.vk = vk(data.vkUrl);
    } else if (data.videoType === 'short' && !data.start && preference) {
      const pairs = await preference.loadClipPairs();
      const pair = pairs.find(p => active === 'vk' ? p.vkId === data.videoId : p.youtubeId === data.videoId);
      if (pair) { found.youtube = youtube(pair.youtubeId); found.vk = vk(vkEmbed(pair.vkId)); }
    } else if (data.videoType === 'stream' && /^[\w-]{11}$/.test(data.videoId || '') && data.start && preference) {
      await preference.loadLinks();
      const match = preference.findMatch(data.videoId,start);
      if (match) { found.youtube = youtube(data.videoId,start); found.vk = vk(match.url); }
    }
    if (!isCurrent(token)) return;
    alternatives = found; pairPending = false; syncAlternatives();
  }

  const isCurrent = token => token === playbackToken && modal.open;
  function clearLoadTimer() {
    clearTimeout(loadTimer);
    loadTimer = null;
  }
  function showFailure(token, timedOut = false) {
    if (!isCurrent(token)) return;
    clearLoadTimer();
    const name = activePlatform() === 'vk' ? 'VK Видео' : 'YouTube';
    failureText.textContent = timedOut ? `${name} долго не отвечает` : `Не удалось загрузить видео: ${name}`;
    failure.hidden = false;
  }
  function watchLoading(token) {
    clearLoadTimer();
    loadTimer = setTimeout(() => showFailure(token, true), 15000);
  }

  function loadYoutubeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (!youtubeApi) youtubeApi = new Promise((resolve, reject) => {
      const previous = window.onYouTubeIframeAPIReady;
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      const timeout = setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timeout);
        script.remove();
        if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous;
        reject();
      }
      function ready() {
        clearTimeout(timeout);
        if (window.onYouTubeIframeAPIReady === ready) window.onYouTubeIframeAPIReady = previous;
        try { previous?.(); } catch { /* Do not prevent our player from loading. */ }
        if (window.YT?.Player) resolve(window.YT); else fail();
      }
      window.onYouTubeIframeAPIReady = ready;
      script.onerror = fail;
      document.head.append(script);
    }).catch(() => { youtubeApi = null; return null; });
    return youtubeApi;
  }

  async function connectYoutube(token, frame, isShort) {
    const api = await loadYoutubeApi();
    if (!isCurrent(token)) return;
    if (!api) { showFailure(token, true); return; }
    try {
      youtubePlayer = new api.Player(frame, {events: {
        onReady: () => {
          if (!isCurrent(token)) return;
          clearLoadTimer();
          failure.hidden = true;
        },
        onStateChange: event => {
          if (!isCurrent(token)) return;
          if (event.data === 3) { watchLoading(token); return; }
          clearLoadTimer();
          if (event.data === 1) failure.hidden = true;
          if (event.data === 0 && isShort) modal.close();
        },
        onAutoplayBlocked: () => { if (isCurrent(token)) clearLoadTimer(); },
        onError: () => showFailure(token)
      }});
    } catch { showFailure(token, true); }
  }

  function loadVkApi() {
    if (window.VK?.VideoPlayer) return Promise.resolve(window.VK);
    if (!vkApi) vkApi = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://vk.com/js/api/videoplayer.js';
      script.onload = () => window.VK?.VideoPlayer ? resolve(window.VK) : reject();
      script.onerror = reject;
      document.head.append(script);
    }).catch(() => { vkApi = null; return null; });
    return vkApi;
  }

  async function enableVkSound(token, frame, isShort) {
    const api = await loadVkApi();
    if (!api || token !== playbackToken || !modal.open) return;
    try {
      const player = api.VideoPlayer(frame);
      vkPlayer = player;
      const unmute = () => {
        if (token !== playbackToken || !modal.open) return;
        try { player.unmute(); } catch { /* Native sound control remains available. */ }
      };
      let initialized = false, started = false;
      player.on('inited', () => {
        if (!initialized && !started) { initialized = true; unmute(); }
      });
      player.on('started', () => {
        if (!started) { started = true; unmute(); }
      });
      if (isShort) {
        const closeClip = () => { if (isCurrent(token)) modal.close(); };
        let lastTime = null, lastDuration = null;
        player.on('ended', closeClip);
        player.on('timeupdate', state => {
          if (!isCurrent(token)) return;
          let time, duration;
          try {
            time = Number(state?.time ?? player.getCurrentTime?.());
            duration = Number(state?.duration ?? player.getDuration?.());
          } catch { return; }
          if (!Number.isFinite(time) || time < 0 || !Number.isFinite(duration) || duration <= 0) return;
          // Some VK clips repeat without emitting ended. Detect the end of
          // the actual media timeline, not a wall-clock playback timeout.
          const atEnd = time >= duration - 0.12;
          const restarted = lastTime !== null && lastDuration === duration &&
            lastTime >= duration - 1 && time < 0.5 && time < lastTime;
          if (atEnd || restarted) { closeClip(); return; }
          lastTime = time;
          lastDuration = duration;
        });
      }
    } catch { /* Playback remains available without the API. */ }
  }

  function openPlayer(link, trigger = null, switching = false) {
    const isVk = link.dataset.videoPlatform === 'vk';
    const videoId = link.dataset.videoId;
    let vkUrl;
    if (isVk) {
      try { vkUrl = new URL(link.href); } catch { return false; }
      if (vkUrl.origin !== 'https://vkvideo.ru' || vkUrl.pathname !== '/video_ext.php') return false;
    } else if (!/^[\w-]{11}$/.test(videoId || '')) return false;
    const isShort = link.dataset.videoType === 'short';
    const start = Math.max(0, parseInt(link.dataset.start || '0', 10) || 0);
    const params = new URLSearchParams({autoplay: '1', rel: '0', playsinline: '1', enablejsapi: '1', origin: location.origin});
    if (start > 0) params.set('start', String(start));

    if (!modal.open) savedScrollY = window.scrollY;
    else resetPlayback();
    if (trigger) lastTrigger = trigger;
    currentLink = snapshot(link);

    modal.classList.toggle('is-short', isShort);
    titleEl.textContent = link.dataset.videoTitle || link.textContent.trim();
    metaEl.textContent = link.dataset.videoMeta || '';
    metaEl.hidden = !metaEl.textContent;
    externalEl.href = link.href;
    const platformName = isVk ? 'VK Видео' : 'YouTube';
    externalEl.textContent = `Открыть в ${platformName} ↗`;
    iframe.title = `Видеоплеер ${platformName}`;
    const token = ++playbackToken;
    if (!switching) { alternatives = {[isVk ? 'vk' : 'youtube']:currentLink}; pairPending = true; }
    syncAlternatives();
    failure.hidden = true;
    if (isVk) {
      vkUrl.searchParams.set('js_api', '1');
      vkUrl.searchParams.set('muted', '0');
      if (isShort) vkUrl.searchParams.set('loop', '0');
    }
    iframe.src = isVk ? vkUrl.href : `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
    if (!modal.open) modal.showModal();
    if (isVk) enableVkSound(token, iframe, isShort);
    else { watchLoading(token); connectYoutube(token, iframe, isShort); }
    if (!switching) resolveAlternatives(currentLink, token);
    return true;
  }

  document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[data-video-id], a[data-video-platform="vk"]');
    if (!link) return;
    if (openPlayer(link, link)) event.preventDefault();
  });

  closeBtn.addEventListener('click', () => modal.close());
  modal.addEventListener('click', event => {
    if (event.target === modal) modal.close();
  });
  function resetPlayback() {
    ++playbackToken;
    clearLoadTimer();
    failure.hidden = true;
    const replacement = iframe.cloneNode(false);
    replacement.src = 'about:blank';
    const container = iframe.parentNode;
    try { vkPlayer?.destroy(); } catch { /* Replace the old frame below. */ }
    try { youtubePlayer?.destroy(); } catch { /* Replace the old frame below. */ }
    if (iframe.parentNode) iframe.replaceWith(replacement);
    else container.append(replacement);
    vkPlayer = youtubePlayer = null;
    iframe = replacement;
  }
  document.getElementById('video-modal-retry').addEventListener('click', () => {
    if (currentLink) openPlayer(currentLink, null, !pairPending);
  });
  document.getElementById('video-modal-wait').addEventListener('click', () => { failure.hidden = true; });
  function switchPlatform(platform) {
    if (platform === activePlatform() || !alternatives[platform]) return;
    if (openPlayer(alternatives[platform], null, true)) window.NikaVideoPreference?.set(platform);
  }
  platformControls.addEventListener('click', event => {const button=event.target.closest('[data-modal-platform]');if(button)switchPlatform(button.dataset.modalPlatform);});
  switchButton.addEventListener('click', () => switchPlatform(activePlatform() === 'vk' ? 'youtube' : 'vk'));
  modal.addEventListener('close', () => {
    resetPlayback();
    if (lastTrigger?.isConnected && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus({preventScroll: true});
    }
    window.scrollTo({top: savedScrollY, behavior: 'instant'});
    currentLink=null; alternatives={}; pairPending=false;
  });
})();
