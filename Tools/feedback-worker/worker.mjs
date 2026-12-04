const categories = new Map([['review', '💬 Отзыв'], ['bug', '🐞 Ошибка'], ['idea', '💡 Предложение']]);
const origins = new Set(['https://aicheif.github.io', 'http://localhost:8000', 'http://127.0.0.1:8000']);

async function readBody(request, maxSize = 12000) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Empty request');
  const decoder = new TextDecoder();
  let size = 0, text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxSize) { await reader.cancel(); throw new Error('Too large'); }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname === '/telegram') return handleTelegram(request, env);
    const origin = request.headers.get('Origin');
    const allowed = origins.has(origin);
    const cors = allowed ? { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' } : {};
    const reply = (status, error) => Response.json(error ? { ok: false, error } : { ok: true }, { status, headers: { ...cors, 'Cache-Control': 'no-store' } });
    if (new URL(request.url).pathname !== '/feedback') return reply(404, 'Not found');
    if (!allowed) return reply(403, 'Origin not allowed');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' } });
    if (request.method !== 'POST') return reply(405, 'Method not allowed');
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type') || '')) return reply(415, 'JSON required');
    try {
      const { success } = await env.FEEDBACK_RATE.limit({ key: request.headers.get('CF-Connecting-IP') || 'unknown' });
      if (!success) return reply(429, 'Too many requests');
      let data;
      try { data = await readBody(request); } catch { return reply(400, 'Invalid body'); }
      if (!data || typeof data !== 'object' || !categories.has(data.category) || typeof data.message !== 'string' || typeof data.name !== 'string' || typeof data.website !== 'string') return reply(400, 'Invalid fields');
      if (data.website) return reply(400, 'Invalid fields');
      const message = data.message.trim();
      const name = data.name.trim();
      if (!message || message.length > 2000 || name.length > 80) return reply(400, 'Invalid length');
      const lines = ['🍓 Обратная связь Clubnika', categories.get(data.category), `От: ${name || 'Анонимно'}`, '', message];
      if (data.category === 'bug') {
        if (typeof data.page === 'string' && /^\/[\w/.-]{0,200}$/.test(data.page)) lines.push('', `Страница: ${data.page}`);
        if (typeof data.viewport === 'string' && /^\d{1,5} × \d{1,5}$/.test(data.viewport)) lines.push(`Размер окна: ${data.viewport}`);
      }
      const global = await env.FEEDBACK_GLOBAL.limit({ key: 'all' });
      if (!global.success) return reply(429, 'Too many requests');
      if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return reply(503, 'Not configured');
      const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: lines.join('\n'), link_preview_options: { is_disabled: true } })
      });
      if (!response.ok || !(await response.json()).ok) return reply(502, 'Delivery failed');
      return reply(200);
    } catch { return reply(503, 'Service unavailable'); }
  }
};

const prompts = new Map([
  ['🐞 Сообщить об ошибке', '🐞 Опишите ошибку. Можно прикрепить скриншот.'],
  ['💡 Предложить улучшение', '💡 Расскажите, что стоит улучшить.'],
  ['💬 Оставить отзыв', '💬 Напишите ваш отзыв о сайте.']
]);
const keyboard = { keyboard: [[...prompts.keys()].slice(0, 2), ['💬 Оставить отзыв'], ['🌐 Открыть сайт']], resize_keyboard: true };
const routePrefix = '🍓 Обращение Telegram';

async function telegram(env, method, params) {
  const response = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params)
  });
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error('Telegram delivery failed');
  return data.result;
}

function sendText(env, chat, text, extra = {}) {
  return telegram(env, 'sendMessage', { chat_id: chat, text, link_preview_options: { is_disabled: true }, ...extra });
}

async function handleTelegram(request, env) {
  const reply = (status = 200) => Response.json({ ok: status === 200 }, { status, headers: { 'Cache-Control': 'no-store' } });
  if (request.method !== 'POST') return reply(405);
  if (!env.TELEGRAM_WEBHOOK_SECRET || request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.TELEGRAM_WEBHOOK_SECRET) return reply(403);
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return reply(503);
  let update;
  try { update = await readBody(request, 128000); } catch { return reply(400); }
  const msg = update?.message;
  if (!msg?.chat || !msg.from || msg.from.is_bot) return reply();
  const botId = env.TELEGRAM_BOT_TOKEN.split(':')[0];
  const chat = String(msg.chat.id);
  const adminChat = String(env.TELEGRAM_CHAT_ID);
  const text = typeof msg.text === 'string' ? msg.text.trim() : '';
  const previous = msg.reply_to_message;
  const botReply = previous && String(previous.from?.id) === botId;
  try {
    if (chat === adminChat) {
      // Only allow replies from the owner in a private admin chat, or an explicitly configured admin in a group.
      const admin = msg.chat.type === 'private' ? String(msg.from.id) === adminChat : !!env.TELEGRAM_ADMIN_USER_ID && String(msg.from.id) === String(env.TELEGRAM_ADMIN_USER_ID);
      if (!admin) return reply();
      const header = botReply && (previous.text || previous.caption || '').split('\n')[0];
      const route = typeof header === 'string' && header.match(/^🍓 Обращение Telegram · ID: ([1-9]\d{0,15})$/u);
      if (route && (text || msg.photo?.length || msg.document)) {
        try {
          await telegram(env, 'copyMessage', { chat_id: route[1], from_chat_id: chat, message_id: msg.message_id });
        } catch { await sendText(env, chat, 'Не удалось доставить ответ пользователю.'); return reply(); }
        await sendText(env, chat, 'Ответ доставлен. ✅').catch(() => {});
      } else if (text === '/start' || text === '/help') {
        await sendText(env, chat, 'Режим администратора: чтобы ответить посетителю, используйте «Ответить» на сообщение с заголовком «Обращение Telegram». Для проверки отправки напишите боту с другого аккаунта.');
      }
      return reply();
    }
    if (msg.chat.type !== 'private' || String(msg.from.id) !== chat) return reply();
    const { success } = await env.FEEDBACK_RATE.limit({ key: `tg:${chat}` });
    if (!success) return reply();
    if (/^\/(?:start|help)(?:\s|$)/.test(text)) {
      await sendText(env, chat, 'Привет! 🍓 Здесь можно оставить отзыв о сайте Ники Моисеевой. Выберите тему или сразу напишите сообщение. Его получит команда сайта, которая сможет ответить вам здесь. Не отправляйте личные данные.', { reply_markup: keyboard });
      return reply();
    }
    if (text === '🌐 Открыть сайт') {
      await sendText(env, chat, 'Сайт Clubnika: https://aicheif.github.io/Clubnika/');
      return reply();
    }
    if (prompts.has(text)) {
      await sendText(env, chat, prompts.get(text), { reply_markup: { force_reply: true, input_field_placeholder: 'Ваше сообщение' } });
      return reply();
    }
    const category = botReply && [...prompts.entries()].find(([, prompt]) => previous.text === prompt)?.[0] || '💬 Сообщение';
    const photo = msg.photo?.at(-1)?.file_id;
    const document = typeof msg.document?.mime_type === 'string' && /^image\/(?:png|jpeg|webp)$/.test(msg.document.mime_type) ? msg.document.file_id : null;
    const body = text || (typeof msg.caption === 'string' ? msg.caption.trim() : '');
    if (!text && !photo && !document) {
      await sendText(env, chat, 'Пожалуйста, отправьте текст или скриншот ошибки.');
      return reply();
    }
    if (body.length > (photo || document ? 700 : 3000)) {
      await sendText(env, chat, 'Сообщение слишком длинное. Пожалуйста, сократите его или отправьте текст отдельно.');
      return reply();
    }
    const global = await env.FEEDBACK_GLOBAL.limit({ key: 'all' });
    if (!global.success) { await sendText(env, chat, 'Сейчас поступает много обращений. Попробуйте чуть позже.'); return reply(); }
    const name = [msg.from.first_name, msg.from.last_name].filter(Boolean).join(' ').replace(/[\r\n]/g, ' ').slice(0, 100);
    const content = [`${routePrefix} · ID: ${chat}`, category, `От: ${name || 'Пользователь Telegram'}`, '', body || 'Скриншот'].join('\n');
    if (photo) await telegram(env, 'sendPhoto', { chat_id: adminChat, photo, caption: content });
    else if (document) await telegram(env, 'sendDocument', { chat_id: adminChat, document, caption: content });
    else await sendText(env, adminChat, content);
    await sendText(env, chat, 'Спасибо! Ваше сообщение доставлено команде сайта. 🍓', { reply_markup: keyboard }).catch(() => {});
    return reply();
  } catch { return reply(502); }
}
