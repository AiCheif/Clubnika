/* Shared, non-blocking PWA installation invitation. */
(() => {
  const key = 'clubnika-install-';
  const month = 30 * 24 * 60 * 60 * 1000;
  const demo = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && new URLSearchParams(location.search).get('installDemo') === '1';
  const read = name => { try { return localStorage.getItem(key + name); } catch { return null; } };
  const write = (name, value) => { if (!demo) try { localStorage.setItem(key + name, String(value)); } catch {} };
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let promptEvent = window.ClubnikaInstallPrompt || null;
  let installed = standalone() || Date.now() - Number(read('installed') || 0) < month;
  let visits = Number(read('visits') || 0);
  try {
    if (!demo && !sessionStorage.getItem(key + 'visit')) {
      sessionStorage.setItem(key + 'visit', '1');
      visits++;
      write('visits', visits);
    }
  } catch {}
  let banner, action, message, manual = false, autoShown = false, live = true, ready = false, instructions = false;
  const links = [];

  function hide() { if (banner) banner.hidden = true; }
  function markInstalled() {
    installed = true; promptEvent = null; window.ClubnikaInstallPrompt = null;
    write('installed', Date.now()); hide();
    for (const link of links) link.hidden = true;
    window.dispatchEvent(new Event('clubnika:install-link-change'));
  }
  function show(explicit = false) {
    if (!banner || installed || standalone()) return;
    manual = explicit;
    instructions = false;
    message.textContent = 'Любимые песни и расписание эфиров всегда под рукой.';
    action.textContent = 'Установить';
    banner.hidden = false;
  }
  function maybeOffer() {
    if (!ready || !banner || !banner.hidden || autoShown || installed || standalone() || document.hidden || live) return;
    if (!demo && (visits < 2 || Date.now() - Number(read('dismissed') || 0) < month || (!promptEvent && !apple))) return;
    autoShown = true;
    show();
  }
  function refreshLive(data) {
    live = data?.status === 'live' && (!Number.isFinite(Date.parse(data.liveUntil)) || Date.parse(data.liveUntil) > Date.now());
    if (live && !manual) hide();
    else maybeOffer();
  }
  window.addEventListener('nika:live-state', event => refreshLive(event.detail));
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); promptEvent = event; maybeOffer(); });
  window.addEventListener('appinstalled', markInstalled);
  matchMedia('(display-mode: standalone)').addEventListener?.('change', event => { if (event.matches) markInstalled(); });

  function init() {
    if (document.getElementById('site-install-banner') || installed) return;
    const style = document.createElement('link');
    style.rel = 'stylesheet'; style.href = './css/site-install.css?v=1'; document.head.append(style);
    const icon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="3"/><path d="M12 7v7m-3-3 3 3 3-3M11 18h2"/></svg>';
    const settings = document.querySelector('.site-settings-controls');
    const footer = document.querySelector('.footer-actions');
    for (const [parent, className] of [[settings, 'site-settings-install site-install-link'], [footer, 'footer-share-btn site-install-link']]) {
      if (!parent) continue;
      const button = document.createElement('button'); button.type = 'button'; button.className = className;
      button.innerHTML = `${icon}<span>Установить приложение</span>`;
      button.addEventListener('click', () => { if (settings?.contains(button)) settings.closest('.site-settings-panel').querySelector('.site-settings-close').click(); show(true); });
      parent.append(button); links.push(button);
    }
    window.dispatchEvent(new Event('clubnika:install-link-change'));
    document.body.insertAdjacentHTML('beforeend', `<aside id="site-install-banner" class="site-install-banner" aria-label="Установка приложения" hidden><img src="img/icons/icon-192.png" width="44" height="44" alt=""><div class="site-install-copy"><strong>Клубничка всегда рядом!</strong><p id="site-install-message" aria-live="polite"></p></div><div class="site-install-actions"><button type="button" class="site-install-action">Установить</button><button type="button" class="site-install-close" aria-label="Закрыть подсказку">×</button></div></aside>`);
    banner = document.getElementById('site-install-banner'); action = banner.querySelector('.site-install-action'); message = banner.querySelector('#site-install-message');
    banner.querySelector('.site-install-close').addEventListener('click', () => { write('dismissed', Date.now()); hide(); });
    action.addEventListener('click', async () => {
      if (instructions) { write('dismissed', Date.now()); hide(); return; }
      const event = promptEvent || window.ClubnikaInstallPrompt;
      if (event) {
        promptEvent = null; window.ClubnikaInstallPrompt = null;
        try { const result = await event.prompt() || await event.userChoice; if (result?.outcome === 'accepted') { markInstalled(); return; } } catch {}
        write('dismissed', Date.now()); hide(); return;
      }
      message.textContent = apple ? 'Откройте меню «Поделиться», затем выберите «На экран Домой» и нажмите «Добавить».' : 'Откройте меню браузера и выберите «Установить приложение» или «Добавить на главный экран», если этот пункт доступен.';
      action.textContent = 'Понятно';
      instructions = true;
    });
    const checkLive = () => fetch('./data/live.json', { cache: 'no-store' }).then(response => { if (!response.ok) throw Error(); return response.json(); }).then(refreshLive).catch(() => {});
    checkLive();
    setInterval(checkLive, 60000);
    setTimeout(() => { ready = true; if (demo) live = false; maybeOffer(); }, demo ? 300 : 8000);
    document.addEventListener('visibilitychange', maybeOffer);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
