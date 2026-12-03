/* Local release effects; the shared animation setting remains authoritative. */
(() => {
  const hero = document.querySelector('.release-page .release');
  const countdown = document.getElementById('countdown');
  if (!hero || !countdown) return;

  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = window.matchMedia('(max-width: 740px)');
  const ribbons = [...hero.querySelectorAll('.release-ribbon[data-animated]')];
  const failedRibbons = new Set();
  for (const ribbon of ribbons) {
    ribbon.addEventListener('error', () => {
      if (ribbon.getAttribute('src') !== ribbon.dataset.animated) return;
      failedRibbons.add(ribbon);
      ribbon.src = ribbon.dataset.poster;
    });
  }
  const digits = [...countdown.querySelectorAll('strong')];
  const values = new Map(digits.map(digit => [digit, digit.textContent]));
  const running = new Map();
  let visible = false;
  let active = false;

  function syncMotion() {
    active = visible && !document.hidden && !reduced.matches && root.classList.contains('anim-ready') && root.dataset.anim !== 'off';
    hero.classList.toggle('release-motion-active', active);
    for (const ribbon of ribbons) {
      const animate = active && !failedRibbons.has(ribbon) && !(narrow.matches && ribbon.classList.contains('release-ribbon-bottom'));
      const src = animate ? ribbon.dataset.animated : ribbon.dataset.poster;
      if (ribbon.getAttribute('src') !== src) ribbon.setAttribute('src', src);
    }
    if (active) hero.classList.add('release-motion-start');
    else {
      running.forEach(animation => animation.cancel());
      running.clear();
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncMotion();
    }, { threshold: 0.08 });
    observer.observe(hero);
  } else {
    visible = true;
    syncMotion();
  }

  document.addEventListener('visibilitychange', syncMotion);
  document.addEventListener('clubnika:animchange', syncMotion);
  reduced.addEventListener?.('change', syncMotion);
  narrow.addEventListener?.('change', syncMotion);

  if ('MutationObserver' in window) {
    const observer = new MutationObserver(() => {
      for (const digit of digits) {
        const next = digit.textContent;
        if (next === values.get(digit)) continue;
        values.set(digit, next);
        if (!active || countdown.hidden || typeof digit.animate !== 'function') continue;
        running.get(digit)?.cancel();
        const animation = digit.animate([
          { opacity: 0.55, transform: 'translateY(3px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 200, easing: 'ease-out' });
        running.set(digit, animation);
        animation.onfinish = () => { if (running.get(digit) === animation) running.delete(digit); };
      }
    });
    observer.observe(countdown, { childList: true, subtree: true, characterData: true });
  }
})();
