const PERFORMANCES_URL = 'data/performances.json'; // или 'data/performances_2.json'

  async function loadData() {
    $('status').textContent = 'Загрузка архива…';
    try {
      const perfRes = await fetch(PERFORMANCES_URL, { cache: 'no-cache' });
      if (!perfRes.ok) throw new Error('JSON недоступен');
      const streams = await perfRes.json();

      tracks = [];
      trackById.clear();

      for (const s of streams) {
        if (!/^[\w-]{11}$/.test(s.videoId)) continue;
        const perfs = [...(s.performances || [])]
          .filter(p => p.song && Number.isSafeInteger(p.seconds) && p.seconds >= 0)
          .sort((a, b) => a.seconds - b.seconds);

        const streamDur = Number(s.duration) || 0;
        const dateMs = s.date ? Date.parse(s.date) || 0 : 0;
        const dateLabel = fmtDate(s.date);

        perfs.forEach((p, idx) => {
          const nextStart = idx + 1 < perfs.length ? perfs[idx + 1].seconds : streamDur;
          const hasExactEnd = Number.isSafeInteger(p.endSeconds) && p.endSeconds > p.seconds;
          const end = hasExactEnd ? p.endSeconds : (nextStart > p.seconds ? nextStart : null);
          const duration = end ? end - p.seconds : 0;

          const artist = String(p.artist || '').replace(/\s*\(авторская(?: песня)?\)\s*$/i, '').trim();
          const songKey = p.songId ? `id:${p.songId}` : `name:${norm(p.song)}|${norm(artist)}`;
          const id = `${s.videoId}:${p.seconds}`;

          const track = {
            id,
            songKey,
            videoId: s.videoId,
            streamTitle: s.title || dateLabel,
            dateMs,
            dateLabel,
            song: p.song,
            artist,
            start: p.seconds,
            end,
            duration,
            exact: hasExactEnd,
            url: p.url || `https://www.youtube.com/watch?v=${s.videoId}&t=${p.seconds}s`,
            searchKey: norm([p.song, artist, p.sourceSong, p.sourceArtist, dateLabel].filter(Boolean).join(' '))
          };
          tracks.push(track);
          trackById.set(id, track);
        });
      }

      renderCatalog();
    } catch {
      $('status').textContent = 'Не удалось загрузить архив исполнений.';
    }
  }