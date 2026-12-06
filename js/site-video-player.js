/* Shared YouTube modal player. Desktop opens ordinary video links directly unless explicitly requested. */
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
  <div class="video-modal-foot">
    <span>Если видео не запускается из-за ограничений автора, откройте его напрямую:</span>
    <a class="outline" id="video-modal-external" href="https://www.youtube.com/@nikamoiseeva" target="_blank" rel="noopener noreferrer">Открыть на YouTube ↗</a>
  </div>
</dialog>`);
  const modal = document.getElementById('video-modal');
  const iframe = document.getElementById('video-modal-iframe');
  const titleEl = document.getElementById('video-modal-title');
  const metaEl = document.getElementById('video-modal-meta');
  const externalEl = document.getElementById('video-modal-external');
  const closeBtn = document.getElementById('video-modal-close');
  if (!modal || !iframe || typeof modal.showModal !== 'function') return;

  let savedScrollY = 0;
  let lastTrigger = null;

  function openPlayer(link) {
    const isVk = link.dataset.videoPlatform === 'vk';
    const videoId = link.dataset.videoId;
    let vkUrl;
    if (isVk) {
      try { vkUrl = new URL(link.href); } catch { return false; }
      if (vkUrl.origin !== 'https://vkvideo.ru' || vkUrl.pathname !== '/video_ext.php') return false;
    } else if (!/^[\w-]{11}$/.test(videoId || '')) return false;
    const isShort = link.dataset.videoType === 'short';
    const start = Math.max(0, parseInt(link.dataset.start || '0', 10) || 0);
    const params = new URLSearchParams({autoplay: '1', rel: '0', playsinline: '1'});
    if (start > 0) params.set('start', String(start));

    savedScrollY = window.scrollY;
    lastTrigger = link;

    modal.classList.toggle('is-short', isShort);
    titleEl.textContent = link.dataset.videoTitle || link.textContent.trim();
    metaEl.textContent = link.dataset.videoMeta || '';
    metaEl.hidden = !metaEl.textContent;
    externalEl.href = link.href;
    const platformName = isVk ? 'VK Видео' : 'YouTube';
    externalEl.textContent = `Открыть в ${platformName} ↗`;
    iframe.title = `Видеоплеер ${platformName}`;
    iframe.src = isVk ? vkUrl.href : `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
    modal.showModal();
    return true;
  }

  document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[data-video-id], a[data-video-platform="vk"]');
    if (!link) return;
    if (link.dataset.videoPlatform !== 'vk' && link.dataset.videoPlayer !== 'always' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    if (openPlayer(link)) event.preventDefault();
  });

  closeBtn.addEventListener('click', () => modal.close());
  modal.addEventListener('click', event => {
    if (event.target === modal) modal.close();
  });
  modal.addEventListener('close', () => {
    iframe.src = 'about:blank';
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus({preventScroll: true});
    }
    window.scrollTo({top: savedScrollY, behavior: 'instant'});
  });
})();
