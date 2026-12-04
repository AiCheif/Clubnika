(() => {
  const track = document.getElementById('fan-curated-track');
  if (!track) return;
  const status = document.getElementById('fan-curated-status');
  const cta = document.querySelector('.fan-curated-cta');
  const target = document.getElementById('fan-sound-choice');
  cta?.addEventListener('click', event => {
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    target.querySelector('a')?.focus({ preventScroll: true });
  });
  const https = value => {
    try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null; }
    catch { return null; }
  };
  async function load() {
    try {
      const response = await fetch('remixes/new-song/featured.json', { cache: 'no-cache' });
      if (!response.ok) throw new Error('Unable to load featured remixes');
      const items = await response.json();
      const cards = document.createDocumentFragment();
      for (const item of items) {
        const href = https(item.url), thumb = https(item.thumb);
        if (!href || !thumb || !item.author || !item.platform) continue;
        const link = document.createElement('a');
        link.className = 'fan-curated-clip';
        link.href = href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.setAttribute('aria-label', 'Ролик ' + item.author + ' — ' + item.platform);
        if (item.platform === 'YouTube Shorts' && /^[\w-]{11}$/.test(item.id)) {
          link.dataset.videoId = item.id;
          link.dataset.videoType = 'short';
          link.dataset.videoPlayer = 'always';
          link.dataset.videoTitle = 'Ролик — ' + item.author;
          link.dataset.videoMeta = item.platform;
        }
        const image = document.createElement('img');
        image.src = thumb;
        image.alt = '';
        image.loading = 'lazy';
        image.width = 480;
        image.height = 360;
        const caption = document.createElement('span');
        caption.className = 'fan-curated-caption';
        const icon = document.createElement('span');
        icon.className = 'snippet-icon snippet-youtube';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = '▶';
        const name = document.createElement('span');
        name.textContent = item.author;
        caption.append(icon, name);
        link.append(image, caption);
        cards.append(link);
      }
      if (!cards.childElementCount) throw new Error('Empty featured remixes');
      track.replaceChildren(cards);
    } catch {
      track.replaceChildren();
      track.hidden = true;
      status.textContent = 'Не удалось загрузить подборку роликов.';
      status.hidden = false;
    } finally {
      track.removeAttribute('aria-busy');
    }
  }
  load();
})();
