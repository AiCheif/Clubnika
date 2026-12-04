# Обратная связь Clubnika

Отдельный Worker для доставки сообщений в приватный Telegram-чат. Не храните токен и chat ID в репозитории. Данные не сохраняются самим Worker, но отправляются в Telegram.

## Подключение

1. Создать нового бота через @BotFather и открыть приватный чат с ним (нажать Start) либо добавить его в приватную группу.
2. Узнать ID чата через Telegram Bot API `getUpdates` после сообщения в чат. Не публиковать URL с токеном.
3. Из этой папки в PowerShell, при установленном Node.js и авторизованном Cloudflare:

   ```powershell
   npx wrangler login
   npx wrangler secret put TELEGRAM_BOT_TOKEN
   npx wrangler secret put TELEGRAM_CHAT_ID
   npx wrangler deploy
   ```

4. Проверить выданный адрес. В `js/site-feedback.js` задан ожидаемый адрес `https://clubnika-feedback.aicheif.workers.dev/feedback`; если адрес отличается, поменять его перед публикацией сайта.
5. Проверить отправку с localhost:8000 и опубликованного сайта. Если появится собственный домен, добавить его origin в `worker.mjs`.

Ограничения: не более 3 запросов в минуту с одного IP и 20 доставок в минуту на локацию Cloudflare; ограничения приблизительные. Дополнительно проверяются категория, длина, типы полей, origin и скрытое поле. Origin не заменяет авторизацию; при росте спама добавить Turnstile.
