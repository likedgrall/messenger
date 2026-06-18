# Project Memory

Краткая памятка по текущему состоянию проекта.

## Стек и запуск
- Flask app: `app.py`.
- Frontend: `templates/index.html`, `static/app.js`, `static/styles.css`.
- SQLite DB: `instance/messenger.sqlite3`.
- Не редактировать `.deps/*`: это локальные зависимости.
- Проверка JS: `node --check static/app.js`.
- Проверка Python: `python -c "import ast, pathlib; ast.parse(pathlib.Path('app.py').read_text(encoding='utf-8'))"`.

## База данных
- `users`: id, username_hash, username_lookup, password_hash, public_key_json, encrypted_private_key_json, encrypted_profile_json, public_profile_json, created_at, last_seen.
- `conversations`: direct-чаты.
- `conversation_participants`: участники чатов.
- `messages`: sender/recipient ids, единый зашифрованный `box_json`, created_at, read_at.
- `files`: одна строка на один отправленный файл; содержит связь с сообщением/чатом, имя файла ciphertext на диске, IV и зашифрованный размер.
- `message_reactions`: одна реакция пользователя на сообщение, `PRIMARY KEY(message_id, user_id)`.
- `conversation_pins`: закрепы сообщений. `scope`: `all` или `self`, `owner_id` для личных закрепов.
- `auth_sessions`: сохраненные сессии входа.
- Сервер хранит содержимое сообщений, файлов, голосовых и полного профиля в зашифрованных JSON-box на клиенте. Метаданные и пользовательская публичная проекция профиля `public_profile_json` видны серверу.

## API
- Auth/profile: `/api/register`, `/api/login`, `/api/session`, `/api/logout`, `/api/profile`.
- Users: `/api/users/lookup`, `/api/users/search`.
- Conversations: `POST /api/conversations/direct`.
- Messages: `/api/messages`, `/api/messages/send`, `/api/messages/<id>/edit`, `DELETE /api/messages/<id>`, `/api/messages/read`.
- Files: `POST /api/files/send`, `GET /api/files/<id>`.
- Reactions: `POST /api/messages/<id>/reaction`.
- Pins: `POST /api/messages/<id>/pin`, `DELETE /api/pins/<pin_id>`.

## Криптография
- Пароль -> `authSecret` SHA-256 для входа.
- Приватный ключ пользователя зашифрован паролем через PBKDF2-SHA256/AES-GCM.
- Схема сообщений: один `box_json` на сообщение.
- Ключ чата выводится на клиенте через ECDH P-256: приватный ключ текущего пользователя + публичный ключ собеседника.
- Затем ECDH-секрет проходит через HKDF-SHA256 с `conversation_id` в `info`, чтобы получить AES-GCM ключ именно этого чата.
- Ключи чатов кешируются только в памяти текущей вкладки: `state.chatKeys`. В базу, localStorage и sessionStorage они не записываются.
- В payload шифруются текст, метаданные обычных файлов, голосовые WAV dataUrl, reply preview, sender/recipient names/avatar.
- Обычные вложения шифруются отдельно тем же ключом чата с собственным случайным AES-GCM IV и AAD `file:<conversation_id>:<file_id>`.
- Ciphertext обычных вложений хранится в `instance/uploads/<file_id>.bin`; в `messages.box_json` остаются только зашифрованные метаданные файла и `file.id`.

## Frontend State
- `state`: token, userId, username, keys, profile, activeChatId, chats Map, messages, pins.
- В `chat.conversationId` хранится id direct-чата, нужен для вывода ключа чата.
- `state.chatKeys`: кеш `CryptoKey` по conversation/public-key на время текущей сессии вкладки; очищается при регистрации, входе, выходе и ошибке восстановления сессии.
- `state.fileData`: кеш расшифрованных Data URL файлов только в памяти текущей вкладки.
- `readReceiptStates`: липкое состояние галочек прочтения, чтобы не моргали.
- `draftFiles`: черновик файлов перед отправкой.
- `pendingPinMessage`, `pendingDeleteMessage`, `replyingMessage`, `editingMessage`.

## Основные UI-фичи
- Темная тема.
- Поиск пользователей с 2 символов по `username_lookup`.
- Чаты слева, активная переписка справа.
- Сообщения компактные по ширине, с градиентом и хвостиком через `.bubble::before/::after`.
- Reply: пункт `Ответить`, плашка над composer, replyTo шифруется в payload.
- Edit: только свои текстовые сообщения, меняются на месте, с подписью `изменено`.
- Delete: модальное окно подтверждения в стиле Telegram.
- Read receipts: одна/две CSS-галочки, двойная анимируется только при переходе sent -> read.
- Toast: сверху по центру чата; служебные `Шифрую...` не показываются.
- Reactions: верхняя плашка в context menu с сердцем, лайком, дизлайком, огнем и удивлением. Реакция рендерится на bubble вместе с мини-аватаркой автора. Повторный клик по своей текущей реакции снимает ее.

## Вложения и голосовые
- Лимит файла: 5 MB (`MAX_FILE_BYTES`).
- Скрепка добавляет файлы в черновик, не отправляет сразу.
- Можно удалить файл из черновика.
- Текст composer становится подписью к первому файлу.
- Изображения рендерятся как превью, открываются fullscreen viewer.
- Остальные файлы рендерятся file-card.
- Каждый отправленный обычный файл хранится отдельным ciphertext-файлом в `instance/uploads` и отдельной строкой таблицы `files`.
- Голосовые пишутся через WebAudio в WAV; UI с play-кнопкой и waveform.

## Закрепы
- Контекстное меню динамически показывает `Закрепить` или `Открепить`.
- Повторно закрепить то же сообщение нельзя; сервер возвращает existing pin.
- При закреплении открывается модалка выбора: `для всех` или `только для себя`.
- Если закреп один: в верхней pinned panel справа крестик удаления.
- Если закрепов больше одного: справа кнопка списка `<i class="fa-solid fa-list"></i>`.
- В списке закрепов у каждого закрепа есть свой крестик удаления.
- Верхняя pinned panel показывает последний закреп, счетчик, сегментные полоски максимум 4.
- Сегменты анимируются только при увеличении числа закрепов, чтобы не моргали на polling.
- `scope=all` создает центральную системную плашку в ленте по времени `pin.created_at`; она кликабельна и прыгает к сообщению.

## Проверки после изменений
- После правок `static/app.js`: `node --check static/app.js`.
- После правок `app.py`: Python AST-команда выше.
- После изменения схемы SQLite: перезапустить Flask, чтобы `init_db()` применил миграции.
