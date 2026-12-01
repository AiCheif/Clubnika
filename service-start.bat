@echo off
chcp 65001 > nul
cd /d "%~dp0"

echo Запуск локального сервера для сайта...
echo Адрес: http://localhost:8000
echo Для остановки закройте это окно или нажмите Ctrl+C.

:: Открываем сайт в браузере по умолчанию через 1 секунду
start "" http://localhost:8000

:: Запускаем встроенный веб-сервер Python
python -m http.server 8000
pause