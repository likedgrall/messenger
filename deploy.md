# Deploy.md — размещение messenger.glebweb.ru на сервере

Инструкция для деплоя проекта из репозитория:

```text
https://github.com/likedgrall/messenger
```

Домен:

```text
messenger.glebweb.ru
```

Текущую локальную базу данных переносить на сервер не нужно. На сервере приложение само создаст новую пустую SQLite-базу в `instance/messenger.sqlite3` при первом запуске.

## 1. Что нужно на сервере

Рекомендуемый минимальный стек:

- Ubuntu 22.04/24.04.
- Python 3.11+.
- Nginx как reverse proxy.
- HTTPS через Certbot.
- Один процесс приложения, потому что Socket.IO-комнаты, presence и часть runtime-состояния находятся в памяти процесса.

Установить пакеты:

```bash
sudo apt update
sudo apt install -y python3 python3-venv git nginx certbot python3-certbot-nginx
```

## 2. DNS

В панели DNS для `glebweb.ru` создай запись:

```text
Тип: A
Имя: messenger
Значение: IP_ТВОЕГО_СЕРВЕРА
TTL: auto / 300
```

Если используешь IPv6, дополнительно можно добавить `AAAA`.

Проверка:

```bash
dig messenger.glebweb.ru
```

## 3. Загрузка проекта

```bash
sudo mkdir -p /var/www
sudo chown -R $USER:$USER /var/www
git clone https://github.com/likedgrall/messenger.git /var/www/messenger
cd /var/www/messenger
```

Если проект уже был склонирован:

```bash
cd /var/www/messenger
git pull
```

## 4. Виртуальное окружение и зависимости

```bash
cd /var/www/messenger
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt simple-websocket
```

`simple-websocket` нужен для нормальной работы WebSocket в текущем режиме `Flask-SocketIO(async_mode="threading")`.

## 5. Папка instance

Создай рабочую папку для SQLite и загруженных файлов:

```bash
cd /var/www/messenger
mkdir -p instance/uploads
chmod 750 instance instance/uploads
```

Не копируй локальные файлы:

```text
instance/messenger.sqlite3
instance/uploads/*
```

На сервере будет новая чистая база. После первого запуска появятся:

```text
instance/messenger.sqlite3
instance/uploads/
```

## 6. Production-запуск

В текущем `app.py` блок `if __name__ == "__main__"` запускает приложение с `debug=True`, поэтому для сервера лучше запускать импортированное приложение отдельным production-runner.

Создай файл на сервере:

```bash
cat > /var/www/messenger/run_prod.py <<'PY'
from app import app, socketio

if __name__ == "__main__":
    socketio.run(
        app,
        host="127.0.0.1",
        port=5000,
        debug=False,
        allow_unsafe_werkzeug=True,
    )
PY
```

Проверка ручного запуска:

```bash
cd /var/www/messenger
.venv/bin/python run_prod.py
```

В другом терминале:

```bash
curl -I http://127.0.0.1:5000
```

После проверки останови процесс `Ctrl+C`.

## 7. systemd service

Создай сервис:

```bash
sudo nano /etc/systemd/system/messenger.service
```

Содержимое:

```ini
[Unit]
Description=Private Messenger Flask-SocketIO
After=network.target

[Service]
User=www-data
Group=www-data
WorkingDirectory=/var/www/messenger
Environment=PYTHONUNBUFFERED=1
ExecStart=/var/www/messenger/.venv/bin/python /var/www/messenger/run_prod.py
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
```

Перед стартом отдай права пользователю `www-data`:

```bash
sudo chown -R www-data:www-data /var/www/messenger
sudo chmod -R u+rwX,g-rwx,o-rwx /var/www/messenger/instance
```

Запуск:

```bash
sudo systemctl daemon-reload
sudo systemctl enable messenger
sudo systemctl start messenger
sudo systemctl status messenger
```

Логи:

```bash
sudo journalctl -u messenger -f
```

## 8. Nginx

Создай конфиг:

```bash
sudo nano /etc/nginx/sites-available/messenger.glebweb.ru
```

Содержимое:

```nginx
server {
    listen 80;
    server_name messenger.glebweb.ru;

    client_max_body_size 32m;

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_http_version 1.1;

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_read_timeout 3600s;
        proxy_send_timeout 3600s;
        proxy_buffering off;
    }
}
```

Активировать:

```bash
sudo ln -s /etc/nginx/sites-available/messenger.glebweb.ru /etc/nginx/sites-enabled/messenger.glebweb.ru
sudo nginx -t
sudo systemctl reload nginx
```

`client_max_body_size 32m` нужен, потому что в проекте лимит файла около 25 МБ.

## 9. HTTPS

```bash
sudo certbot --nginx -d messenger.glebweb.ru
```

Проверка автообновления:

```bash
sudo certbot renew --dry-run
```

После HTTPS открой:

```text
https://messenger.glebweb.ru
```

Для микрофона, WebCrypto и безопасной работы клиента HTTPS обязателен.

## 10. Проверка после деплоя

Проверь:

- Страница открывается по `https://messenger.glebweb.ru`.
- Регистрация создает нового пользователя.
- В `instance/messenger.sqlite3` появилась новая база.
- Можно войти после перезагрузки страницы.
- WebSocket подключается без ошибок в DevTools.
- Сообщения приходят без ручного обновления.
- Картинки/видео до 25 МБ отправляются.
- В `instance/uploads` появляются зашифрованные файлы.

Команды диагностики:

```bash
sudo systemctl status messenger
sudo journalctl -u messenger -n 100 --no-pager
sudo nginx -t
sudo tail -n 100 /var/log/nginx/error.log
```

## 11. Обновление проекта

```bash
cd /var/www/messenger
sudo -u www-data git pull
sudo systemctl restart messenger
```

Если менялись зависимости:

```bash
cd /var/www/messenger
sudo -u www-data .venv/bin/pip install -r requirements.txt simple-websocket
sudo systemctl restart messenger
```

Если менялась схема SQLite, достаточно перезапустить приложение: `init_db()` выполняется при импорте `app.py` и применяет `CREATE TABLE IF NOT EXISTS` / миграции.

## 12. Бэкапы на сервере

Локальную базу переносить не нужно, но после запуска production нужно бэкапить серверные данные:

```text
/var/www/messenger/instance/messenger.sqlite3
/var/www/messenger/instance/uploads/
```

Пример простого бэкапа:

```bash
sudo mkdir -p /var/backups/messenger
sudo tar -czf /var/backups/messenger/messenger-$(date +%F-%H%M).tar.gz \
  -C /var/www/messenger instance
```

## 13. Важные замечания

- Не запускай несколько процессов приложения без отдельного message queue для Socket.IO: presence, typing и socket rooms сейчас живут в памяти одного процесса.
- SQLite подходит для небольшого личного проекта. Если пользователей станет много, лучше перейти на PostgreSQL.
- Нельзя хранить production-БД в git.
- Папку `instance/` лучше добавить в `.gitignore`, если ее там еще нет.
- Для стабильного production в будущем лучше убрать `allow_unsafe_werkzeug=True` и перейти на полноценный WSGI/Socket.IO backend, например eventlet/gevent, но это потребует небольшой правки `app.py` и зависимостей.
