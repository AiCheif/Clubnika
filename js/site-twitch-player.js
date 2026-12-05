/* Floating Twitch player visible only during active live stream. */
(() => {
  const script = document.currentScript;
  const rootUrl = script?.src ? new URL('../', script.src) : new URL('./', location.href);
  const site = window.NikaSiteConfig || {};
  const LIVE_JSON_URL = new URL('data/live.json', rootUrl).href;
  const FIREBASE_SSE_URL = (typeof site.firebaseLiveUrl === 'string' && site.firebaseLiveUrl.trim())
    ? site.firebaseLiveUrl.trim()
    : 'https://clubnika-2ceb2-default-rtdb.europe-west1.firebasedatabase.app/siteState.json';
  const POS_KEY = 'clubnika_twitch_dock_pos';

  let liveConfig = window.__nikaLiveConfig || null;
  let isOpen = false;
  let isMinimized = false;
  let activeChannel = '';
  let sseConnected = false;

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
      return slug && /^[a-zA-Z0-9_]{3,25}$/.test(slug) ? slug : null;
    } catch {
      return null;
    }
  }

  function resolveChannel(cfg) {
    return (
      extractTwitchChannel(cfg?.links?.twitch) ||
      extractTwitchChannel(site.liveDefaults?.twitch) ||
      'nikaclub'
    );
  }

  if (!document.getElementById('site-twitch-player-style')) {
    const style = document.createElement('style');
    style.id = 'site-twitch-player-style';
    style.textContent = `
      .twitch-header-btn{
        display:inline-flex;align-items:center;gap:6px;
        padding:6px 11px;border-radius:999px;border:1px solid rgba(255,95,126,.45);
        background:rgba(255,56,96,.16);color:inherit;font:600 13px/1.2 inherit;
        cursor:pointer;white-space:nowrap;transition:background .2s,transform .15s;
      }
      .twitch-header-btn[hidden]{display:none}
      .twitch-header-btn:hover{background:rgba(255,56,96,.28)}
      .twitch-header-dot{
        width:7px;height:7px;border-radius:50%;background:#ff3b5c;
        box-shadow:0 0 8px #ff3b5c;flex:none;
      }
      .twitch-float-dock{
        position:fixed;right:14px;bottom:14px;z-index:950;
        width:min(360px,calc(100vw - 28px));
        border-radius:14px;overflow:hidden;
        background:#141218;color:#fff;
        border:1px solid rgba(255,255,255,.16);
        box-shadow:0 14px 36px rgba(0,0,0,.45);
      }
      .twitch-float-dock[hidden]{display:none}
      .twitch-float-bar{
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding:7px 10px;background:rgba(255,255,255,.06);font-size:12.5px;font-weight:600;
        cursor:grab;user-select:none;touch-action:none;
      }
      .twitch-float-dock.is-dragging .twitch-float-bar{cursor:grabbing}
      .twitch-float-dock.is-dragging iframe{pointer-events:none}
      .twitch-float-title{display:flex;align-items:center;gap:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .twitch-float-actions{display:flex;align-items:center;gap:4px;flex:none}
      .twitch-float-actions button{
        width:26px;height:26px;border:0;border-radius:7px;
        background:rgba(255,255,255,.1);color:#fff;cursor:pointer;font-size:14px;line-height:1;
      }
      .twitch-float-actions button:hover{background:rgba(255,255,255,.2)}
      .twitch-float-frame{position:relative;aspect-ratio:16/9;background:#000}
      .twitch-float-frame iframe{position:absolute;inset:0;width:100%;height:100%;border:0}
      .twitch-float-dock.is-minimized .twitch-float-frame{display:none}
      @media (max-width:600px){
        .twitch-float-dock{right:10px;bottom:10px;width:min(310px,calc(100vw - 20px))}
      }
    `;
    document.head.appendChild(style);
  }

  const actions = document.querySelector('.site-nav-actions');
  const headerBtn = document.createElement('button');
  headerBtn.type = 'button';
  headerBtn.className = 'twitch-header-btn';
  headerBtn.hidden = true;
  headerBtn.innerHTML = '<span class="twitch-header-dot" aria-hidden="true"></span><span>Эфир</span>';
  if (actions) actions.prepend(headerBtn);

  const dock = document.createElement('aside');
  dock.className = 'twitch-float-dock';
  dock.hidden = true;
  dock.setAttribute('aria-label', 'Плеер прямого эфира Twitch');
  dock.innerHTML = `
    <div class="twitch-float-bar" id="twitch-float-bar">
      <span class="twitch-float-title"><span class="twitch-header-dot" aria-hidden="true"></span><span>Прямой эфир · Twitch</span></span>
      <div class="twitch-float-actions">
        <button type="button" data-action="min" title="Свернуть окно" aria-label="Свернуть окно">—</button>
        <button type="button" data-action="close" title="Закрыть плеер" aria-label="Закрыть плеер">×</button>
      </div>
    </div>
    <div class="twitch-float-frame" id="twitch-float-frame"></div>
  `;
  document.body.appendChild(dock);

  const dragBar = dock.querySelector('#twitch-float-bar');
  const frameBox = dock.querySelector('#twitch-float-frame');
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

  // Перетаскивание окна за шапку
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

  function mountIframe(channel) {
    if (activeChannel === channel && frameBox.firstElementChild) return;
    activeChannel = channel;
    const parent = location.hostname || 'localhost';
    const src = `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}&parent=${encodeURIComponent(parent)}&muted=false`;
    frameBox.innerHTML = `<iframe src="${src}" allow="autoplay; fullscreen" allowfullscreen></iframe>`;
  }

  function unmountIframe() {
    activeChannel = '';
    frameBox.innerHTML = '';
  }

  function setMinimized(min) {
    isMinimized = min;
    dock.classList.toggle('is-minimized', min);
    minBtn.textContent = min ? '▢' : '—';
    minBtn.title = min ? 'Развернуть окно' : 'Свернуть окно';
    clampCurrentPosition();
  }

  function openPlayer() {
    if (!isStreamLive(liveConfig)) return;
    isOpen = true;
    setMinimized(false);
    mountIframe(resolveChannel(liveConfig));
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
    headerBtn.hidden = !live;
    if (!live) {
      if (isOpen) closePlayer();
      return;
    }
    if (isOpen) {
      mountIframe(resolveChannel(liveConfig));
    }
  }

  headerBtn.addEventListener('click', () => {
    isOpen ? closePlayer() : openPlayer();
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
    if (window.EventSource && FIREBASE_SSE_URL) {
      try {
        const es = new EventSource(FIREBASE_SSE_URL);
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