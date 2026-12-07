/* One release clock and state controller for the premiere page. */
(() => {
  'use strict';
  const release = window.NikaSiteConfig?.release;
  const $ = id => document.getElementById(id);
  const hero = document.querySelector('.release-page .release');
  if (!release || !hero) return;
  const page = hero.closest('.release-page');

  const actualTarget = Date.parse(release.date);
  const demoMode = new URLSearchParams(location.search).get('releaseDemo');
  const demo = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) &&
    ['1', 'out'].includes(demoMode);
  const target = demo ? Date.now() + (demoMode === 'out' ? -1000 : 10000) : actualTarget;
  const originalTitle = document.title;
  const originalDescription = release.description || $('release-description').textContent;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const setText = (el, value) => { if (el.textContent !== String(value)) el.textContent = value; };

  const shareButton = $('release-share');
  if (shareButton) {
    const label = shareButton.querySelector('span');
    let resetShareLabel;
    shareButton.addEventListener('click', async () => {
      const url = document.querySelector('link[rel="canonical"]')?.href || location.href;
      const released = Number.isFinite(actualTarget) && Date.now() >= actualTarget;
      const date = Number.isFinite(actualTarget) ? new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'long' }).format(actualTarget) : '';
      const data = { title: `Ника Моисеева — ${release.title}`, text: released ? `Новая песня Ники Моисеевой «${release.title}» уже вышла! 🍓` : `${date ? `${date} — премьера` : 'Скоро премьера'} новой песни Ники Моисеевой «${release.title}»! 🍓`, url };
      window.NikaAnalytics?.track('release_share', { song_title: release.title, placement: 'hero' });
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        try { await navigator.share(data); return; } catch (e) { if (e.name === 'AbortError') return; }
      }
      try {
        await navigator.clipboard.writeText(url);
        setText(label, 'Ссылка скопирована ✓');
        clearTimeout(resetShareLabel);
        resetShareLabel = setTimeout(() => setText(label, 'Поделиться'), 2200);
      } catch { window.prompt('Скопируйте ссылку на премьеру:', url); }
    });
  }

  const copyHashtag = $('copy-hashtag');
  if (copyHashtag) {
    let resetHashtag;
    copyHashtag.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText('#ПоёмСНикой');
        const status = $('hashtag-status');
        status.hidden = false;
        setText(status, 'Скопировано!');
        clearTimeout(resetHashtag);
        resetHashtag = setTimeout(() => { status.hidden = true; }, 2200);
      } catch { window.prompt('Скопируйте хештег:', '#ПоёмСНикой'); }
    });
  }
  for (const details of document.querySelectorAll('[data-challenge-platform]')) {
    details.addEventListener('toggle', () => {
      if (details.open) window.NikaAnalytics?.track('challenge_step_view', { platform: details.dataset.challengePlatform, song_title: release.title, placement: 'fan_clips' });
    });
  }

  function httpsUrl(value) {
    if (!value) return null;
    try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; }
    catch { return null; }
  }

  function enableLink(id, note, value, label, message) {
    const url = httpsUrl(value);
    if (!url) return false;
    const a = $(id);
    a.href = url;
    (a.querySelector('[data-link-label]') || a).textContent = label;
    a.classList.add('gold');
    a.dataset.analyticsReady = 'true';
    $(note).textContent = message;
    return true;
  }

  if (release.title) $('release-title').textContent = release.title;
  $('release-description').textContent = originalDescription;
  if (release.cover) {
    const cover = $('cover');
    cover.onload = () => { cover.hidden = false; $('cover-placeholder').hidden = true; };
    cover.onerror = () => { cover.hidden = true; $('cover-placeholder').hidden = false; };
    cover.src = release.cover;
    $('presave-reminder-cover').src = release.cover;
    hero.style.setProperty('--release-cover', `url(${JSON.stringify(new URL(release.cover, location.href).href)})`);
  }
  if (release.story) { $('story').textContent = release.story; $('story-section').hidden = false; }
  if (release.teaser) { $('teaser').src = release.teaser; $('teaser-section').hidden = false; }

  const platforms = [];
  const platformNames = new Set();
  const templates = [...$('presave-platforms').querySelectorAll('a')];
  const nameKey = name => name.trim().toLowerCase();
  for (const p of release.platforms || []) {
    const url = httpsUrl(p?.url);
    if (!url || !p.name) continue;
    const a = document.createElement('a');
    a.className = 'snippet-link';
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const icon = templates.find(item => nameKey(item.textContent) === nameKey(p.name))?.querySelector('img, svg');
    if (icon) a.append(icon.cloneNode(true));
    a.append(p.name);
    $('platform-links').append(a);
    platforms.push(url);
    platformNames.add(nameKey(p.name));
  }
  if (demo) for (const template of templates) {
    if (platformNames.has(nameKey(template.textContent))) continue;
    const preview = document.createElement('span');
    preview.className = 'snippet-link';
    preview.setAttribute('aria-disabled', 'true');
    preview.title = 'Пример кнопки: ссылка появится после релиза';
    for (const child of template.childNodes) preview.append(child.cloneNode(true));
    $('platform-links').append(preview);
  }
  const hasPlatformButtons = $('platform-links').children.length > 0;

  const presave = httpsUrl(release.presave);
  const snippetButton = $('release-listen-snippet');
  const snippetUrl = httpsUrl(release.snippets?.youtubeNew);
  if (snippetButton) {
    let snippetId = '';
    if (snippetUrl) {
      const url = new URL(snippetUrl);
      if (['www.youtube.com', 'youtube.com', 'm.youtube.com'].includes(url.hostname)) snippetId = url.pathname.match(/^\/shorts\/([\w-]{11})\/?$/)?.[1] || '';
    }
    snippetButton.hidden = !snippetId;
    if (snippetId) {
      snippetButton.href = snippetUrl;
      snippetButton.dataset.videoId = snippetId;
      snippetButton.dataset.videoTitle = `${release.title} — новый сниппет`;
    }
  }
  const boostyPrerelease = httpsUrl(release.boostyPrerelease);
  if (boostyPrerelease) $('boosty-prerelease-link').href = boostyPrerelease;
  const listen = httpsUrl(release.listenUrl) || platforms[0] || null;
  const presaveHero = $('presave-hero');
  for (const id of ['presave-hero', 'presave-section', 'presave-hero-note', 'presave-platforms', 'presave-thanks']) $(id).hidden = !presave;
  $('boosty-prerelease').hidden = !boostyPrerelease;
  $('platform-section').hidden = !hasPlatformButtons;
  if (presave) {
    presaveHero.href = presave;
    $('presave-inline-link').href = presave;
    enableLink('presave-link', 'presave-note', presave, 'Сделать пресейв ↗', 'Выберите любимую музыкальную площадку.');
  } else {
    presaveHero.removeAttribute('href');
    $('presave-inline-link').removeAttribute('href');
    $('presave-link').removeAttribute('href');
  }
  if (!enableLink('tiktok-sound', 'tiktok-note', release.tiktokSound, 'Создать клип в TikTok', 'Откройте официальный звук и выберите создание видео.')) {
    $('tiktok-sound').href = httpsUrl(release.snippets?.tiktokNew) || $('tiktok-sound').href;
  }
  if (!enableLink('youtube-sound', 'youtube-note', release.youtubeSound, 'Создать YouTube Shorts', 'Откройте официальный звук и выберите создание Shorts.')) {
    $('youtube-sound').href = httpsUrl(release.snippets?.youtubeNew) || $('youtube-sound').href;
  }
  if (!enableLink('vk-sound', 'vk-note', release.vkSound, 'Создать VK Клип', 'Откройте официальный звук и выберите создание клипа.')) {
    $('vk-sound').href = httpsUrl(release.snippets?.vkNew) || $('vk-sound').href;
  }

  for (const a of document.querySelectorAll('[data-snippet]')) {
    const url = httpsUrl(release.snippets?.[a.dataset.snippet]);
    a.hidden = !url;
    if (url) a.href = url;
  }
  for (const card of document.querySelectorAll('.snippet-card')) card.hidden = !card.querySelector('.snippet-link:not([hidden])');
  function syncSnippetPlatform(){
    const vk=window.NikaVideoPreference?.get()==='vk';
    for(const card of document.querySelectorAll('.snippet-card')){
      const preview=card.querySelector('.snippet-preview');
      const links=card.querySelector('.snippet-platforms');
      const preferred=links?.querySelector(`.snippet-link[data-snippet^="${vk?'vk':'youtube'}"]:not([hidden])`);
      if(preview&&preferred){preview.href=preferred.href;preview.setAttribute('aria-label',`Смотреть ${card.querySelector('h3')?.textContent||'сниппет'} на ${vk?'VK Видео':'YouTube'}`);links.prepend(preferred);}
    }
    if(snippetButton&&!snippetButton.hidden){
      const vkLink=httpsUrl(release.snippets?.vkNew);
      const match=vkLink&&new URL(vkLink).pathname.match(/^\/clip(-\d+)_(\d+)\/?$/);
      const vkEmbed=match?`https://vkvideo.ru/video_ext.php?${new URLSearchParams({oid:match[1],id:match[2],autoplay:'1'})}`:null;
      if(vkEmbed)snippetButton.dataset.vkUrl=vkEmbed;
      const useVk=vk&&Boolean(vkEmbed);
      snippetButton.href=useVk?vkEmbed:snippetUrl;
      snippetButton.dataset.videoPlatform=useVk?'vk':'youtube';
      snippetButton.setAttribute('aria-label',`Смотреть новый сниппет на ${useVk?'VK Видео':'YouTube'}`);
      const icon=snippetButton.querySelector('svg rect');if(icon)icon.setAttribute('fill',useVk?'#0077ff':'#ff0033');
      const label=snippetButton.querySelector('span');if(label)label.textContent=useVk?'Отрывок · VK':'Отрывок';
    }
  }
  syncSnippetPlatform();
  document.addEventListener('clubnika:video-platform-change',syncSnippetPlatform);
  const snippetSection = document.querySelector('.release-snippet');
  snippetSection.hidden = !snippetSection.querySelector('.snippet-card:not([hidden])');
  for (const img of document.querySelectorAll('.snippet-preview img')) {
    img.addEventListener('error', () => { img.src = img.src.replace('/oardefault.jpg', '/hqdefault.jpg'); }, { once: true });
  }

  function formatDate(ts) {
    if (!Number.isFinite(ts)) return 'Дата выхода уточняется';
    const fmt = opts => new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', ...opts });
    const time = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(ts);
    if (time === '00:00') return `${fmt({ day: 'numeric', month: 'long' }).format(ts)} · 00:00 МСК`;
    return `${fmt({ dateStyle: 'long' }).format(ts)} · ${time} МСК`;
  }
  $('release-date').textContent = formatDate(actualTarget);
  $('release-demo-note').hidden = !demo;

  let confetti = null;
  function stopBurst() { confetti?.remove(); confetti = null; }
  function canAnimate() { return root.classList.contains('anim-ready') && root.dataset.anim !== 'off' && !document.hidden && !reduced.matches; }
  function burst() {
    if (!canAnimate()) return;
    stopBurst();
    const box = document.createElement('div');
    box.className = 'release-confetti';
    box.setAttribute('aria-hidden', 'true');
    const count = root.dataset.anim === 'full' ? 18 : 12;
    for (let i = 0; i < count; i++) {
      const berry = document.createElement('span');
      berry.textContent = '🍓';
      berry.style.cssText = `--x:${(Math.random()*92+4).toFixed(1)}%;--s:${Math.round(18+Math.random()*16)}px;--d:${(2.6+Math.random()*1.6).toFixed(2)}s;--delay:${(Math.random()*1.2).toFixed(2)}s;--drift:${Math.round(Math.random()*160-80)}px;--spin:${Math.round(Math.random()*360-180)}deg`;
      box.append(berry);
    }
    document.body.append(box);
    confetti = box;
    setTimeout(() => { box.remove(); if (confetti === box) confetti = null; }, 6000);
  }
  document.addEventListener('clubnika:animchange', () => { if (!canAnimate()) stopBurst(); });
  reduced.addEventListener?.('change', () => { if (!canAnimate()) stopBurst(); });

  let state = null;
  let wasVisible = !document.hidden;
  function apply(out) {
    page.dataset.state = out ? 'out' : 'upcoming';
    setText($('countdown-label'), out ? 'С момента премьеры прошло' : 'До выхода');
    hero.classList.toggle('is-out', out);
    setText($('release-hero-status'), out ? 'ПЕСНЯ ВЫШЛА!' : 'СКОРО ПРЕМЬЕРА ПЕСНИ');
    setText($('release-status'), out ? 'СЛУШАЙТЕ НА ПЛОЩАДКАХ' : 'ПРЕСЕЙВЫ');
    setText($('fan-clips').querySelector('h2'), out ? 'Снимайте ролики под «Окаянную»!' : 'Станьте частью премьеры!');
    setText($('release-date'), out && Number.isFinite(actualTarget) ? `Дата релиза: ${new Intl.DateTimeFormat('ru-RU', { timeZone: 'Europe/Moscow', day: 'numeric', month: 'long', year: 'numeric' }).format(actualTarget)}` : formatDate(actualTarget));
    const listenHero = $('listen-hero');
    const note = $('release-listen-note');
    if (out) {
      $('release-description').textContent = release.releasedDescription || (listen
        ? 'Песня уже на площадках — слушайте, сохраняйте и делитесь с друзьями! Спасибо, что вы рядом! 🍓'
        : 'Премьера состоялась! Спасибо, что вы рядом и разделяете этот момент со мной. 🍓');
      document.title = `${release.title || 'Окаянная'} — Ника Моисеева | Песня вышла`;
      const url = (hasPlatformButtons && presave) || listen || presave;
      listenHero.hidden = !url;
      if (url) listenHero.href = url;
      else listenHero.removeAttribute('href');
      listenHero.textContent = hasPlatformButtons && presave ? 'BandLink ↗' : listen ? 'Слушать песню ↗' : 'Слушать на BandLink ↗';
      note.hidden = hasPlatformButtons || !!listen || !presave;
      note.textContent = note.hidden ? '' : 'Выберите любимую музыкальную площадку на BandLink.';
    } else {
      $('release-description').textContent = originalDescription;
      document.title = originalTitle;
      listenHero.hidden = true;
      listenHero.removeAttribute('href');
      note.hidden = true;
    }
  }

  function sync() {
    const now = Date.now();
    const dated = Number.isFinite(target);
    const out = dated && now >= target;
    const seconds = !dated ? 0 : out ? Math.floor((now - target) / 1000) : Math.ceil((target - now) / 1000);
    $('countdown').hidden = !dated;
    $('countdown-label').hidden = !dated;
    if (dated) {
      setText($('days'), Math.floor(seconds / 86400));
      setText($('hours'), Math.floor(seconds / 3600) % 24);
      setText($('minutes'), Math.floor(seconds / 60) % 60);
      setText($('seconds'), seconds % 60);
    }
    if (out !== state) {
      const justReleased = state === false && out && now - target < 5000 && wasVisible;
      apply(out);
      state = out;
      if (justReleased) burst();
    }
    wasVisible = !document.hidden;
  }
  sync();
  if (Number.isFinite(target)) setInterval(sync, 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopBurst();
    sync();
  });
})();
