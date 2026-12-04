const categories = new Map([['review', '💬 Отзыв'], ['bug', '🐞 Ошибка'], ['idea', '💡 Предложение']]);
const origins = new Set(['https://aicheif.github.io', 'http://localhost:8000', 'http://127.0.0.1:8000']);

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Empty request');
  const decoder = new TextDecoder();
  let size = 0, text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 12000) { await reader.cancel(); throw new Error('Too large'); }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

export default {
  async fetch(request, env) {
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
