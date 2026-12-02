import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js';
import { getDatabase, ref, get, set, remove } from 'https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js';

const firebaseConfig = {
   apiKey: 'AIzaSyB1O1IiUw1co2zn9aBJwUx_J-SlsevvuqM',
  authDomain: 'clubnika-2ceb2.firebaseapp.com',
  databaseURL: 'https://clubnika-2ceb2-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'clubnika-2ceb2',
};

const DB_PATH = 'deleted_highlights';
const SWIPE_THRESHOLD = 84;
const LOCK_DISTANCE = 14;

export async function initHighlightsPrivate({ panel, getItems, onRemoveItem, onChange }) {
  const app = initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getDatabase(app);

  let currentUser = null;
  let authInitialized = false;
  let showDeleted = false;
  const deletedIds = new Set();
  let writeQueue = Promise.resolve();

  const bar = document.createElement('div');
  bar.className = 'hl-private-bar';
  panel.prepend(bar);

  const toast = document.createElement('div');
  toast.className = 'hl-private-toast';
  toast.hidden = true;
  document.body.append(toast);

  let toastTimer = null;
  function showToast(message, undoFn) {
    clearTimeout(toastTimer);
    toast.replaceChildren(document.createTextNode(message));
    if (undoFn) {
      const undoBtn = document.createElement('button');
      undoBtn.type = 'button';
      undoBtn.textContent = 'Отменить';
      undoBtn.addEventListener('click', () => {
        clearTimeout(toastTimer);
        toast.hidden = true;
        undoFn();
      });
      toast.append(undoBtn);
    }
    toast.hidden = false;
    toastTimer = setTimeout(() => { toast.hidden = true; }, 3500);
  }

  function enqueueWrite(task, onError) {
    writeQueue = writeQueue.then(task).catch(err => {
      console.error('Firebase write error:', err);
      onError?.(err);
    });
  }

  function itemIdOf(item) {
    return item.id || `${item.videoId}-${item.start}`;
  }

  function updateCounter() {
    const el = bar.querySelector('[data-del-count]');
    if (el) el.textContent = String(deletedIds.size);
  }

  function downloadCleanJson() {
    const all = getItems() || [];
    const clean = all
      .filter(item => !deletedIds.has(itemIdOf(item)))
      .map(({ searchKey, ...rest }) => rest);

    const blob = new Blob([JSON.stringify(clean, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'stream-highlights.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Скачано: ${clean.length} моментов (удалено ${all.length - clean.length})`);
  }

  function renderBar() {
    if (!currentUser) {
      bar.innerHTML = `
        <form class="hl-private-login">
          <input type="email" name="email" placeholder="Email" required autocomplete="username">
          <input type="password" name="password" placeholder="Пароль" required autocomplete="current-password">
          <button type="submit">Войти</button>
        </form>`;
      bar.querySelector('form').addEventListener('submit', async e => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const email = String(fd.get('email') || '').trim();
        const password = String(fd.get('password') || '');
        try {
          await signInWithEmailAndPassword(auth, email, password);
        } catch (err) {
          console.error('Auth error:', err);
          showToast(`Ошибка входа (${err.code || 'unknown'})`);
        }
      });
      return;
    }

    bar.innerHTML = `
      <span class="hl-private-status">Удалено: <strong data-del-count>${deletedIds.size}</strong></span>
      <button type="button" class="hl-private-download" data-download>Скачать JSON</button>
      <label class="hl-private-toggle">
        <input type="checkbox" data-show-deleted ${showDeleted ? 'checked' : ''}>
        Показать удалённые
      </label>
      <button type="button" class="hl-private-logout" data-logout>Выйти</button>`;

    bar.querySelector('[data-download]').addEventListener('click', downloadCleanJson);
    bar.querySelector('[data-show-deleted]').addEventListener('change', e => {
      showDeleted = e.currentTarget.checked;
      onChange?.({ preserveScroll: true });
    });
    bar.querySelector('[data-logout]').addEventListener('click', () => signOut(auth));
  }

  async function syncDeletedIds() {
    deletedIds.clear();
    if (!currentUser) return;
    try {
      const snap = await get(ref(db, DB_PATH));
      if (snap.exists()) {
        for (const id of Object.keys(snap.val())) deletedIds.add(id);
      }
    } catch (err) {
      console.error('Firebase read error. Текущий UID:', currentUser?.uid, err);
      showToast('Нет доступа к базе: проверьте Rules и UID');
    }
  }

  onAuthStateChanged(auth, async user => {
    const prevUid = currentUser?.uid || null;
    const nextUid = user?.uid || null;
    if (authInitialized && prevUid === nextUid) return;
    authInitialized = true;
    currentUser = user;
    await syncDeletedIds();
    renderBar();
    onChange?.({ preserveScroll: true });
  });

  function applyRowVisual(rowEl, item, deleted) {
    rowEl.classList.toggle('is-deleted', deleted);
    const bg = rowEl.querySelector('.hl-swipe-bg');
    if (bg) bg.textContent = deleted ? 'Восстановить' : 'Удалить';
    const btn = rowEl.querySelector('.hl-del-btn');
    if (btn) {
      btn.title = deleted ? 'Восстановить' : 'Удалить из JSON';
      btn.setAttribute('aria-label', `${deleted ? 'Восстановить' : 'Удалить'} «${item.title}»`);
      btn.textContent = deleted ? '↺' : '✕';
    }
  }

  function toggleDelete(item, rowEl) {
    if (!currentUser) return;
    const id = itemIdOf(item);
    const itemRef = ref(db, `${DB_PATH}/${id}`);
    const wasDeleted = deletedIds.has(id);

    if (wasDeleted) {
      deletedIds.delete(id);
      updateCounter();
      applyRowVisual(rowEl, item, false);
      showToast(`Восстановлено: ${item.title}`);

      enqueueWrite(
        () => remove(itemRef),
        () => {
          deletedIds.add(id);
          updateCounter();
          applyRowVisual(rowEl, item, true);
          showToast('Не удалось восстановить в Firebase');
        }
      );
      return;
    }

    deletedIds.add(id);
    updateCounter();
    if (showDeleted) {
      applyRowVisual(rowEl, item, true);
    } else {
      onRemoveItem?.(id, rowEl);
    }

    showToast(`Удалено: ${item.title}`, () => {
      deletedIds.delete(id);
      updateCounter();
      if (showDeleted && rowEl.isConnected) {
        applyRowVisual(rowEl, item, false);
      } else {
        onChange?.({ preserveScroll: true });
      }
      enqueueWrite(
        () => remove(itemRef),
        () => {
          deletedIds.add(id);
          updateCounter();
          onChange?.({ preserveScroll: true });
          showToast('Не удалось отменить удаление в Firebase');
        }
      );
    });

    enqueueWrite(
      () => set(itemRef, true),
      () => {
        deletedIds.delete(id);
        updateCounter();
        onChange?.({ preserveScroll: true });
        showToast('Не удалось сохранить удаление в Firebase');
      }
    );
  }

  function wrapRow(linkEl, item) {
    if (!currentUser) return linkEl;

    const id = itemIdOf(item);
    const deleted = deletedIds.has(id);

    const wrap = document.createElement('div');
    wrap.className = 'hl-swipe-row';

    const bg = document.createElement('div');
    bg.className = 'hl-swipe-bg';

    const fg = document.createElement('div');
    fg.className = 'hl-swipe-fg';

    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'hl-del-btn';
    actionBtn.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      actionBtn.blur();
      toggleDelete(item, wrap);
    });

    fg.append(linkEl, actionBtn);
    wrap.append(bg, fg);
    applyRowVisual(wrap, item, deleted);

    let startX = 0, startY = 0, dx = 0;
    let state = 'idle'; // 'idle' | 'pending' | 'horizontal'
    let vibrated = false, suppressClick = false;

    fg.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest('.hl-del-btn')) return;
      startX = e.clientX;
      startY = e.clientY;
      dx = 0;
      state = 'pending';
      vibrated = false;
      suppressClick = false;
    });

    fg.addEventListener('pointermove', e => {
      if (state === 'idle') return;
      const moveX = e.clientX - startX;
      const moveY = e.clientY - startY;

      if (state === 'pending') {
        if (Math.abs(moveY) > LOCK_DISTANCE && Math.abs(moveY) >= Math.abs(moveX)) {
          state = 'idle';
          return;
        }
        if (Math.abs(moveX) > LOCK_DISTANCE && Math.abs(moveX) > Math.abs(moveY) * 1.3) {
          state = 'horizontal';
          suppressClick = true;
          fg.style.transition = 'none';
          try { fg.setPointerCapture(e.pointerId); } catch {}
        } else {
          return;
        }
      }

      dx = Math.max(-132, Math.min(132, moveX));
      fg.style.transform = `translateX(${dx}px)`;
      const ready = Math.abs(dx) >= SWIPE_THRESHOLD;
      wrap.classList.toggle('is-ready', ready);
      if (ready && !vibrated) {
        vibrated = true;
        navigator.vibrate?.(15);
      }
    });

    const resetSwipe = (commit) => {
      if (state !== 'horizontal') {
        state = 'idle';
        return;
      }
      state = 'idle';
      wrap.classList.remove('is-ready');

      if (commit && Math.abs(dx) >= SWIPE_THRESHOLD) {
        if (!showDeleted && !deletedIds.has(itemIdOf(item))) {
          fg.style.transition = 'transform 140ms ease, opacity 140ms ease';
          fg.style.transform = `translateX(${dx > 0 ? 180 : -180}px)`;
          fg.style.opacity = '0';
          setTimeout(() => toggleDelete(item, wrap), 140);
          return;
        }
        fg.style.transition = 'transform 180ms ease';
        fg.style.transform = 'translateX(0)';
        setTimeout(() => toggleDelete(item, wrap), 60);
        return;
      }

      fg.style.transition = 'transform 180ms ease';
      fg.style.transform = 'translateX(0)';
    };

    fg.addEventListener('pointerup', () => resetSwipe(true));
    fg.addEventListener('pointercancel', () => resetSwipe(false));

    linkEl.addEventListener('click', e => {
      if (suppressClick) {
        e.preventDefault();
        e.stopImmediatePropagation();
        suppressClick = false;
      }
    }, true);

    return wrap;
  }

  return {
    wrapRow,
    isDeleted: item => Boolean(currentUser && !showDeleted && deletedIds.has(itemIdOf(item)))
  };
}