(() => {
  const SOCIAL_STATS_URL = './remixes/release-social.json';

  const goals = [
    { views: 10000, name: 'Клубничный старт', icon: '🍓' },
    { views: 25000, name: 'Набираем обороты', icon: '✨' },
    { views: 50000, name: 'Бронзовая клубничка', icon: '🥉' },
    { views: 100000, name: 'Серебряная клубничка', icon: '🥈' },
    { views: 250000, name: 'Золотая клубничка', icon: '🥇' },
    { views: 500000, name: 'Клубничный рекорд', icon: '🏆' }
  ];

  const $ = id => document.getElementById(id);
  const fmt = n => new Intl.NumberFormat('ru-RU').format(n);
  const board = $('release-achievements');
  if (!board) return;
  document.querySelector('.release-snippet')?.after(board);

  const demo = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && new URLSearchParams(location.search).get('demo') === '1';
  const showAchievements = false;
  if (!showAchievements && !demo) return;
  if (demo) board.hidden = false;
  const count = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;

  function plural(n, one, few, many) {
    const mod100 = Math.abs(n) % 100;
    const mod10 = mod100 % 10;
    if (mod100 >= 11 && mod100 <= 19) return many;
    if (mod10 === 1) return one;
    if (mod10 >= 2 && mod10 <= 4) return few;
    return many;
  }

  function formatUpdated(raw) {
    if (!raw) return '';
    const ts = Date.parse(raw);
    if (!Number.isFinite(ts)) return '';
    const hasTime = typeof raw === 'string' && /[T ]\d{2}:\d{2}/.test(raw);
    const formatted = new Intl.DateTimeFormat(
      'ru-RU',
      hasTime
        ? { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' }
        : { day: 'numeric', month: 'short', timeZone: 'Europe/Moscow' }
    ).format(new Date(ts));
    return hasTime ? `${formatted} МСК` : formatted;
  }

  let previousViews = null, demoViews = 0, demoVideos = 0;

  const steps = goals.map(goal => {
    const node = document.createElement('div');
    node.className = 'achievement-step';
    const medal = document.createElement('span');
    medal.className = 'achievement-medal';
    medal.textContent = goal.icon;
    const value = document.createElement('strong');
    value.textContent = fmt(goal.views);
    const name = document.createElement('small');
    name.textContent = goal.name;
    const status = document.createElement('span');
    status.className = 'achievement-step-status';
    node.append(medal, value, name, status);
    $('achievement-milestones').append(node);
    return { node, status, goal };
  });

  function celebrate() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const sparks = $('achievement-sparks');
    sparks.replaceChildren();
    for (let i = 0; i < 20; i++) {
      const e = document.createElement('i');
      e.textContent = i % 3 === 0 ? '✦' : '✧';
      const angle = i * 2 * Math.PI / 20;
      const radius = 100 + (i % 4) * 45;
      e.style.setProperty('--dx', Math.cos(angle) * radius + 'px');
      e.style.setProperty('--dy', Math.sin(angle) * radius + 'px');
      e.style.setProperty('--delay', (i % 4) * 0.05 + 's');
      sparks.append(e);
    }
    setTimeout(() => sparks.replaceChildren(), 1300);
  }

  function render(views, videos, animate = false) {
    views = count(views);
    videos = count(videos);
    const current = goals.find(g => views < g.views);
    const last = [...goals].reverse().find(g => views >= g.views);
    const target = current || goals[goals.length - 1];
    const percent = Math.min(100, views / target.views * 100);

    $('achievement-views').textContent = fmt(views);
    $('achievement-videos').textContent = fmt(videos);
    $('achievement-goal').textContent = current ? 'Следующая цель: ' + fmt(target.views) : 'Клубничный рекорд достигнут!';
    $('achievement-percent').textContent = Math.floor(percent) + '%';
    $('achievement-fill').style.width = percent + '%';

    const bar = $('achievement-progress');
    bar.setAttribute('aria-valuemax', String(target.views));
    bar.setAttribute('aria-valuenow', String(Math.min(views, target.views)));
    bar.setAttribute('aria-valuetext', fmt(views) + ' из ' + fmt(target.views) + ' просмотров');

    $('achievement-caption').textContent = current
      ? fmt(views) + ' / ' + fmt(target.views) + ' · осталось ' + fmt(target.views - views)
      : fmt(views) + ' просмотров · все цели пройдены!';

    for (const { node, status, goal } of steps) {
      const earned = views >= goal.views;
      const isCurrent = goal === current;
      node.classList.toggle('earned', earned);
      node.classList.toggle('current', isCurrent);
      status.textContent = earned ? '✓ Достигнуто' : isCurrent ? 'Текущая цель' : '🔒 Впереди';
    }

    const crossed = previousViews !== null && goals.some(g => previousViews < g.views && views >= g.views);
    previousViews = views;
    $('achievement-message').textContent = last
      ? (current
          ? 'Ура! Вместе мы набрали ' + fmt(last.views) + ' просмотров!'
          : 'Ура! Мы достигли клубничного рекорда — ' + fmt(last.views) + ' просмотров!')
      : 'Каждый ролик приближает нас к первой цели. Создадим её вместе!';
    if (animate && crossed) celebrate();
  }

  function renderPlatforms(items) {
    const container = $('achievement-platforms');
    if (!container) return;
    container.replaceChildren();

    if (!items.length) {
      container.hidden = true;
      return;
    }

    for (const item of items) {
      const views = count(item.views);
      const videos = count(item.videos);

      const card = document.createElement('div');
      card.className = 'achievement-platform';

      const name = document.createElement('span');
      name.className = 'achievement-platform-name';
      name.textContent = item.label;

      const viewsNode = document.createElement('div');
      viewsNode.className = 'achievement-platform-views';
      const viewsNum = document.createElement('strong');
      viewsNum.textContent = fmt(views);
      const viewsLabel = document.createElement('span');
      viewsLabel.textContent = plural(views, 'просмотр', 'просмотра', 'просмотров');
      viewsNode.append(viewsNum, viewsLabel);

      const meta = document.createElement('span');
      meta.className = 'achievement-platform-meta';
      meta.textContent = `${fmt(videos)} ${plural(videos, 'ролик', 'ролика', 'роликов')}`;

      card.append(name, viewsNode, meta);

      const updatedText = formatUpdated(item.updatedAt);
      if (updatedText) {
        const updated = document.createElement('span');
        updated.className = 'achievement-platform-updated';
        updated.textContent = `Обновлено: ${updatedText}`;
        card.append(updated);
      }

      if (Array.isArray(item.videoList) && item.videoList.length > 0) {
        const details = document.createElement('details');
        details.className = 'achievement-platform-spoiler';

        const summary = document.createElement('summary');
        summary.textContent = `Смотреть ролики (${item.videoList.length})`;

        const list = document.createElement('div');
        list.className = 'achievement-platform-links';

        const sortedVideos = [...item.videoList].sort((a, b) => count(b.views) - count(a.views));

        for (const v of sortedVideos) {
          if (!v.url) continue;

          const link = document.createElement('a');
          link.className = 'achievement-video-item';
          link.href = v.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';

          const thumbUrl = v.thumbnail || (v.id ? `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` : '');
          if (thumbUrl) {
            const img = document.createElement('img');
            img.className = 'achievement-video-thumb';
            img.src = thumbUrl;
            img.alt = v.title || '';
            img.loading = 'lazy';
            link.append(img);
          }

          const info = document.createElement('div');
          info.className = 'achievement-video-info';

          const title = document.createElement('span');
          title.className = 'achievement-video-title';
          title.textContent = v.title || v.url;

          const sub = document.createElement('span');
          sub.className = 'achievement-video-meta';
          const metaParts = [];
          if (v.channelTitle) metaParts.push(v.channelTitle);
          if (Number.isFinite(v.views)) {
            metaParts.push(`${fmt(count(v.views))} ${plural(count(v.views), 'просмотр', 'просмотра', 'просмотров')}`);
          }
          sub.textContent = metaParts.join(' · ');

          info.append(title, sub);
          link.append(info);
          list.append(link);
        }

        if (list.children.length > 0) {
          details.append(summary, list);
          card.append(details);
        }
      }

      container.append(card);
    }

    container.hidden = false;
  }

  function syncDemo() {
    const slider = $('achievement-slider');
    const views = $('achievement-demo-views');
    const videos = $('achievement-demo-videos');
    slider.value = String(Math.min(500000, demoViews));
    views.value = String(demoViews);
    videos.value = String(demoVideos);
    render(demoViews, demoVideos, true);
  }

  if (demo) {
    $('achievement-demo').hidden = false;
    $('achievement-source').textContent = 'Тестовый режим — значения не сохраняются и не влияют на реальную статистику.';
    const slider = $('achievement-slider');
    const views = $('achievement-demo-views');
    const videos = $('achievement-demo-videos');
    slider.addEventListener('input', () => { demoViews = count(Number(slider.value)); syncDemo(); });
    views.addEventListener('change', () => { demoViews = count(Number(views.value)); syncDemo(); });
    videos.addEventListener('change', () => { demoVideos = count(Number(videos.value)); syncDemo(); });
    $('achievement-next').addEventListener('click', () => {
      demoViews = (goals.find(g => g.views > demoViews) || goals[goals.length - 1]).views;
      syncDemo();
    });
    $('achievement-reset').addEventListener('click', () => { demoViews = 0; demoVideos = 0; syncDemo(); });
    syncDemo();
    return;
  }

  function formatPlatformList(names) {
    if (names.length <= 1) return names[0] || '';
    return names.slice(0, -1).join(', ') + ' и ' + names[names.length - 1];
  }

  async function fetchYouTube() {
    try {
      const registryRes = await fetch('./remixes/projects.json', { cache: 'no-cache' });
      if (!registryRes.ok) return null;
      const registry = await registryRes.json();
      const project = registry.projects?.find(p => p.id === registry.releaseProject);
      if (!project?.ranking) return null;

      const res = await fetch(`./${project.ranking}`, { cache: 'no-cache' });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data.stats || !Number.isFinite(data.stats.views) || !Number.isFinite(data.stats.videoCount)) return null;

      const views = count(data.stats.views);
      const videos = count(data.stats.videoCount);
      const videoList = Array.isArray(data.videos) ? data.videos : [];

      return {
        views,
        videos,
        names: ['YouTube'],
        breakdown: [{
          label: '▶ YouTube Shorts',
          views,
          videos,
          updatedAt: data.updatedAt || null,
          videoList
        }]
      };
    } catch {
      return null;
    }
  }

  async function fetchSocial() {
    try {
      const res = await fetch(SOCIAL_STATS_URL, { cache: 'no-cache' });
      if (!res.ok) return null;
      const data = await res.json();
      if (!data.stats || !Number.isFinite(data.stats.views) || !Number.isFinite(data.stats.videoCount)) return null;

      const names = [];
      const breakdown = [];

      if (data.platforms?.tiktok) {
        names.push('TikTok');
        breakdown.push({
          label: '♫ TikTok',
          views: count(data.platforms.tiktok.views),
          videos: count(data.platforms.tiktok.videoCount),
          updatedAt: data.platforms.tiktok.updatedAt || data.updatedAt || null
        });
      }
      if (data.platforms?.instagram) {
        names.push('Instagram');
        breakdown.push({
          label: '◎ Instagram Reels',
          views: count(data.platforms.instagram.views),
          videos: count(data.platforms.instagram.videoCount),
          updatedAt: data.platforms.instagram.updatedAt || data.updatedAt || null
        });
      }
      if (!names.length) names.push('TikTok', 'Instagram');

      return {
        views: count(data.stats.views),
        videos: count(data.stats.videoCount),
        names,
        breakdown
      };
    } catch {
      return null;
    }
  }

  async function load() {
    const yt = await fetchYouTube();
    if (!yt || !yt.videos) return;
    // The verified ranking covers tracked YouTube remixes only, not the whole campaign.
    board.classList.add('is-partial');
    for (const selector of ['.achievement-kpis', '.achievement-goal', '.achievement-progress', '.achievement-caption', '.achievement-milestones', '.achievement-message']) {
      board.querySelector(selector).hidden = true;
    }
    renderPlatforms(yt.breakdown);
    const videos = yt.breakdown[0]?.videoList || [];
    const gallery = document.createElement('div');
    gallery.className = 'fan-examples';
    gallery.setAttribute('aria-label', 'Примеры роликов клубничек');
    const authors = new Set();
    for (const video of [...videos].sort((a, b) => count(b.views) - count(a.views))) {
      if (!/^[\w-]{11}$/.test(video.id || '') || !video.channelTitle || authors.has(video.channelId || video.channelTitle)) continue;
      authors.add(video.channelId || video.channelTitle);
      const link = document.createElement('a');
      link.className = 'fan-example';
      link.href = `https://www.youtube.com/shorts/${video.id}`;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', `Смотреть ролик ${video.channelTitle} на YouTube`);
      const img = document.createElement('img');
      img.src = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
      img.alt = '';
      img.loading = 'lazy';
      const name = document.createElement('span');
      name.textContent = `${video.channelTitle} ↗`;
      link.append(img, name);
      gallery.append(link);
      if (gallery.children.length === 3) break;
    }
    if (gallery.children.length) $('achievement-platforms').before(gallery);
    $('achievement-source').textContent = 'Учтённые ремиксы на YouTube Shorts. Статистика других площадок пока не включена.';
    board.hidden = false;
  }

  load();
})();
