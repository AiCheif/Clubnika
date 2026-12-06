/* Загрузка и рендеринг записей YouTube (ВКонтакте временно отключён) из data/news-posts.json */
(() => {
  'use strict';

  const DATA_URL = './data/news-posts.json';
  const STATISTICS_URL = './data/daily-news.json';
  const PAGE_SIZE = 6;
  const ENABLE_VK = false; // Временно отключить ВК

  const grid = document.getElementById('news-grid');
  const statusEl = document.getElementById('news-status');
  const moreWrap = document.getElementById('news-more-wrap');
  const moreBtn = document.getElementById('news-more-btn');

  if (!grid || !statusEl) return;

  let allPosts = [];
  let renderedCount = 0;
  let vkApiPromise = null;

  const esc = v =>
    String(v ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[c]));

  function parseTimestamp(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return 0;
    const raw = dateStr.trim();
    const isoDate = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const normalized = isoDate ? `${isoDate[1]}-${isoDate[2].padStart(2, '0')}-${isoDate[3].padStart(2, '0')}` : raw;
    const parsed = Date.parse(normalized.includes('T') ? normalized : `${normalized}T00:00:00Z`);
    if (Number.isFinite(parsed)) return parsed;

    // Поддержка формата ДД.ММ.ГГГГ на случай ручного ввода
    const ruMatch = raw.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
    if (ruMatch) {
      return Date.UTC(Number(ruMatch[3]), Number(ruMatch[2]) - 1, Number(ruMatch[1]));
    }
    return 0;
  }

  function safeUrl(raw) {
    if (typeof raw !== 'string') return '';
    const val = raw.trim();
    if (!val || /^(javascript|data|vbscript):/i.test(val)) return '';
    return val;
  }

  function normalizePost(raw, idx) {
    if (!raw || typeof raw !== 'object') return null;

    const kind = String(raw.type || '').toLowerCase();
    const url = safeUrl(raw.url);
    const timestamp = parseTimestamp(raw.date);

    if (kind === 'statistics') {
      const title = String(raw.title || '').trim();
      if (!title || !timestamp) return null;
      return {
        type: 'statistics', key: String(raw.id || `stats_${idx}`), order: idx,
        timestamp, title, paragraphs: Array.isArray(raw.paragraphs) ? raw.paragraphs.filter(p => typeof p === 'string') : [],
        url: /^https:\/\//i.test(url) ? url : raw.category === 'release' ? './release.html' : ''
      };
    }

    // 1. Запись сообщества YouTube
    if (kind === 'youtube' || (!raw.ownerId && !raw.owner_id && !raw.embed && /youtube\.com|youtu\.be/i.test(url))) {
      const image = safeUrl(raw.image || raw.photo || raw.thumb);
      const postUrl = url || 'https://www.youtube.com/@nikamoiseeva/posts';
      if (!image) return null;

      return {
        type: 'youtube',
        key: `yt_${idx}`,
        order: idx,
        timestamp,
        image,
        url: postUrl
      };
    }

    // 2. Виджет поста ВКонтакте (временно отключён)
    if (kind === 'vk' && /^https:\/\/(?:www\.)?vk\.(?:com|ru)\/wall-?\d+_\d+$/i.test(url) && /^img\/news\/[\w./-]+$/u.test(raw.image || '') && !raw.image.split('/').includes('..')) {
      return { type: 'vk-image', key: `vk_image_${idx}`, order: idx, timestamp, image: raw.image, url };
    }
    if (!ENABLE_VK) return null;

    let ownerId = Number(raw.ownerId ?? raw.owner_id);
    let postId = Number(raw.postId ?? raw.post_id);
    let hash = typeof raw.hash === 'string' ? raw.hash.trim() : '';

    if ((!Number.isFinite(ownerId) || !Number.isFinite(postId) || !hash) && typeof raw.embed === 'string') {
      const m = raw.embed.match(/VK\.Widgets\.Post\(\s*['"][^'"]+['"]\s*,\s*(-?\d+)\s*,\s*(\d+)\s*,\s*['"]([^'"]+)['"]/);
      if (m) {
        ownerId = Number(m[1]);
        postId = Number(m[2]);
        hash = m[3].trim();
      }
    }

    if (!Number.isFinite(ownerId) || !Number.isFinite(postId) || !hash || hash.includes('ВСТАВЬТЕ_ХЭШ')) {
      return null;
    }

    return {
      type: 'vk',
      key: `${ownerId}_${postId}_${idx}`,
      order: idx,
      timestamp,
      ownerId,
      postId,
      hash,
      title: typeof raw.title === 'string' ? raw.title.trim() : '',
      url: `https://vk.com/wall${ownerId}_${postId}`
    };
  }

  function loadVkOpenApi() {
    if (window.VK?.Widgets?.Post) return Promise.resolve(window.VK);
    if (vkApiPromise) return vkApiPromise;

    vkApiPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://vk.com/js/api/openapi.js?169';
      script.async = true;
      script.onload = () => {
        if (window.VK?.Widgets?.Post) resolve(window.VK);
        else reject(new Error('VK OpenAPI unavailable'));
      };
      script.onerror = () => reject(new Error('Failed to load VK OpenAPI'));
      document.head.append(script);
    });

    return vkApiPromise;
  }

  function mountWidget(post, containerId, frameEl) {
    if (frameEl.dataset.vkMounted === '1') return;
    frameEl.dataset.vkMounted = '1';

    loadVkOpenApi()
      .then(VK => {
        frameEl.innerHTML = `<div id="${esc(containerId)}"></div>`;
        VK.Widgets.Post(containerId, post.ownerId, post.postId, post.hash, {
          width: Math.max(260, Math.floor(frameEl.clientWidth || 480))
        });
      })
      .catch(() => {
        frameEl.innerHTML = `
          <div class="news-widget-placeholder">
            <span>Не удалось загрузить виджет ВКонтакте.</span>
            <a href="${esc(post.url)}" target="_blank" rel="noopener noreferrer" style="color:#0077ff;font-weight:600;text-decoration:underline;">
              Открыть запись во ВКонтакте ↗
            </a>
          </div>
        `;
      });
  }

  const lazyObserver = ENABLE_VK && 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const frame = entry.target;
          const post = frame._vkPost;
          if (post) mountWidget(post, frame.dataset.widgetId, frame);
          lazyObserver.unobserve(frame);
        }
      }, { rootMargin: '250px 0px' })
    : null;

  function renderYoutubeCard(post) {
    const article = document.createElement('article');
    article.className = 'news-card news-card--youtube';
    const altText = 'Запись в сообществе YouTube';

    article.innerHTML = `
      <header class="news-card-head">
        <span class="news-card-source">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="5" fill="#ff0033"/><path d="m10 8 6 4-6 4z" fill="#fff"/></svg>
          <span>YouTube</span>
        </span>
      </header>
      <a class="news-yt-stage" href="${esc(post.url)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(altText)}">
        <img class="news-yt-thumb" src="${esc(post.image)}" alt="${esc(altText)}" loading="lazy" decoding="async">
        <span class="news-yt-caption">Нажмите, чтобы открыть запись на YouTube</span>
      </a>
    `;

    return article;
  }

  function renderVkCard(post) {
    if (post.type === 'vk-image') {
      const article = document.createElement('article');
      article.className = 'news-card news-card--vk';
      article.innerHTML = `<header class="news-card-head"><span class="news-card-source">ВКонтакте</span></header><a class="news-yt-stage" href="${esc(post.url)}" target="_blank" rel="noopener noreferrer"><img class="news-yt-thumb" src="${esc(post.image)}" alt="Запись ВКонтакте" loading="lazy" decoding="async"><span class="news-yt-caption">Открыть запись ВКонтакте</span></a>`;
      return article;
    }
    const widgetId = `vk_post_${post.key}`;
    const article = document.createElement('article');
    article.className = 'news-card news-card--vk';

    article.innerHTML = `
      <header class="news-card-head">
        ${post.title ? `<h2 class="news-card-title">${esc(post.title)}</h2>` : `<span class="news-card-source">ВКонтакте</span>`}
      </header>
      <div class="news-widget-frame" data-widget-id="${esc(widgetId)}">
        <div class="news-widget-placeholder">Загрузка записи ВКонтакте…</div>
      </div>
    `;

    const frameEl = article.querySelector('.news-widget-frame');
    frameEl._vkPost = post;

    if (lazyObserver) {
      lazyObserver.observe(frameEl);
    } else {
      mountWidget(post, widgetId, frameEl);
    }

    return article;
  }

  function renderStatisticsCard(post) {
    const article = document.createElement('article');
    article.className = 'news-card news-card--statistics';
    article.innerHTML = `
      <header class="news-card-head">
        <span class="news-card-source">🍓 Наши достижения</span>
        <time datetime="${new Date(post.timestamp).toISOString().slice(0, 10)}">${new Date(post.timestamp).toLocaleDateString('ru-RU', { timeZone: 'UTC' })}</time>
      </header>
      <h2 class="news-card-title">${esc(post.title)}</h2>
      ${post.paragraphs.map(p => `<p>${esc(p)}</p>`).join('')}
      ${post.url ? `<a class="news-stat-link" href="${esc(post.url)}">Подробнее ↗</a>` : ''}
    `;
    return article;
  }

  function getSignPosts() {
    const albums = Array.isArray(window.SIGN_ALBUMS) ? window.SIGN_ALBUMS : [];
    const posts = new Map();
    for (const album of albums) {
      if (!album || !/^\d{4}-\d{2}-\d{2}$/.test(album.date) || !Array.isArray(album.items) || !album.items.length) continue;
      const timestamp = parseTimestamp(album.date);
      if (!timestamp) continue;
      const photos = album.items.filter(item => item.type === 'photo').length;
      const videos = album.items.filter(item => item.type === 'video').length;
      posts.set(album.date, {
        type: 'signs', key: `signs_${album.date}`, order: 0, timestamp,
        date: album.date, image: safeUrl(album.cover), photos, videos,
        url: `./signs.html#album-${album.date}`
      });
    }
    return [...posts.values()];
  }

  function renderSignCard(post) {
    const article = document.createElement('article');
    article.className = 'news-card news-card--signs';
    const date = new Date(post.timestamp).toLocaleDateString('ru-RU', { timeZone: 'UTC' });
    article.innerHTML = `
      <header class="news-card-head">
        <span class="news-card-source">🍓 Сигны</span>
        <time datetime="${esc(post.date)}">${esc(date)}</time>
      </header>
      <h2 class="news-card-title">Сигны от ${esc(date)}</h2>
      <a class="news-sign-stage" href="${esc(post.url)}">
        ${post.image ? `<img src="${esc(post.image)}" alt="Обложка альбома сигн от ${esc(date)}" loading="lazy" decoding="async">` : ''}
        <span>Фото: ${post.photos} · Видео: ${post.videos}</span>
        <strong>Открыть альбом ↗</strong>
      </a>
    `;
    return article;
  }

  function renderBatch() {
    const slice = allPosts.slice(renderedCount, renderedCount + PAGE_SIZE);
    if (!slice.length) return;

    const fragment = document.createDocumentFragment();
    for (const post of slice) {
      fragment.append(post.type === 'signs' ? renderSignCard(post) : post.type === 'statistics' ? renderStatisticsCard(post) : post.type === 'youtube' ? renderYoutubeCard(post) : renderVkCard(post));
    }

    grid.append(fragment);
    renderedCount += slice.length;

    if (moreWrap) {
      moreWrap.hidden = renderedCount >= allPosts.length;
    }

    window.ClubnikaAnim?.refresh?.();
  }

  moreBtn?.addEventListener('click', renderBatch);

  const loadPosts = url => fetch(url, { cache: 'no-store' })
    .then(res => (res.ok ? res.json() : null))
    .then(data => Array.isArray(data) ? data : Array.isArray(data?.posts) ? data.posts : []);
  Promise.all([loadPosts(DATA_URL), loadPosts(STATISTICS_URL).catch(() => [])])
    .then(([socialPosts, statisticsPosts]) => {
      const rawList = [...socialPosts, ...statisticsPosts];

      allPosts = rawList
        .map(normalizePost)
        .filter(Boolean)
        .concat(getSignPosts())
        .sort((a, b) => (b.timestamp - a.timestamp) || (b.order - a.order));

      if (!allPosts.length) {
        statusEl.innerHTML = 'Пока здесь нет опубликованных записей. Все свежие новости доступны на <a href="https://www.youtube.com/@nikamoiseeva/posts" target="_blank" rel="noopener noreferrer" style="color:var(--gold);text-decoration:underline;">канале YouTube ↗</a>.';
        statusEl.hidden = false;
        grid.hidden = true;
        return;
      }

      statusEl.hidden = true;
      grid.hidden = false;
      renderBatch();
    })
    .catch(() => {
      statusEl.textContent = 'Не удалось загрузить список новостей. Попробуйте обновить страницу.';
      statusEl.hidden = false;
    });
})();
