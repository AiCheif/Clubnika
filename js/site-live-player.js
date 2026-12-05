/* Draggable floating live player (Twitch + YouTube) visible only during active stream. */
(() => {
  const script = document.currentScript;
  const rootUrl = script?.src ? new URL('../', script.src) : new URL('./', location.href);
  const LIVE_JSON_URL = new URL('data/live.json', rootUrl).href;
  const POS_KEY = 'clubnika_live_dock_pos';
  const PLATFORM_KEY = 'clubnika_live_platform';
  const YT_ID_RE = /^[a-zA-Z0-9_-]{11}$/;

  let liveConfig = window.__nikaLiveConfig || null;
  let isOpen = false;
  let isMinimized = false;
  let activeSourceKey = '';
  let sseConnected = false;
  let preferredPlatform = 'twitch';

  try {
    const savedPlatform = sessionStorage.getItem(PLATFORM_KEY);
    if (savedPlatform === 'youtube' || savedPlatform === 'twitch') {
      preferredPlatform = savedPlatform;
    }
  } catch {}

  function getFirebaseUrl() {
    const site = window.NikaSiteConfig;
    return (typeof site?.firebaseLiveUrl === 'string' && site.firebaseLiveUrl.trim())
      ? site.firebaseLiveUrl.trim()
      : 'https://clubnika-2ceb2-default-rtdb.europe-west1.firebasedatabase.app/siteState.json';
  }

  function timestamp(value) {
    if (typeof value !== 'string') return NaN;
    const trimmed = value.trim();
    return /T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(trimmed)
      ? Date.parse(trimmed)
      : NaN;
  }

  function isStreamLive(cfg, now = Date.now()) {
    if (!cfg || typeof cfg !== 'object') return false;
    const until = timestamp(cfg.liveUntil);
    return cfg.status === 'live' && Number.isFinite(until) && until > now;
  }

  function extractTwitchChannel(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
    try {
      const u = new URL(rawUrl.trim());
      const host = u.hostname.toLowerCase();
      if (u.protocol !== 'https:' || (host !== 'twitch.tv' && !host.endsWith('.twitch.tv'))) return null;
      const slug = u.pathname.replace(/^\/+|\/+$/g, '').split('/')[0];
      if (!slug || ['videos', 'directory', 'settings', 'subscriptions'].includes(slug.toLowerCase())) return null;
      return /^[a-zA-Z0-9_]{3,25}$/.test(slug) ? slug : null;
    } catch {
      return null;
    }
  }

  function extractYouTubeId(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
    try {
      const u = new URL(rawUrl.trim());
      const host = u.hostname.toLowerCase();
      if (u.protocol !== 'https:') return null;
      let id = u.searchParams.get('v');
      if (!id && (host === 'youtu.be' || host.endsWith('.youtu.be'))) {
        id = u.pathname.slice(1).split('/')[0] || null;
      }
      if (!id && (host === 'youtube.com' || host.endsWith('.youtube.com'))) {
        const m = u.pathname.match(/^\/(?:live|shorts|embed)\/([^/?#]+)/);
        id = m ? m[1] : null;
      }
      return id && YT_ID_RE.test(id) ? id : null;
    } catch {
      return null;
    }
  }

  function resolveSources(cfg) {
    const siteCfg = window.NikaSiteConfig || {};
    const ytId = extractYouTubeId(cfg?.links?.youtube);
    const twChannel =
      extractTwitchChannel(cfg?.links?.twitch) ||
      extractTwitchChannel(siteCfg.liveDefaults?.twitch) ||
      'nikaclub';

    return {
      twitch: twChannel ? { type: 'twitch', id: twChannel, label: 'Twitch' } : null,
      youtube: ytId ? { type: 'youtube', id: ytId, label: 'YouTube' } : null
    };
  }

  function pickActiveSource(cfg) {
    const sources = resolveSources(cfg);
    if (preferredPlatform === 'youtube' && sources.youtube) return sources.youtube;
    if (preferredPlatform === 'twitch' && sources.twitch) return sources.twitch;
    return sources.twitch || sources.youtube;
  }

  if (!document.getElementById('site-live-player-style')) {
    const style = document.createElement('style');
    style.id = 'site-live-player-style';
    style.textContent = `
      .live-header-btn{
        display:inline-flex;align-items:center;gap:6px;
        padding:6px 11px;border-radius:999px;border:1px solid rgba(255,95,126,.45);
        background:rgba(255,56,96,.16);color:inherit;font:600 13px/1.2 inherit;
        cursor:pointer;white-space:nowrap;transition:background .2s,transform .15s;
      }
      .live-header-btn[hidden]{display:none}
      .live-header-btn:hover{background:rgba(255,56,96,.28)}
      .live-header-dot{
        width:7px;height:7px;border-radius:50%;background:#ff3b5c;
        box-shadow:0 0 8px #ff3b5c;flex:none;
      }
      .live-float-dock{
        position:fixed;right:14px;bottom:14px;z-index:950;
        width:min(400px,calc(100vw - 28px));
        border-radius:14px;overflow:hidden;
        background:#141218;color:#fff;
        border:1px solid rgba(255,255,255,.16);
        box-shadow:0 14px 36px rgba(0,0,0,.45);
        transition:width .18s ease;
      }
      .live-float-dock[hidden]{display:none}
      .live-float-dock.is-minimized{width:260px}
      .live-float-bar{
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding:7px 10px;background:rgba(255,255,255,.07);font-size:12.5px;font-weight:600;
        cursor:grab;user-select:none;touch-action:none;
      }
      .live-float-dock.is-dragging{transition:none}
      .live-float-dock.is-dragging .live-float-bar{cursor:grabbing}
      .live-float-dock.is-dragging iframe{pointer-events:none}
      .live-float-title{display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .live-float-actions{display:flex;align-items:center;gap:4px;flex:none}
      .live-float-actions button{
        height:26px;min-width:26px;padding:0 6px;border:0;border-radius:7px;
        background:rgba(255,255,255,.12);color:#fff;cursor:pointer;font:600 12px/1 inherit;
      }
      .live-float-actions button[hidden]{display:none}
      .live-float-actions button:hover{background:rgba(255,255,255,.22)}
      .live-float-frame{position:relative;aspect-ratio:16/9;background:#000}
      .live-float-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
      @media (max-width:600px){
        .live-float-dock{right:10px;bottom:10px;width:min(310px,calc(100vw - 20px))}
        .live-float-dock.is-minimized{width:240px}
      }
    `;
    document.head.appendChild(style);
  }

  const actions = document.querySelector('.site-nav-actions');
  const headerBtn = document.createElement('button');
  headerBtn.type = 'button';
  headerBtn.className = 'live-header-btn';
  headerBtn.hidden = true;
  headerBtn.innerHTML = '<span class="live-header-dot" aria-hidden="true"></span><span>Эфир</span>';
  if (actions) actions.prepend(headerBtn);

  const dock = document.createElement('aside');
  dock.className = 'live-float-dock';
  dock.hidden = true;
  dock.setAttribute('aria-label', 'Плеер прямого эфира');
  dock.innerHTML = `
    <div class="live-float-bar" id="live-float-bar">
      <span class="live-float-title"><span class="live-header-dot" aria-hidden="true"></span><span id="live-float-label">Эфир · Twitch</span></span>
      <div class="live-float-actions">
        <button type="button" data-action="switch" title="Переключить площадку" hidden>YT</button>
        <button type="button" data-action="min" title="Уменьшить окно" aria-label="Уменьшить окно">—</button>
        <button type="button" data-action="close" title="Закрыть плеер" aria-label="Закрыть плеер">×</button>
      </div>
    </div>
    <div class="live-float-frame" id="live-float-frame"></div>
  `;
  document.body.appendChild(dock);

  const dragBar = dock.querySelector('#live-float-bar');
  const titleLabel = dock.querySelector('#live-float-label');
  const frameBox = dock.querySelector('#live-float-frame');
  const switchBtn = dock.querySelector('[data-action="switch"]');
  const minBtn = dock.querySelector('[data-action="min"]');

  function applyPosition(left, top, save = true) {
    const rect = dock.getBoundingClientRect();
    const maxLeft = Math.max(0, window.innerWidth - rect.width);
    const maxTop = Math.max(0, window.innerHeight - rect.height);
    const clampedLeft = Math.round(Math.min(Math.max(0, left), maxLeft));
    const clampedTop = Math.round(Math.min(Math.max(0, top), maxTop));

    dock.style.left = `${clampedLeft}px`;
    dock.style.top = `${clampedTop}px`;
    dock.style.right = 'auto';
    dock.style.bottom = 'auto';

    if (save) {
      try {
        sessionStorage.setItem(POS_KEY, JSON.stringify({ left: clampedLeft, top: clampedTop }));
      } catch {}
    }
  }

  function restoreSavedPosition() {
    try {
      const raw = sessionStorage.getItem(POS_KEY);
      if (!raw) return;
      const pos = JSON.parse(raw);
      if (typeof pos?.left === 'number' && typeof pos?.top === 'number') {
        applyPosition(pos.left, pos.top, false);
      }
    } catch {}
  }

  function clampCurrentPosition() {
    if (dock.hidden || !dock.style.left || !dock.style.top) return;
    applyPosition(parseFloat(dock.style.left), parseFloat(dock.style.top), false);
  }

  let dragState = null;

  dragBar.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.target.closest('button')) return;

    const rect = dock.getBoundingClientRect();
    dragState = {
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top
    };
    dock.classList.add('is-dragging');
    dragBar.setPointerCapture(e.pointerId);
  });

  dragBar.addEventListener('pointermove', (e) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    applyPosition(e.clientX - dragState.offsetX, e.clientY - dragState.offsetY, false);
  });

  function stopDragging(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    dragState = null;
    dock.classList.remove('is-dragging');
    if (dock.style.left && dock.style.top) {
      applyPosition(parseFloat(dock.style.left), parseFloat(dock.style.top), true);
    }
  }

  dragBar.addEventListener('pointerup', stopDragging);
  dragBar.addEventListener('pointercancel', stopDragging);
  window.addEventListener('resize', clampCurrentPosition);

  function mountIframe(source) {
    if (!source) return;
    const key = `${source.type}:${source.id}`;
    if (activeSourceKey === key && frameBox.firstElementChild) return;
    activeSourceKey = key;

    let src = '';
    if (source.type === 'youtube') {
      src = `https://www.youtube.com/embed/${encodeURIComponent(source.id)}?autoplay=1&playsinline=1&rel=0`;
    } else {
      const parent = location.hostname || 'localhost';
      src = `https://player.twitch.tv/?channel=${encodeURIComponent(source.id)}&parent=${encodeURIComponent(parent)}&muted=false`;
    }

    titleLabel.textContent = `Эфир · ${source.label}`;
    frameBox.innerHTML = `<iframe src="${src}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
  }

  function unmountIframe() {
    activeSourceKey = '';
    frameBox.innerHTML = '';
  }

  function setMinimized(min) {
    isMinimized = min;
    dock.classList.toggle('is-minimized', min);
    minBtn.textContent = min ? '▢' : '—';
    minBtn.title = min ? 'Увеличить окно' : 'Уменьшить окно';
    requestAnimationFrame(clampCurrentPosition);
  }

  function openPlayer() {
    if (!isStreamLive(liveConfig)) return;
    isOpen = true;
    setMinimized(false);
    mountIframe(pickActiveSource(liveConfig));
    dock.hidden = false;
    restoreSavedPosition();
  }

  function closePlayer() {
    isOpen = false;
    dock.hidden = true;
    unmountIframe();
  }

  function syncUI() {
    const live = isStreamLive(liveConfig);
    const wasHidden = headerBtn.hidden;
    headerBtn.hidden = !live;
    if (wasHidden !== headerBtn.hidden) {
      window.dispatchEvent(new Event('resize'));
    }

    if (!live) {
      if (isOpen) closePlayer();
      return;
    }

    const sources = resolveSources(liveConfig);
    const active = pickActiveSource(liveConfig);
    const canSwitch = Boolean(sources.twitch && sources.youtube);
    switchBtn.hidden = !canSwitch;
    if (canSwitch && active) {
      const nextLabel = active.type === 'twitch' ? 'YT' : 'Twitch';
      switchBtn.textContent = nextLabel;
      switchBtn.title = `Переключить на ${nextLabel}`;
    }

    if (isOpen && active) {
      mountIframe(active);
    }
  }

  headerBtn.addEventListener('click', () => {
    isOpen ? closePlayer() : openPlayer();
  });

  switchBtn.addEventListener('click', () => {
    const current = pickActiveSource(liveConfig);
    preferredPlatform = current?.type === 'twitch' ? 'youtube' : 'twitch';
    try {
      sessionStorage.setItem(PLATFORM_KEY, preferredPlatform);
    } catch {}
    syncUI();
  });

  minBtn.addEventListener('click', () => setMinimized(!isMinimized));
  dock.querySelector('[data-action="close"]').addEventListener('click', closePlayer);

  window.addEventListener('nika:live-state', (e) => {
    liveConfig = e.detail;
    syncUI();
  });

  async function fetchLiveJson() {
    if (window.__nikaLiveConfig || sseConnected) return;
    try {
      const res = await fetch(LIVE_JSON_URL, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && typeof data === 'object') {
        liveConfig = data;
        syncUI();
      }
    } catch {}
  }

  function initFallbackSync() {
    if (document.getElementById('live-panel')) return;
    const sseUrl = getFirebaseUrl();
    if (window.EventSource && sseUrl) {
      try {
        const es = new EventSource(sseUrl);
        es.onopen = () => { sseConnected = true; };
        const onMsg = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            if (msg?.path === '/' && msg.data?.live) {
              liveConfig = msg.data.live;
              syncUI();
            } else if (msg?.path === '/live' && msg.data) {
              liveConfig = msg.data;
              syncUI();
            }
          } catch {}
        };
        es.addEventListener('put', onMsg);
        es.addEventListener('patch', onMsg);
        es.onerror = () => {
          sseConnected = false;
          fetchLiveJson();
        };
      } catch {
        fetchLiveJson();
      }
    }
    setTimeout(fetchLiveJson, 2500);
    setInterval(fetchLiveJson, 60000);
  }

  initFallbackSync();
  setInterval(syncUI, 1000);
  syncUI();
})();
