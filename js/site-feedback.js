(() => {
  const trigger = document.getElementById('footer-feedback-btn');
  if (!trigger) return;
  const endpoint = 'https://clubnika-feedback.aicheif.workers.dev/feedback';
  trigger.insertAdjacentHTML('afterend', `
    <dialog class="site-feedback" aria-labelledby="feedback-title">
      <form class="feedback-form">
        <button type="button" class="feedback-close" aria-label="Закрыть">×</button>
        <h2 id="feedback-title">Обратная связь 🍓</h2>
        <p>Помогите нам сделать сайт удобнее!</p>
        <label>Тема сообщения<select name="category" required>
          <option value="review">💬 Отзыв о сайте</option>
          <option value="bug">🐞 Нашли ошибку</option>
          <option value="idea">💡 Есть предложение</option>
        </select></label>
        <label>Ваше сообщение<textarea name="message" required maxlength="2000" rows="4" placeholder="Расскажите, что вы думаете…"></textarea></label>
        <label>Имя или ник (необязательно)<input name="name" maxlength="80" autocomplete="off" placeholder="Можно оставить пустым"></label>
        <div class="feedback-trap" aria-hidden="true"><input name="website" tabindex="-1" autocomplete="off"></div>
        <p class="feedback-note">Сообщение получит команда сайта в Telegram. Не указывайте личные данные. При сообщении об ошибке приложим путь страницы и размер окна.</p>
        <button class="feedback-send" type="submit">Отправить</button>
        <p class="feedback-status" role="status" aria-live="polite"></p>
      </form>
    </dialog>`);
  const dialog = trigger.nextElementSibling;
  const form = dialog.querySelector('form');
  const status = form.querySelector('.feedback-status');
  const send = form.querySelector('.feedback-send');
  let busy = false;
  trigger.addEventListener('click', () => { if (!dialog.open) dialog.showModal(); });
  dialog.querySelector('.feedback-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => trigger.focus());
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(form));
    data.message = data.message.trim();
    if (!data.message) { status.textContent = 'Напишите сообщение.'; return; }
    if (data.category === 'bug') {
      data.page = location.pathname;
      data.viewport = `${window.innerWidth} × ${window.innerHeight}`;
    }
    busy = true;
    send.disabled = true;
    status.textContent = 'Отправляем…';
    try {
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: AbortSignal.timeout(15000) });
      if (response.status === 429) { status.textContent = 'Слишком много сообщений. Попробуйте чуть позже.'; return; }
      if (!response.ok || !(await response.json()).ok) throw new Error('Delivery failed');
      form.reset();
      status.textContent = 'Спасибо за обратную связь! 🍓';
    } catch {
      status.textContent = 'Не удалось отправить сообщение. Попробуйте позже.';
    } finally { busy = false; send.disabled = false; }
  });
})();
