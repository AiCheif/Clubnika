# Инструменты Clubnika

Справочник по утилитам для обслуживания сайта Ники Моисеевой. Все примеры команд запускаются в PowerShell из корня репозитория `D:\Documents\GitHub\Clubnika`.

## Быстрый выбор

| Задача | Инструмент | Результат |
| --- | --- | --- |
| Обновить каталог шортсов Ники и просмотры | [Export-Shorts.ps1](Export-Shorts.ps1) | Внешний JSON и `shorts-data.js` |
| Собрать статистику, комментарии и обложки популярных Shorts | [Export-TopShorts.ps1](Export-TopShorts.ps1) | Внешняя папка с топом роликов |
| Скачать закреплённые комментарии и обложки завершённых эфиров | [Export-StreamComments.ps1](Export-StreamComments.ps1) | Архив эфиров вне сайта |
| Обновить каталог исполнений песен | [Update-Performances.ps1](Update-Performances.ps1) | `data/performances.json` |
| Проверить распознавание списков песен через YouTube API | [Test-Performances.ps1](Test-Performances.ps1) | Тестовый каталог исполнений |
| Подобрать кадры для обложек эфиров | [Get-PerformanceCovers.ps1](Get-PerformanceCovers.ps1) | Кандидаты и выбранные обложки |
| Обновить рейтинг и историю ремиксов | [Update-Remixes.ps1](Update-Remixes.ps1) | Данные в `remixes/` |
| Добавить альбомы сигн с мини-игрой | [prepare-signs.ps1](prepare-signs.ps1) | `signs/albums.js` и медиа |
| Импортировать сигны без обработки фруктов мини-игры | [Update-Signs.ps1](Update-Signs.ps1) | Старый вариант обновления альбомов |
| Подготовить анимации маскота | [prepare-mascot.ps1](prepare-mascot.ps1) | Два WebM и при необходимости PNG |

## Shorts

**Export-Shorts.ps1** — выгружает список всех шортсов канала через yt-dlp (без скачивания видео) и обновляет каталог сайта.

```powershell
.\Tools\Export-Shorts.ps1
```

- По умолчанию использует `Tools/yt-dlp.exe` и Firefox.
- Сохраняет `D:\Downloads\shorts-all-<дата-время>.json`; если папки нет, использует `Downloads` профиля пользователя.
- Обновляет `shorts-data.js`: просмотры, порядок и дату; сохраняет прежнюю классификацию, названия и исключения. Новые ролики с явным тегом перевода/кавера или ссылкой на текущий релиз в `site-config.js` добавляются автоматически.
- `-InputPath` — использовать существующую выгрузку без повторного скачивания; `-Preview` — не изменять каталог.
- Неоднозначные ролики остаются на проверке. Для явной классификации: `-Classify 'VIDEO_ID:translation'`, `'VIDEO_ID:cover'`, `'VIDEO_ID:original:Название песни'` или `'VIDEO_ID:exclude'`. Вместо `VIDEO_ID` указать реальный ID.
- `-OutputPath`, `-Browser`, `-YtDlp` переопределяют параметры выгрузки. Подробный топ-15 обновляется отдельно через `Export-TopShorts.ps1`.

**Export-TopShorts.ps1** — выбирает наиболее популярные ролики из существующего `shorts-data.js`, собирает подробную статистику, верхнеуровневые комментарии и обложки.

```powershell
.\Tools\Export-TopShorts.ps1 -YtDlp ".\Tools\yt-dlp.exe" -Browser firefox
```

- По умолчанию 15 роликов; `-Count` меняет количество, `-OutputDirectory` — место сохранения.
- Результат: папка `Downloads\Clubnika-TopShorts-<дата-время>` в профиле Windows, `summary.json`, `summary.csv` и данные каждого ролика.
- Требуется ffmpeg. Изменения на сайте не выполняются автоматически: карусель читает `Shorts/summary.json` и соответствующие обложки.

## Эфиры и исполнения

**Export-StreamComments.ps1** — создаёт внешний архив завершённых эфиров. По умолчанию получает закреплённый комментарий и обложку, не загружает видео или чат.

```powershell
.\Tools\Export-StreamComments.ps1 -Limit 3
.\Tools\Export-StreamComments.ps1
```

- `-RefreshLatest 5` — повторно проверить пять последних эфиров; `-AllComments` — получить все верхнеуровневые комментарии; `-UseCachedInventory` — использовать ранее сохранённый список.
- Результат: `D:\ClubnikaData\streams\comments`, `covers`, `streams-inventory.json`.
- Использует yt-dlp и Firefox; успешно архивированные записи обычно пропускаются.

**Update-Performances.ps1** — извлекает песни и таймкоды из локального архива, сопоставляет их с каталогом `songs.html` и ручными соответствиями `data/performance-aliases.json`.

```powershell
.\Tools\Update-Performances.ps1 -Preview
.\Tools\Update-Performances.ps1
```

- `-Preview` — расчёт без записи. Интернет не нужен.
- Результат: `data/performances.json` и внешний отчёт `D:\ClubnikaData\streams\reports\performances-review.json`.
- Обычный запуск защищён от сокращения существующего каталога; `-AllowPrune` применять только после проверки.

**Test-Performances.ps1** — экспериментальная выборка списков песен из комментариев напрямую через YouTube API. Для регулярного обновления предпочтительнее архив и `Update-Performances.ps1`.

```powershell
.\Tools\Test-Performances.ps1 -Count 5
```

- Требует `YOUTUBE_API_KEY`; вместо количества можно передать `-VideoId`.
- По умолчанию записывает `data/performances-test.json`, а не основной рабочий каталог.

**Get-PerformanceCovers.ps1** — скачивает короткие фрагменты эфиров и извлекает по три кадра-кандидата.

```powershell
.\Tools\Get-PerformanceCovers.ps1 -Archive .\data\performances.json -Browser firefox
```

- По умолчанию вход — `data/performances-test.json`; каталог кандидатов — `Downloads\Clubnika-Performance-Covers` в профиле Windows.
- Требуются yt-dlp и ffmpeg. После просмотра кадров используйте `-Choose 'VIDEO_ID:2'` (подставив реальный 11-символьный ID и номер 1–3) вместе с нужным `-Archive`: выбранный кадр копируется в `img/performances/<id>.webp`.

## Ремиксы

**Update-Remixes.ps1** — сбор ремиксов и обновление статистики авторов, роликов и истории просмотров.

```powershell
.\Tools\Update-Remixes.ps1 -Song new-song -Plan
.\Tools\Update-Remixes.ps1 -Song new-song
.\Tools\Update-Remixes.ps1 -All
```

- `-Plan` — проверить конфигурацию без записи и запросов; `-SkipDownload` — использовать имеющиеся выгрузки; `-SkipChannelScan` — пропустить поиск по каналам.
- Использует yt-dlp, Firefox и YouTube API. Сырые данные: `D:\ClubnikaData\remixes`; сайт: `remixes/<id>/ranking.json`, `history.json` и справочник авторов.
- Подробнее: [README-Remixes.md](README-Remixes.md).

Дополнительный инструмент в корне репозитория: `node update-remix-history.js new-song` — записывает снимок просмотров из уже имеющегося рейтинга; сам не запрашивает YouTube.

## Сигны

**prepare-signs.ps1** — актуальный вариант импорта с поддержкой фруктов мини-игры. Берёт материалы из папок `YYYY-MM-DD`, создаёт оригиналы, превью, постеры и обновляет `signs/albums.js`, сохраняя существующие назначения фруктов по возможности.

```powershell
.\Tools\prepare-signs.ps1
```

- Источник по умолчанию: `D:\Downloads\Telegram Desktop\Сигны`; можно указать `-Source`.
- Требуется ffmpeg. `-RerollFruits` заново распределяет фрукты, использовать только намеренно.

**Update-Signs.ps1** — более ранний вариант импорта из той же папки. Поддерживает фото и видео, но не сохраняет поля фруктов мини-игры при нормализации записей. Для текущего сайта предпочтителен `prepare-signs.ps1`.

## Маскоты

**prepare-mascot.ps1** — делит исходный ролик на две анимации, удаляет цветной фон и создаёт прозрачные WebM.

```powershell
.\Tools\prepare-mascot.ps1 -Source "D:\Downloads\mascot.mp4" -Mascot cossack -First idle -Second greeting
```

- По умолчанию два фрагмента по 5 секунд размером 384×384. Параметры `-Split`, `-Size`, `-KeyColor`, `-Similarity`, `-Blend` настраивают результат.
- Результат: `mascots/<Mascot>/<First>.webm`, `<Second>.webm`; для `idle` создаётся также `idle.png`.
- Требуются ffmpeg и ffprobe; `-Force` разрешает перезапись существующих файлов.

## Общие зависимости

- `Tools/yt-dlp.exe` — локальная утилита доступа к YouTube (метаданные, комментарии, обложки и фрагменты видео).
- `ffmpeg`, `ffprobe` — обработка медиа; должны быть доступны через PATH.
- `YOUTUBE_API_KEY` — для инструментов, использующих YouTube Data API. Ключи и cookies не сохранять в репозитории.
- Перед массовой обработкой проверить параметры и пути. Инструменты не делают commit или push.

При добавлении или изменении инструмента обновлять этот справочник.
