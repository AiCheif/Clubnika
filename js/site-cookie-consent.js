/* Optional analytics is loaded only after an affirmative choice. */
(() => {
  const key = 'clubnika-cookie-consent-v1';
  const supported = false; // Analytics is disabled pending migration.
  let choice = null, loaded = false;
  try { choice = localStorage.getItem(key); } catch {}
  window.NikaCookieConsent = { allowsAnalytics: () => supported && choice === 'yes' };

  function startAnalytics() {
    if (!supported || loaded || choice !== 'yes') return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    window.gtag('js', new Date());
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-W4J8VCL9';
    document.head.append(script);
  }

  function clearAnalyticsCookies() {
    const paths = new Set(['/', new URL('./', location.href).pathname]);
    for (const name of document.cookie.split(';').map(value => value.trim().split('=')[0])) {
      if (!/^(_ga(?:_.*)?|_gid|_gat(?:_.*)?)$/.test(name)) continue;
      for (const path of paths) {
        document.cookie = `${name}=; Max-Age=0; path=${path}`;
        document.cookie = `${name}=; Max-Age=0; path=${path}; domain=${location.hostname}`;
      }
    }
  }

  if (choice === 'yes') startAnalytics();
  else clearAnalyticsCookies();

  const panel = document.createElement('section');
  panel.className = 'cookie-consent';
  panel.setAttribute('aria-label', 'Настройки файлов cookie');
  panel.innerHTML = `<div class="cookie-consent-copy"><strong>🍓 Файлы cookie</strong><p>Мы используем cookie и локальное хранилище для сохранения настроек сайта. Встроенные видео могут использовать данные сторонних сервисов при воспроизведении.</p></div><div class="cookie-consent-actions"><button type="button" data-choice="no">Только необходимые</button><button type="button" data-choice="yes">Принять</button></div>`;
  panel.hidden = choice === 'yes' || choice === 'no';
  document.body.append(panel);

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.className = 'cookie-consent-settings';
  settings.textContent = 'Настройки cookie';
  (document.querySelector('.footer-actions') || document.querySelector('footer') || document.body).append(settings);
  settings.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) panel.querySelector('button').focus();
  });

  function apply(value) {
    choice = value;
    panel.hidden = value === 'yes' || value === 'no';
    if (choice === 'yes') startAnalytics();
    else {
      if (loaded) window.gtag('consent', 'update', { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
      clearAnalyticsCookies();
      if (loaded) location.reload();
    }
  }
  panel.addEventListener('click', event => {
    const value = event.target.closest('button[data-choice]')?.dataset.choice;
    if (!value) return;
    try { localStorage.setItem(key, value); } catch {}
    apply(value);
    settings.focus({ preventScroll: true });
  });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) apply(event.key === key ? event.newValue : null);
  });
})();
