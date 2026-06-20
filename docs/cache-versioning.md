# Cache and version updates

The Flask application exposes `GET /version.json`. The browser requests it without cache on startup and every five minutes. When the version changes, the user receives a non-blocking update notice. Reloading is always their choice.

There is no service worker or PWA cache in this project. Do not add one just for version checks.

## Generate a version during deployment

Run this after `git pull` and before restarting the application:

```bash
cd /var/www/messenger
.venv/bin/python scripts/generate_version.py
sudo systemctl restart messenger
```

The script uses the existing `version` value from `version.json`, the short Git commit hash and the current UTC build time. To set a release version explicitly:

```bash
APP_VERSION=1.0.3 .venv/bin/python scripts/generate_version.py
```

## Nginx cache headers

The application also sets cache headers, but keep the following Nginx rules in the server block for `messenger.glebweb.ru` so a proxy cannot serve stale application files:

```nginx
location = /version.json {
    proxy_pass http://127.0.0.1:5000;
    add_header Cache-Control "no-store, no-cache, must-revalidate" always;
    expires -1;
}

location = / {
    proxy_pass http://127.0.0.1:5000;
    add_header Cache-Control "no-cache, must-revalidate" always;
}

location ~ ^/static/(app\.js|styles\.css|version-check\.js)$ {
    proxy_pass http://127.0.0.1:5000;
    add_header Cache-Control "no-cache, must-revalidate" always;
}

# Use this only for files with content hashes in their names.
location /assets/ {
    add_header Cache-Control "public, max-age=31536000, immutable";
}
```

The current project does not use hashed JS/CSS names, so its application shell is deliberately revalidated instead of cached for a year.
