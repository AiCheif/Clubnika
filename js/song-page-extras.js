(() => {
  const share = document.getElementById('song-share');
  if (share) {
    let timer;
    share.addEventListener('click', async () => {
      const data = {title: document.title, url: location.href};
      if (navigator.share) {
        try { await navigator.share(data); return; } catch (error) { if (error.name === 'AbortError') return; }
      }
      try { await navigator.clipboard.writeText(data.url); share.textContent = 'Ссылка скопирована ✓'; }
      catch { window.prompt('Скопируйте ссылку', data.url); }
      clearTimeout(timer);
      timer = setTimeout(() => { share.textContent = 'Поделиться песней'; }, 2000);
    });
  }
  for (const section of document.querySelectorAll('[data-recordings-list]')) {
    const buttons = [...section.querySelectorAll('[data-recordings-filter]')];
    const records = [...section.querySelectorAll('.song-recording')];
    const count = section.querySelector('[data-recordings-count]');
    const more = section.querySelector('.song-recordings-more');
    const summary = more?.querySelector('summary');
    const groups = [...section.querySelectorAll('[data-recordings-group]')];
    if (!buttons.length || !records.length) continue;
    const format = new Intl.PluralRules('ru');
    const noun = n => ({one:'запись',few:'записи',many:'записей'})[format.select(n)] || 'записей';
    function render(filter) {
      for (const record of records) record.hidden = filter === 'vk' && !record.dataset.vkUrl;
      for (const group of groups) group.hidden = !group.querySelector('.song-recording:not([hidden])');
      const visible = records.filter(record => !record.hidden).length;
      if (count) count.textContent = `${visible} ${noun(visible)} из ${records.length}`;
      if (more) {
        const remaining = more.querySelectorAll('.song-recording:not([hidden])').length;
        more.hidden = !remaining;
        if (summary) summary.textContent = `Показать ещё ${remaining} ${noun(remaining)}`;
      }
      for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.recordingsFilter === filter));
    }
    for (const button of buttons) button.addEventListener('click', () => render(button.dataset.recordingsFilter));
    section.querySelector('[data-recordings-controls]').hidden = false;
    render('all');
  }
})();
