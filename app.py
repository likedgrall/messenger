from __future__ import annotations

import base64
import binascii
import hashlib
import json
import secrets
import sqlite3
import time
from pathlib import Path
from threading import Lock

from flask import Flask, jsonify, render_template, request, send_from_directory
from flask_socketio import SocketIO, disconnect, emit, join_room, leave_room
from werkzeug.security import check_password_hash, generate_password_hash


ROOT = Path(__file__).resolve().parent
INSTANCE = ROOT / "instance"
DB_PATH = INSTANCE / "messenger.sqlite3"
FILES_DIR = INSTANCE / "uploads"
ONLINE_WINDOW_SECONDS = 90
MAX_ENCRYPTED_FILE_BYTES = 25 * 1024 * 1024 + 64

app = Flask(__name__)
socketio = SocketIO(app, cors_allowed_origins="*", async_mode="threading")
sessions: dict[str, str] = {}
socket_users: dict[str, str] = {}
db_lock = Lock()


def b64url_sha256(value: str) -> str:
    digest = hashlib.sha256(value.encode("utf-8")).digest()
    return base64.urlsafe_b64encode(digest).decode("ascii").rstrip("=")


def username_key(username: str) -> str:
    return b64url_sha256(username.strip().lower())


def username_lookup_value(username: str) -> str:
    return username.strip().lower()


def now() -> int:
    return int(time.time())


@app.after_request
def apply_cache_headers(response):
    """Keep the application shell fresh without disabling cache for media files."""
    if request.path == "/version.json":
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    elif request.path in {"/", "/static/app.js", "/static/styles.css", "/static/version-check.js"}:
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    return response


def json_dump(value) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def json_load(value: str):
    return json.loads(value)


def public_profile_payload(value: str | None) -> dict:
    if not value:
        return {}
    try:
        payload = json_load(value)
    except (TypeError, ValueError, json.JSONDecodeError):
        return {}
    return payload if isinstance(payload, dict) else {}


def safe_file_id(value: str) -> bool:
    return bool(value) and len(value) <= 100 and all(char.isalnum() or char in "-_" for char in value)


def cleanup_stale_file_uploads(db: sqlite3.Connection) -> None:
    cutoff = now() - 6 * 60 * 60
    stale = db.execute(
        "SELECT temp_name FROM file_uploads WHERE created_at < ?",
        (cutoff,),
    ).fetchall()
    db.execute("DELETE FROM file_uploads WHERE created_at < ?", (cutoff,))
    for upload in stale:
        (FILES_DIR / upload["temp_name"]).unlink(missing_ok=True)


def connect() -> sqlite3.Connection:
    INSTANCE.mkdir(exist_ok=True)
    FILES_DIR.mkdir(exist_ok=True)
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


def init_db() -> None:
    with connect() as db:
        db.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                username_hash TEXT NOT NULL UNIQUE,
                username_lookup TEXT,
                password_hash TEXT NOT NULL,
                public_key_json TEXT NOT NULL,
                encrypted_private_key_json TEXT NOT NULL,
                encrypted_profile_json TEXT NOT NULL,
                public_profile_json TEXT NOT NULL DEFAULT '{}',
                created_at INTEGER NOT NULL,
                last_seen INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                type TEXT NOT NULL DEFAULT 'direct',
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS conversation_participants (
                conversation_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                joined_at INTEGER NOT NULL,
                PRIMARY KEY (conversation_id, user_id),
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_conversation_participants_user
                ON conversation_participants(user_id);

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                sender_id TEXT NOT NULL,
                recipient_id TEXT NOT NULL,
                box_json TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                read_at INTEGER,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
                FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
                ON messages(conversation_id, created_at);

            CREATE INDEX IF NOT EXISTS idx_messages_sender
                ON messages(sender_id);

            CREATE INDEX IF NOT EXISTS idx_messages_recipient
                ON messages(recipient_id);

            CREATE TABLE IF NOT EXISTS files (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                message_id TEXT NOT NULL UNIQUE,
                storage_name TEXT NOT NULL UNIQUE,
                iv TEXT NOT NULL,
                encrypted_size INTEGER NOT NULL,
                created_at INTEGER NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
                FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_files_conversation
                ON files(conversation_id, created_at);

            CREATE TABLE IF NOT EXISTS file_uploads (
                id TEXT PRIMARY KEY,
                file_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                conversation_id TEXT NOT NULL,
                recipient_id TEXT NOT NULL,
                message_box_json TEXT NOT NULL,
                file_iv TEXT NOT NULL,
                storage_name TEXT NOT NULL UNIQUE,
                temp_name TEXT NOT NULL UNIQUE,
                encrypted_size INTEGER NOT NULL,
                received_size INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_file_uploads_user
                ON file_uploads(user_id, created_at);

            CREATE TABLE IF NOT EXISTS message_reactions (
                message_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                reaction TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                PRIMARY KEY (message_id, user_id),
                FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_message_reactions_message
                ON message_reactions(message_id);

            CREATE TABLE IF NOT EXISTS message_voice_listens (
                message_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                listened_at INTEGER NOT NULL,
                PRIMARY KEY (message_id, user_id),
                FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_message_voice_listens_message
                ON message_voice_listens(message_id);

            CREATE TABLE IF NOT EXISTS message_hides (
                message_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                hidden_at INTEGER NOT NULL,
                PRIMARY KEY (message_id, user_id),
                FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_message_hides_user
                ON message_hides(user_id);

            CREATE TABLE IF NOT EXISTS conversation_pins (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                message_id TEXT NOT NULL,
                pinned_by TEXT NOT NULL,
                scope TEXT NOT NULL CHECK (scope IN ('all', 'self')),
                owner_id TEXT,
                created_at INTEGER NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
                FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
                FOREIGN KEY (pinned_by) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_conversation_pins_visible
                ON conversation_pins(conversation_id, scope, owner_id);

            CREATE TABLE IF NOT EXISTS conversation_settings (
                conversation_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                hidden_at INTEGER,
                pinned_at INTEGER,
                muted_at INTEGER,
                PRIMARY KEY (conversation_id, user_id),
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_conversation_settings_user
                ON conversation_settings(user_id, pinned_at, hidden_at, muted_at);

            CREATE TABLE IF NOT EXISTS auth_sessions (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_auth_sessions_user
                ON auth_sessions(user_id);
            """
        )
        columns = {row["name"] for row in db.execute("PRAGMA table_info(users)").fetchall()}
        if "last_seen" not in columns:
            db.execute("ALTER TABLE users ADD COLUMN last_seen INTEGER NOT NULL DEFAULT 0")
            db.execute("UPDATE users SET last_seen = created_at WHERE last_seen = 0")
        if "username_lookup" not in columns:
            db.execute("ALTER TABLE users ADD COLUMN username_lookup TEXT")
        if "public_profile_json" not in columns:
            db.execute("ALTER TABLE users ADD COLUMN public_profile_json TEXT NOT NULL DEFAULT '{}'")
        db.execute("CREATE INDEX IF NOT EXISTS idx_users_username_lookup ON users(username_lookup)")
        message_columns = {row["name"] for row in db.execute("PRAGMA table_info(messages)").fetchall()}
        if "read_at" not in message_columns:
            db.execute("ALTER TABLE messages ADD COLUMN read_at INTEGER")
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages(conversation_id, created_at)"
        )
        db.execute("CREATE INDEX IF NOT EXISTS idx_messages_sender ON messages(sender_id)")
        db.execute("CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_id)")
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS message_hides (
                message_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                hidden_at INTEGER NOT NULL,
                PRIMARY KEY (message_id, user_id),
                FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )
        db.execute("CREATE INDEX IF NOT EXISTS idx_message_hides_user ON message_hides(user_id)")
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS file_uploads (
                id TEXT PRIMARY KEY,
                file_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                conversation_id TEXT NOT NULL,
                recipient_id TEXT NOT NULL,
                message_box_json TEXT NOT NULL,
                file_iv TEXT NOT NULL,
                storage_name TEXT NOT NULL UNIQUE,
                temp_name TEXT NOT NULL UNIQUE,
                encrypted_size INTEGER NOT NULL,
                received_size INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY (recipient_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )
        db.execute("CREATE INDEX IF NOT EXISTS idx_file_uploads_user ON file_uploads(user_id, created_at)")
        db.execute(
            """
            CREATE TABLE IF NOT EXISTS conversation_settings (
                conversation_id TEXT NOT NULL,
                user_id TEXT NOT NULL,
                hidden_at INTEGER,
                pinned_at INTEGER,
                muted_at INTEGER,
                PRIMARY KEY (conversation_id, user_id),
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            )
            """
        )
        conversation_settings_columns = {
            row["name"] for row in db.execute("PRAGMA table_info(conversation_settings)").fetchall()
        }
        if "muted_at" not in conversation_settings_columns:
            db.execute("ALTER TABLE conversation_settings ADD COLUMN muted_at INTEGER")
        db.execute(
            "CREATE INDEX IF NOT EXISTS idx_conversation_settings_user "
            "ON conversation_settings(user_id, pinned_at, hidden_at, muted_at)"
        )


init_db()


def require_json(*fields: str) -> dict:
    body = request.get_json(silent=True) or {}
    missing = [field for field in fields if not body.get(field)]
    if missing:
        return {"error": f"Missing fields: {', '.join(missing)}"}, 400
    return body


def user_id_from_token(token: str | None, *, touch: bool = True) -> str | None:
    if not token:
        return None
    if token in sessions:
        user_id = sessions[token]
        if touch and touch_user(user_id):
            broadcast_presence(user_id)
        return user_id

    with connect() as db:
        session = db.execute(
            "SELECT user_id FROM auth_sessions WHERE token_hash = ?",
            (b64url_sha256(token),),
        ).fetchone()
    if not session:
        return None
    sessions[token] = session["user_id"]
    if touch and touch_user(session["user_id"]):
        broadcast_presence(session["user_id"])
    return session["user_id"]


def current_user_id() -> str | None:
    header = request.headers.get("Authorization", "")
    if not header.startswith("Bearer "):
        return None
    return user_id_from_token(header.removeprefix("Bearer ").strip())


def require_user() -> tuple[str | None, tuple | None]:
    user_id = current_user_id()
    if not user_id:
        return None, (jsonify({"error": "Unauthorized"}), 401)
    return user_id, None


def find_direct_conversation(db: sqlite3.Connection, user_a: str, user_b: str) -> str | None:
    row = db.execute(
        """
        SELECT c.id
        FROM conversations c
        JOIN conversation_participants p1 ON p1.conversation_id = c.id AND p1.user_id = ?
        JOIN conversation_participants p2 ON p2.conversation_id = c.id AND p2.user_id = ?
        WHERE c.type = 'direct'
          AND (
            SELECT COUNT(*)
            FROM conversation_participants cp
            WHERE cp.conversation_id = c.id
          ) = 2
        LIMIT 1
        """,
        (user_a, user_b),
    ).fetchone()
    return row["id"] if row else None


def get_or_create_direct_conversation(db: sqlite3.Connection, user_a: str, user_b: str) -> str:
    existing_id = find_direct_conversation(db, user_a, user_b)
    if existing_id:
        return existing_id

    created_at = now()
    conversation_id = secrets.token_urlsafe(18)
    db.execute(
        "INSERT INTO conversations (id, type, created_at, updated_at) VALUES (?, 'direct', ?, ?)",
        (conversation_id, created_at, created_at),
    )
    db.executemany(
        "INSERT INTO conversation_participants (conversation_id, user_id, joined_at) VALUES (?, ?, ?)",
        [(conversation_id, user_a, created_at), (conversation_id, user_b, created_at)],
    )
    return conversation_id


def create_session(user_id: str) -> str:
    token = secrets.token_urlsafe(32)
    sessions[token] = user_id
    with db_lock, connect() as db:
        timestamp = now()
        db.execute(
            "INSERT INTO auth_sessions (token_hash, user_id, created_at) VALUES (?, ?, ?)",
            (b64url_sha256(token), user_id, timestamp),
        )
        db.execute("UPDATE users SET last_seen = ? WHERE id = ?", (timestamp, user_id))
    return token


def touch_user(user_id: str) -> bool:
    timestamp = now()
    with db_lock, connect() as db:
        current = db.execute("SELECT last_seen FROM users WHERE id = ?", (user_id,)).fetchone()
        if current and timestamp - current["last_seen"] >= 15:
            db.execute("UPDATE users SET last_seen = ? WHERE id = ?", (timestamp, user_id))
            return True
    return False


def presence_payload(last_seen: int | None) -> dict:
    seen = int(last_seen or 0)
    return {"last_seen": seen, "online": seen > 0 and now() - seen <= ONLINE_WINDOW_SECONDS}


def visible_presence_payload(last_seen: int | None, public_profile: dict) -> dict:
    privacy = public_profile.get("privacy") if isinstance(public_profile, dict) else {}
    if isinstance(privacy, dict) and privacy.get("hideOnline"):
        return {"last_seen": 0, "online": False}
    payload = presence_payload(last_seen)
    if isinstance(privacy, dict) and privacy.get("hideLastSeen"):
        payload["last_seen"] = 0
    return payload


def user_public_profile(db: sqlite3.Connection, user_id: str) -> dict:
    user = db.execute("SELECT public_profile_json FROM users WHERE id = ?", (user_id,)).fetchone()
    return public_profile_payload(user["public_profile_json"]) if user else {}


def conversation_participant_ids(db: sqlite3.Connection, conversation_id: str) -> list[str]:
    rows = db.execute(
        "SELECT user_id FROM conversation_participants WHERE conversation_id = ?",
        (conversation_id,),
    ).fetchall()
    return [row["user_id"] for row in rows]


def direct_peer_id(db: sqlite3.Connection, conversation_id: str, user_id: str) -> str | None:
    peer = db.execute(
        """
        SELECT peer.user_id
        FROM conversation_participants own
        JOIN conversation_participants peer
          ON peer.conversation_id = own.conversation_id
         AND peer.user_id != own.user_id
        WHERE own.conversation_id = ?
          AND own.user_id = ?
        LIMIT 1
        """,
        (conversation_id, user_id),
    ).fetchone()
    return peer["user_id"] if peer else None


def participant_message_payload(db: sqlite3.Connection, message_id: str, viewer_id: str) -> dict | None:
    message = db.execute(
        """
        SELECT
            m.id,
            m.conversation_id,
            m.sender_id,
            m.recipient_id,
            m.box_json,
            m.created_at,
            m.read_at,
            peer.public_key_json AS peer_public_key_json,
            peer.public_profile_json AS peer_public_profile_json,
            peer.last_seen AS peer_last_seen
        FROM messages m
        JOIN conversation_participants own
            ON own.conversation_id = m.conversation_id
           AND own.user_id = ?
        JOIN users peer
            ON peer.id = CASE
                WHEN m.sender_id = ? THEN m.recipient_id
                ELSE m.sender_id
            END
        WHERE m.id = ?
        LIMIT 1
        """,
        (viewer_id, viewer_id, message_id),
    ).fetchone()
    if not message:
        return None

    reaction_rows = db.execute(
        """
        SELECT user_id, reaction, created_at
        FROM message_reactions
        WHERE message_id = ?
        ORDER BY created_at ASC
        """,
        (message_id,),
    ).fetchall()
    voice_rows = db.execute(
        "SELECT user_id FROM message_voice_listens WHERE message_id = ?",
        (message_id,),
    ).fetchall()
    voice_listens = {row["user_id"] for row in voice_rows}
    outgoing = message["sender_id"] == viewer_id
    peer_id = message["recipient_id"] if outgoing else message["sender_id"]
    peer_public_profile = public_profile_payload(message["peer_public_profile_json"])
    return {
        "id": message["id"],
        "conversation_id": message["conversation_id"],
        "direction": "out" if outgoing else "in",
        "peer_id": peer_id,
        "peer_public_key": json_load(message["peer_public_key_json"]),
        "peer_public_profile": peer_public_profile,
        "peer_presence": visible_presence_payload(message["peer_last_seen"], peer_public_profile),
        "box": json_load(message["box_json"]),
        "encryption": "chat-v2",
        "created_at": message["created_at"],
        "read_at": message["read_at"],
        "reactions": [
            {
                "user_id": reaction["user_id"],
                "reaction": reaction["reaction"],
                "created_at": reaction["created_at"],
            }
            for reaction in reaction_rows
        ],
        "voice_listened_by_me": viewer_id in voice_listens,
        "voice_listened_by_peer": peer_id in voice_listens,
    }


def emit_message_event(event: str, message_id: str) -> None:
    with connect() as db:
        message = db.execute(
            "SELECT conversation_id FROM messages WHERE id = ?",
            (message_id,),
        ).fetchone()
        if not message:
            return
        for user_id in conversation_participant_ids(db, message["conversation_id"]):
            payload = participant_message_payload(db, message_id, user_id)
            if payload:
                socketio.emit(event, {"message": payload}, room=f"user:{user_id}")


def emit_conversation_event(event: str, conversation_id: str, payload_for_user) -> None:
    with connect() as db:
        for user_id in conversation_participant_ids(db, conversation_id):
            payload = payload_for_user(db, user_id)
            if payload:
                socketio.emit(event, payload, room=f"user:{user_id}")


def user_conversation_peers(db: sqlite3.Connection, user_id: str) -> list[str]:
    rows = db.execute(
        """
        SELECT DISTINCT peer.user_id
        FROM conversation_participants own
        JOIN conversation_participants peer
          ON peer.conversation_id = own.conversation_id
         AND peer.user_id != own.user_id
        WHERE own.user_id = ?
        """,
        (user_id,),
    ).fetchall()
    return [row["user_id"] for row in rows]


def broadcast_presence(user_id: str, *, online: bool | None = None) -> None:
    with connect() as db:
        user = db.execute(
            "SELECT last_seen, public_profile_json FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
        if not user:
            return
        public_profile = public_profile_payload(user["public_profile_json"])
        presence = visible_presence_payload(user["last_seen"], public_profile)
        if online is not None and not presence.get("last_seen"):
            presence["online"] = False
        elif online is not None:
            presence["online"] = online
        payload = {
            "user_id": user_id,
            "public_profile": public_profile,
            "presence": presence,
        }
        for peer_id in user_conversation_peers(db, user_id):
            socketio.emit("chat:presence_changed", payload, room=f"user:{peer_id}")


def user_payload(user: sqlite3.Row) -> dict:
    return {
        "user_id": user["id"],
        "public_key": json_load(user["public_key_json"]),
        "encrypted_private_key": json_load(user["encrypted_private_key_json"]),
        "encrypted_profile": json_load(user["encrypted_profile_json"]),
    }


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/version.json")
def version_file():
    return send_from_directory(ROOT, "version.json", mimetype="application/json")


@socketio.on("connect")
def socket_connect(auth=None):
    token = (auth or {}).get("token") if isinstance(auth, dict) else None
    user_id = user_id_from_token(token)
    if not user_id:
        return False
    socket_users[request.sid] = user_id
    join_room(f"user:{user_id}")
    with connect() as db:
        rows = db.execute(
            "SELECT conversation_id FROM conversation_participants WHERE user_id = ?",
            (user_id,),
        ).fetchall()
    for row in rows:
        join_room(f"conversation:{row['conversation_id']}")
    broadcast_presence(user_id, online=True)


@socketio.on("disconnect")
def socket_disconnect():
    user_id = socket_users.pop(request.sid, None)
    if not user_id:
        return
    leave_room(f"user:{user_id}")
    if user_id in socket_users.values():
        return
    broadcast_presence(user_id, online=False)


@socketio.on("chat:typing_started")
def socket_typing_started(data=None):
    user_id = socket_users.get(request.sid)
    if not user_id:
        disconnect()
        return
    conversation_id = (data or {}).get("conversation_id") if isinstance(data, dict) else None
    if not conversation_id:
        return
    with connect() as db:
        peer_id = direct_peer_id(db, conversation_id, user_id)
    if not peer_id:
        return
    emit(
        "chat:typing_started",
        {"conversation_id": conversation_id, "user_id": user_id},
        room=f"user:{peer_id}",
    )


@socketio.on("chat:typing_stopped")
def socket_typing_stopped(data=None):
    user_id = socket_users.get(request.sid)
    if not user_id:
        disconnect()
        return
    conversation_id = (data or {}).get("conversation_id") if isinstance(data, dict) else None
    if not conversation_id:
        return
    with connect() as db:
        peer_id = direct_peer_id(db, conversation_id, user_id)
    if not peer_id:
        return
    emit(
        "chat:typing_stopped",
        {"conversation_id": conversation_id, "user_id": user_id},
        room=f"user:{peer_id}",
    )


@app.post("/api/register")
def register():
    body = require_json(
        "username",
        "auth_secret",
        "public_key",
        "encrypted_private_key",
        "encrypted_profile",
    )
    if isinstance(body, tuple):
        return body

    user_id = secrets.token_urlsafe(18)
    try:
        with db_lock, connect() as db:
            db.execute(
                """
                INSERT INTO users (
                    id,
                    username_hash,
                    username_lookup,
                    password_hash,
                    public_key_json,
                    encrypted_private_key_json,
                    encrypted_profile_json,
                    public_profile_json,
                    created_at,
                    last_seen
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    username_key(body["username"]),
                    username_lookup_value(body["username"]),
                    generate_password_hash(body["auth_secret"], method="scrypt"),
                    json_dump(body["public_key"]),
                    json_dump(body["encrypted_private_key"]),
                    json_dump(body["encrypted_profile"]),
                    json_dump(body.get("public_profile") or {}),
                    now(),
                    now(),
                ),
            )
    except sqlite3.IntegrityError:
        return jsonify({"error": "Username already exists"}), 409

    token = create_session(user_id)
    return jsonify({"token": token, "user_id": user_id})


@app.post("/api/login")
def login():
    body = require_json("username", "auth_secret")
    if isinstance(body, tuple):
        return body

    with connect() as db:
        user = db.execute(
            "SELECT * FROM users WHERE username_hash = ?",
            (username_key(body["username"]),),
        ).fetchone()

    if not user:
        return jsonify({"error": "Invalid username or password"}), 401
    if not check_password_hash(user["password_hash"], body["auth_secret"]):
        return jsonify({"error": "Invalid username or password"}), 401

    lookup_value = username_lookup_value(body["username"])
    with db_lock, connect() as db:
        db.execute("UPDATE users SET username_lookup = ? WHERE id = ?", (lookup_value, user["id"]))

    token = create_session(user["id"])
    return jsonify({"token": token, **user_payload(user)})


@app.get("/api/session")
def session():
    user_id, error = require_user()
    if error:
        return error

    with connect() as db:
        user = db.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user:
        return jsonify({"error": "Session user not found"}), 401
    return jsonify(user_payload(user))


@app.post("/api/logout")
def logout():
    header = request.headers.get("Authorization", "")
    if header.startswith("Bearer "):
        token = header.removeprefix("Bearer ").strip()
        sessions.pop(token, None)
        with db_lock, connect() as db:
            db.execute("DELETE FROM auth_sessions WHERE token_hash = ?", (b64url_sha256(token),))
    return jsonify({"ok": True})


@app.post("/api/users/lookup")
def lookup_user():
    _user_id, error = require_user()
    if error:
        return error
    body = require_json("username")
    if isinstance(body, tuple):
        return body

    lookup_value = username_lookup_value(body["username"])
    with db_lock, connect() as db:
        user = db.execute(
            "SELECT id, public_key_json, public_profile_json, last_seen FROM users WHERE username_hash = ?",
            (username_key(body["username"]),),
        ).fetchone()
        if user and not user["id"] == _user_id:
            db.execute("UPDATE users SET username_lookup = ? WHERE id = ?", (lookup_value, user["id"]))

    if not user:
        return jsonify({"error": "User not found"}), 404
    public_profile = public_profile_payload(user["public_profile_json"])
    return jsonify(
        {
            "user_id": user["id"],
            "username": lookup_value,
            "public_key": json_load(user["public_key_json"]),
            "public_profile": public_profile,
            "presence": visible_presence_payload(user["last_seen"], public_profile),
        }
    )


@app.post("/api/users/search")
def search_users():
    user_id, error = require_user()
    if error:
        return error
    body = require_json("query")
    if isinstance(body, tuple):
        return body

    query = username_lookup_value(body["query"])
    if len(query) < 2:
        return jsonify({"users": []})

    with connect() as db:
        rows = db.execute(
            """
            SELECT id, username_lookup, public_key_json, public_profile_json, last_seen
            FROM users
            WHERE username_lookup IS NOT NULL
              AND username_lookup LIKE ?
              AND id != ?
            ORDER BY username_lookup ASC
            LIMIT 12
            """,
            (f"{query}%", user_id),
        ).fetchall()

    return jsonify(
        {
            "users": [
                {
                    "user_id": row["id"],
                    "username": row["username_lookup"],
                    "public_key": json_load(row["public_key_json"]),
                    "public_profile": public_profile_payload(row["public_profile_json"]),
                    "presence": visible_presence_payload(
                        row["last_seen"],
                        public_profile_payload(row["public_profile_json"]),
                    ),
                }
                for row in rows
            ]
        }
    )


@app.post("/api/profile")
def update_profile():
    user_id, error = require_user()
    if error:
        return error
    body = require_json("encrypted_profile")
    if isinstance(body, tuple):
        return body

    with db_lock, connect() as db:
        db.execute(
            "UPDATE users SET encrypted_profile_json = ?, public_profile_json = ? WHERE id = ?",
            (json_dump(body["encrypted_profile"]), json_dump(body.get("public_profile") or {}), user_id),
        )
    broadcast_presence(user_id, online=True)
    return jsonify({"ok": True})


@app.post("/api/conversations/direct")
def direct_conversation():
    user_id, error = require_user()
    if error:
        return error
    body = require_json("recipient_username")
    if isinstance(body, tuple):
        return body

    with db_lock, connect() as db:
        recipient = db.execute(
            "SELECT id, public_key_json, public_profile_json, last_seen FROM users WHERE username_hash = ?",
            (username_key(body["recipient_username"]),),
        ).fetchone()
        if not recipient:
            return jsonify({"error": "Recipient not found"}), 404
        if recipient["id"] == user_id:
            return jsonify({"error": "Cannot open a direct conversation with yourself"}), 400
        conversation_id = get_or_create_direct_conversation(db, user_id, recipient["id"])
        recipient_public_profile = public_profile_payload(recipient["public_profile_json"])

    return jsonify(
        {
            "conversation_id": conversation_id,
            "peer_id": recipient["id"],
            "peer_public_key": json_load(recipient["public_key_json"]),
            "peer_public_profile": recipient_public_profile,
            "peer_presence": visible_presence_payload(recipient["last_seen"], recipient_public_profile),
        }
    )


@app.post("/api/conversations/<conversation_id>/settings")
def update_conversation_settings(conversation_id: str):
    user_id, error = require_user()
    if error:
        return error
    body = request.get_json(silent=True) or {}
    if "pinned" not in body and "muted" not in body:
        return jsonify({"error": "Missing fields: pinned or muted"}), 400
    pinned_at = now() if bool(body.get("pinned")) else None if "pinned" in body else None
    muted_at = now() if bool(body.get("muted")) else None if "muted" in body else None

    with db_lock, connect() as db:
        participant = db.execute(
            """
            SELECT 1
            FROM conversation_participants
            WHERE conversation_id = ? AND user_id = ?
            """,
            (conversation_id, user_id),
        ).fetchone()
        if not participant:
            return jsonify({"error": "Conversation not found"}), 404
        existing = db.execute(
            """
            SELECT pinned_at, muted_at
            FROM conversation_settings
            WHERE conversation_id = ? AND user_id = ?
            """,
            (conversation_id, user_id),
        ).fetchone()
        next_pinned_at = pinned_at if "pinned" in body else (existing["pinned_at"] if existing else None)
        next_muted_at = muted_at if "muted" in body else (existing["muted_at"] if existing else None)
        db.execute(
            """
            INSERT INTO conversation_settings (conversation_id, user_id, pinned_at, muted_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(conversation_id, user_id)
            DO UPDATE SET
                pinned_at = excluded.pinned_at,
                muted_at = excluded.muted_at
            """,
            (conversation_id, user_id, next_pinned_at, next_muted_at),
        )
        peer_id = direct_peer_id(db, conversation_id, user_id)
    return jsonify(
        {
            "ok": True,
            "conversation_id": conversation_id,
            "peer_id": peer_id,
            "pinned_at": next_pinned_at,
            "muted_at": next_muted_at,
        }
    )


@app.delete("/api/conversations/<conversation_id>")
def delete_conversation(conversation_id: str):
    user_id, error = require_user()
    if error:
        return error
    body = request.get_json(silent=True) or {}
    scope = body.get("scope") or "self"
    if scope not in {"self", "all"}:
        return jsonify({"error": "Invalid delete scope"}), 400

    with db_lock, connect() as db:
        participant = db.execute(
            """
            SELECT 1
            FROM conversation_participants
            WHERE conversation_id = ? AND user_id = ?
            """,
            (conversation_id, user_id),
        ).fetchone()
        if not participant:
            return jsonify({"error": "Conversation not found"}), 404
        peer_id = direct_peer_id(db, conversation_id, user_id)
        if scope == "self":
            hidden_at = now()
            db.execute(
                """
                INSERT INTO conversation_settings (conversation_id, user_id, hidden_at, pinned_at)
                VALUES (?, ?, ?, NULL)
                ON CONFLICT(conversation_id, user_id)
                DO UPDATE SET hidden_at = excluded.hidden_at, pinned_at = NULL
                """,
                (conversation_id, user_id, hidden_at),
            )
            return jsonify(
                {
                    "ok": True,
                    "scope": "self",
                    "conversation_id": conversation_id,
                    "peer_id": peer_id,
                    "hidden_at": hidden_at,
                }
            )
        stored_files = db.execute(
            "SELECT storage_name FROM files WHERE conversation_id = ?",
            (conversation_id,),
        ).fetchall()
        participant_ids = conversation_participant_ids(db, conversation_id)
        db.execute("DELETE FROM conversations WHERE id = ?", (conversation_id,))
    for stored_file in stored_files:
        (FILES_DIR / stored_file["storage_name"]).unlink(missing_ok=True)
    for participant_id in participant_ids:
        socketio.emit(
            "chat:conversation_deleted",
            {
                "conversation_id": conversation_id,
                "peer_id": peer_id if participant_id == user_id else user_id,
                "scope": "all",
            },
            room=f"user:{participant_id}",
        )
    return jsonify({"ok": True, "scope": "all", "conversation_id": conversation_id, "peer_id": peer_id})


@app.post("/api/messages/send")
def send_message():
    sender_id, error = require_user()
    if error:
        return error
    body = require_json("conversation_id", "box")
    if isinstance(body, tuple):
        return body

    with db_lock, connect() as db:
        participant = db.execute(
            """
            SELECT peer.user_id AS recipient_id
            FROM conversation_participants own
            JOIN conversation_participants peer
              ON peer.conversation_id = own.conversation_id
             AND peer.user_id != own.user_id
            JOIN conversations c
              ON c.id = own.conversation_id
             AND c.type = 'direct'
            WHERE own.conversation_id = ?
              AND own.user_id = ?
            LIMIT 1
            """,
            (body["conversation_id"], sender_id),
        ).fetchone()
        if not participant:
            return jsonify({"error": "Conversation not found"}), 404

        created_at = now()
        message_id = secrets.token_urlsafe(18)
        db.execute(
            """
            INSERT INTO messages (
                id,
                conversation_id,
                sender_id,
                recipient_id,
                box_json,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                message_id,
                body["conversation_id"],
                sender_id,
                participant["recipient_id"],
                json_dump(body["box"]),
                created_at,
            ),
        )
        db.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (created_at, body["conversation_id"]))

    emit_message_event("chat:message_created", message_id)
    return jsonify({"message_id": message_id, "conversation_id": body["conversation_id"], "created_at": created_at})


@app.post("/api/files/send")
def send_file():
    sender_id, error = require_user()
    if error:
        return error
    body = require_json("file_id", "conversation_id", "message_box", "file_iv", "file_ciphertext")
    if isinstance(body, tuple):
        return body
    if not safe_file_id(body["file_id"]):
        return jsonify({"error": "Invalid file id"}), 400

    try:
        ciphertext = base64.b64decode(body["file_ciphertext"], validate=True)
    except (binascii.Error, ValueError, TypeError):
        return jsonify({"error": "Invalid encrypted file"}), 400
    if not ciphertext or len(ciphertext) > MAX_ENCRYPTED_FILE_BYTES:
        return jsonify({"error": "Encrypted file is too large"}), 413

    storage_name = f"{body['file_id']}.bin"
    storage_path = FILES_DIR / storage_name
    created_at = now()
    message_id = secrets.token_urlsafe(18)

    with db_lock, connect() as db:
        participant = db.execute(
            """
            SELECT peer.user_id AS recipient_id
            FROM conversation_participants own
            JOIN conversation_participants peer
              ON peer.conversation_id = own.conversation_id
             AND peer.user_id != own.user_id
            JOIN conversations c
              ON c.id = own.conversation_id
             AND c.type = 'direct'
            WHERE own.conversation_id = ?
              AND own.user_id = ?
            LIMIT 1
            """,
            (body["conversation_id"], sender_id),
        ).fetchone()
        if not participant:
            return jsonify({"error": "Conversation not found"}), 404
        if storage_path.exists():
            return jsonify({"error": "File already exists"}), 409

        try:
            storage_path.write_bytes(ciphertext)
            db.execute(
                """
                INSERT INTO messages (
                    id, conversation_id, sender_id, recipient_id, box_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    message_id,
                    body["conversation_id"],
                    sender_id,
                    participant["recipient_id"],
                    json_dump(body["message_box"]),
                    created_at,
                ),
            )
            db.execute(
                """
                INSERT INTO files (
                    id,
                    conversation_id,
                    message_id,
                    storage_name,
                    iv,
                    encrypted_size,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    body["file_id"],
                    body["conversation_id"],
                    message_id,
                    storage_name,
                    body["file_iv"],
                    len(ciphertext),
                    created_at,
                ),
            )
            db.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?",
                (created_at, body["conversation_id"]),
            )
        except Exception:
            storage_path.unlink(missing_ok=True)
            raise

    emit_message_event("chat:message_created", message_id)
    return jsonify(
        {
            "file_id": body["file_id"],
            "message_id": message_id,
            "conversation_id": body["conversation_id"],
            "created_at": created_at,
        }
    )


@app.post("/api/files/upload/start")
def start_file_upload():
    sender_id, error = require_user()
    if error:
        return error
    body = require_json("file_id", "conversation_id", "message_box", "file_iv", "encrypted_size")
    if isinstance(body, tuple):
        return body
    if not safe_file_id(body["file_id"]):
        return jsonify({"error": "Invalid file id"}), 400
    try:
        encrypted_size = int(body["encrypted_size"])
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid encrypted file size"}), 400
    if encrypted_size <= 0 or encrypted_size > MAX_ENCRYPTED_FILE_BYTES:
        return jsonify({"error": "Encrypted file is too large"}), 413

    storage_name = f"{body['file_id']}.bin"
    upload_id = secrets.token_urlsafe(18)
    temp_name = f"{body['file_id']}.{upload_id}.part"
    created_at = now()

    with db_lock, connect() as db:
        cleanup_stale_file_uploads(db)
        participant = db.execute(
            """
            SELECT peer.user_id AS recipient_id
            FROM conversation_participants own
            JOIN conversation_participants peer
              ON peer.conversation_id = own.conversation_id
             AND peer.user_id != own.user_id
            JOIN conversations c
              ON c.id = own.conversation_id
             AND c.type = 'direct'
            WHERE own.conversation_id = ?
              AND own.user_id = ?
            LIMIT 1
            """,
            (body["conversation_id"], sender_id),
        ).fetchone()
        if not participant:
            return jsonify({"error": "Conversation not found"}), 404
        if (FILES_DIR / storage_name).exists():
            return jsonify({"error": "File already exists"}), 409
        db.execute(
            """
            INSERT INTO file_uploads (
                id,
                file_id,
                user_id,
                conversation_id,
                recipient_id,
                message_box_json,
                file_iv,
                storage_name,
                temp_name,
                encrypted_size,
                received_size,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (
                upload_id,
                body["file_id"],
                sender_id,
                body["conversation_id"],
                participant["recipient_id"],
                json_dump(body["message_box"]),
                body["file_iv"],
                storage_name,
                temp_name,
                encrypted_size,
                created_at,
            ),
        )
    (FILES_DIR / temp_name).write_bytes(b"")
    return jsonify({"upload_id": upload_id, "received_size": 0})


@app.post("/api/files/upload/<upload_id>/chunk")
def upload_file_chunk(upload_id: str):
    sender_id, error = require_user()
    if error:
        return error
    try:
        offset = int(request.args.get("offset", "0"))
    except ValueError:
        return jsonify({"error": "Invalid chunk offset"}), 400
    chunk = request.get_data(cache=False) or b""
    if not chunk:
        return jsonify({"error": "Empty chunk"}), 400

    with db_lock, connect() as db:
        upload = db.execute(
            "SELECT * FROM file_uploads WHERE id = ? AND user_id = ?",
            (upload_id, sender_id),
        ).fetchone()
        if not upload:
            return jsonify({"error": "Upload not found"}), 404
        if offset != upload["received_size"]:
            return jsonify({"error": "Invalid chunk offset", "received_size": upload["received_size"]}), 409
        next_size = upload["received_size"] + len(chunk)
        if next_size > upload["encrypted_size"] or next_size > MAX_ENCRYPTED_FILE_BYTES:
            return jsonify({"error": "Encrypted file is too large"}), 413
        temp_path = FILES_DIR / upload["temp_name"]
        with temp_path.open("ab") as file:
            file.write(chunk)
        db.execute(
            "UPDATE file_uploads SET received_size = ? WHERE id = ?",
            (next_size, upload_id),
        )
    return jsonify({"upload_id": upload_id, "received_size": next_size})


@app.post("/api/files/upload/<upload_id>/finish")
def finish_file_upload(upload_id: str):
    sender_id, error = require_user()
    if error:
        return error

    with db_lock, connect() as db:
        upload = db.execute(
            "SELECT * FROM file_uploads WHERE id = ? AND user_id = ?",
            (upload_id, sender_id),
        ).fetchone()
        if not upload:
            return jsonify({"error": "Upload not found"}), 404
        if upload["received_size"] != upload["encrypted_size"]:
            return jsonify({"error": "Upload is not complete", "received_size": upload["received_size"]}), 409
        temp_path = FILES_DIR / upload["temp_name"]
        storage_path = FILES_DIR / upload["storage_name"]
        if not temp_path.exists() or temp_path.stat().st_size != upload["encrypted_size"]:
            return jsonify({"error": "Uploaded file is incomplete"}), 409
        if storage_path.exists():
            return jsonify({"error": "File already exists"}), 409

        created_at = now()
        message_id = secrets.token_urlsafe(18)
        try:
            temp_path.replace(storage_path)
            db.execute(
                """
                INSERT INTO messages (
                    id, conversation_id, sender_id, recipient_id, box_json, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    message_id,
                    upload["conversation_id"],
                    sender_id,
                    upload["recipient_id"],
                    upload["message_box_json"],
                    created_at,
                ),
            )
            db.execute(
                """
                INSERT INTO files (
                    id,
                    conversation_id,
                    message_id,
                    storage_name,
                    iv,
                    encrypted_size,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    upload["file_id"],
                    upload["conversation_id"],
                    message_id,
                    upload["storage_name"],
                    upload["file_iv"],
                    upload["encrypted_size"],
                    created_at,
                ),
            )
            db.execute("DELETE FROM file_uploads WHERE id = ?", (upload_id,))
            db.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?",
                (created_at, upload["conversation_id"]),
            )
        except Exception:
            storage_path.unlink(missing_ok=True)
            raise

    emit_message_event("chat:message_created", message_id)
    return jsonify(
        {
            "file_id": upload["file_id"],
            "message_id": message_id,
            "conversation_id": upload["conversation_id"],
            "created_at": created_at,
        }
    )


@app.delete("/api/files/upload/<upload_id>")
def cancel_file_upload(upload_id: str):
    sender_id, error = require_user()
    if error:
        return error
    with db_lock, connect() as db:
        upload = db.execute(
            "SELECT temp_name FROM file_uploads WHERE id = ? AND user_id = ?",
            (upload_id, sender_id),
        ).fetchone()
        if not upload:
            return jsonify({"ok": True})
        db.execute("DELETE FROM file_uploads WHERE id = ?", (upload_id,))
    (FILES_DIR / upload["temp_name"]).unlink(missing_ok=True)
    return jsonify({"ok": True})


@app.get("/api/files/<file_id>")
def get_file(file_id: str):
    user_id, error = require_user()
    if error:
        return error

    with connect() as db:
        stored_file = db.execute(
            """
            SELECT f.iv, f.storage_name
            FROM files f
            JOIN conversation_participants cp
              ON cp.conversation_id = f.conversation_id
             AND cp.user_id = ?
            WHERE f.id = ?
            """,
            (user_id, file_id),
        ).fetchone()
    if not stored_file:
        return jsonify({"error": "File not found"}), 404

    storage_path = FILES_DIR / stored_file["storage_name"]
    if not storage_path.exists():
        return jsonify({"error": "Stored file is missing"}), 404
    return jsonify(
        {
            "file_id": file_id,
            "iv": stored_file["iv"],
            "ciphertext": base64.b64encode(storage_path.read_bytes()).decode("ascii"),
        }
    )


@app.post("/api/messages/<message_id>/edit")
def edit_message(message_id: str):
    sender_id, error = require_user()
    if error:
        return error
    body = require_json("box")
    if isinstance(body, tuple):
        return body

    edited_at = now()
    with db_lock, connect() as db:
        message = db.execute(
            "SELECT conversation_id FROM messages WHERE id = ? AND sender_id = ?",
            (message_id, sender_id),
        ).fetchone()
        if not message:
            return jsonify({"error": "Message not found or cannot be edited"}), 404
        db.execute(
            """
            UPDATE messages
            SET box_json = ?
            WHERE id = ? AND sender_id = ?
            """,
            (json_dump(body["box"]), message_id, sender_id),
        )
        db.execute(
            "UPDATE conversations SET updated_at = ? WHERE id = ?",
            (edited_at, message["conversation_id"]),
        )
    emit_message_event("chat:message_updated", message_id)
    return jsonify({"ok": True, "edited_at": edited_at})


@app.delete("/api/messages/<message_id>")
def delete_message(message_id: str):
    user_id, error = require_user()
    if error:
        return error
    body = request.get_json(silent=True) or {}
    scope = body.get("scope") or "all"
    if scope not in {"self", "all"}:
        return jsonify({"error": "Invalid delete scope"}), 400

    with db_lock, connect() as db:
        message = db.execute(
            """
            SELECT m.conversation_id
            FROM messages m
            JOIN conversation_participants cp
                ON cp.conversation_id = m.conversation_id
               AND cp.user_id = ?
            WHERE m.id = ?
            """,
            (user_id, message_id),
        ).fetchone()
        if not message:
            return jsonify({"error": "Message not found"}), 404
        conversation_id = message["conversation_id"]
        if scope == "self":
            hidden_at = now()
            db.execute(
                """
                INSERT INTO message_hides (message_id, user_id, hidden_at)
                VALUES (?, ?, ?)
                ON CONFLICT(message_id, user_id)
                DO UPDATE SET hidden_at = excluded.hidden_at
                """,
                (message_id, user_id, hidden_at),
            )
            db.execute(
                "UPDATE conversations SET updated_at = ? WHERE id = ?",
                (hidden_at, conversation_id),
            )
            socketio.emit(
                "chat:message_deleted",
                {
                    "message_id": message_id,
                    "conversation_id": conversation_id,
                    "peer_id": direct_peer_id(db, conversation_id, user_id),
                },
                room=f"user:{user_id}",
            )
            return jsonify({"ok": True, "scope": "self"})
        stored_files = db.execute(
            "SELECT storage_name FROM files WHERE message_id = ?",
            (message_id,),
        ).fetchall()
        db.execute("DELETE FROM messages WHERE id = ?", (message_id,))
        db.execute(
            "UPDATE conversations SET updated_at = ? WHERE id = ?",
            (now(), message["conversation_id"]),
        )
    for stored_file in stored_files:
        (FILES_DIR / stored_file["storage_name"]).unlink(missing_ok=True)
    emit_conversation_event(
        "chat:message_deleted",
        conversation_id,
        lambda db, viewer_id: {
            "message_id": message_id,
            "conversation_id": conversation_id,
            "peer_id": direct_peer_id(db, conversation_id, viewer_id),
        },
    )
    return jsonify({"ok": True, "scope": "all"})


@app.post("/api/messages/read")
def mark_messages_read():
    user_id, error = require_user()
    if error:
        return error
    body = require_json("peer_id")
    if isinstance(body, tuple):
        return body

    read_at = now()
    with db_lock, connect() as db:
        cursor = db.execute(
            """
            UPDATE messages
            SET read_at = ?
            WHERE recipient_id = ?
              AND sender_id = ?
              AND read_at IS NULL
            """,
            (read_at, user_id, body["peer_id"]),
        )
        conversation_id = find_direct_conversation(db, user_id, body["peer_id"])
    if conversation_id:
        emit_conversation_event(
            "chat:messages_read",
            conversation_id,
            lambda db, viewer_id: {
                "conversation_id": conversation_id,
                "peer_id": direct_peer_id(db, conversation_id, viewer_id),
                "reader_id": user_id,
                "read_at": read_at,
            },
        )
    return jsonify({"ok": True, "read_at": read_at, "updated": cursor.rowcount})


@app.post("/api/messages/<message_id>/pin")
def pin_message(message_id: str):
    user_id, error = require_user()
    if error:
        return error
    body = request.get_json(silent=True) or {}
    scope = body.get("scope")
    if scope not in {"all", "self"}:
        return jsonify({"error": "Invalid pin scope"}), 400

    created_at = now()
    pin_id = secrets.token_urlsafe(18)
    with db_lock, connect() as db:
        message = db.execute(
            """
            SELECT m.conversation_id
            FROM messages m
            JOIN conversation_participants cp
                ON cp.conversation_id = m.conversation_id
               AND cp.user_id = ?
            WHERE m.id = ?
            """,
            (user_id, message_id),
        ).fetchone()
        if not message:
            return jsonify({"error": "Message not found"}), 404

        owner_id = None if scope == "all" else user_id
        existing = db.execute(
            """
            SELECT id, conversation_id, message_id, pinned_by, scope, created_at
            FROM conversation_pins
            WHERE conversation_id = ?
              AND message_id = ?
              AND (scope = 'all' OR owner_id = ?)
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (message["conversation_id"], message_id, user_id),
        ).fetchone()
        if existing:
            return jsonify({
                "pin": {
                    "id": existing["id"],
                    "conversation_id": existing["conversation_id"],
                    "message_id": existing["message_id"],
                    "pinned_by": existing["pinned_by"],
                    "scope": existing["scope"],
                    "created_at": existing["created_at"],
                },
                "already_pinned": True,
            })

        db.execute(
            """
            INSERT INTO conversation_pins (
                id,
                conversation_id,
                message_id,
                pinned_by,
                scope,
                owner_id,
                created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (pin_id, message["conversation_id"], message_id, user_id, scope, owner_id, created_at),
        )

    return jsonify({
        "pin": {
            "id": pin_id,
            "conversation_id": message["conversation_id"],
            "message_id": message_id,
            "pinned_by": user_id,
            "scope": scope,
            "created_at": created_at,
        }
    })


@app.delete("/api/pins/<pin_id>")
def delete_pin(pin_id: str):
    user_id, error = require_user()
    if error:
        return error

    with db_lock, connect() as db:
        pin = db.execute(
            """
            SELECT p.id, p.scope, p.owner_id, p.conversation_id
            FROM conversation_pins p
            JOIN conversation_participants cp
                ON cp.conversation_id = p.conversation_id
               AND cp.user_id = ?
            WHERE p.id = ?
            """,
            (user_id, pin_id),
        ).fetchone()
        if not pin:
            return jsonify({"error": "Pin not found"}), 404
        if pin["scope"] == "self" and pin["owner_id"] != user_id:
            return jsonify({"error": "Cannot remove this pin"}), 403
        db.execute("DELETE FROM conversation_pins WHERE id = ?", (pin_id,))

    return jsonify({"ok": True})


@app.post("/api/messages/<message_id>/reaction")
def set_message_reaction(message_id: str):
    user_id, error = require_user()
    if error:
        return error
    body = require_json("reaction")
    if isinstance(body, tuple):
        return body

    reaction = body["reaction"]
    allowed = {"❤️", "👍", "👎", "🔥", "😮"}
    if reaction not in allowed:
        return jsonify({"error": "Invalid reaction"}), 400

    created_at = now()
    with db_lock, connect() as db:
        message = db.execute(
            """
            SELECT m.id, m.conversation_id
            FROM messages m
            JOIN conversation_participants cp
                ON cp.conversation_id = m.conversation_id
               AND cp.user_id = ?
            WHERE m.id = ?
            """,
            (user_id, message_id),
        ).fetchone()
        if not message:
            return jsonify({"error": "Message not found"}), 404
        existing = db.execute(
            """
            SELECT reaction
            FROM message_reactions
            WHERE message_id = ? AND user_id = ?
            """,
            (message_id, user_id),
        ).fetchone()
        removed = bool(existing and existing["reaction"] == reaction)
        if removed:
            db.execute(
                "DELETE FROM message_reactions WHERE message_id = ? AND user_id = ?",
                (message_id, user_id),
            )
        else:
            db.execute(
                """
                INSERT INTO message_reactions (message_id, user_id, reaction, created_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(message_id, user_id)
                DO UPDATE SET reaction = excluded.reaction, created_at = excluded.created_at
                """,
                (message_id, user_id, reaction, created_at),
            )

    emit_conversation_event(
        "chat:reaction_changed",
        message["conversation_id"],
        lambda db, viewer_id: {
            "message_id": message_id,
            "conversation_id": message["conversation_id"],
            "peer_id": direct_peer_id(db, message["conversation_id"], viewer_id),
            "removed": removed,
            "reaction": {
                "message_id": message_id,
                "user_id": user_id,
                "reaction": reaction,
                "created_at": None if removed else created_at,
            },
        },
    )
    if removed:
        return jsonify({
            "removed": True,
            "reaction": {
                "message_id": message_id,
                "user_id": user_id,
                "reaction": reaction,
            },
        })
    return jsonify({
        "reaction": {
            "message_id": message_id,
            "user_id": user_id,
            "reaction": reaction,
            "created_at": created_at,
        }
    })


@app.post("/api/messages/<message_id>/voice-listened")
def mark_voice_listened(message_id: str):
    user_id, error = require_user()
    if error:
        return error

    listened_at = now()
    with db_lock, connect() as db:
        message = db.execute(
            """
            SELECT m.id, m.conversation_id
            FROM messages m
            JOIN conversation_participants cp
                ON cp.conversation_id = m.conversation_id
               AND cp.user_id = ?
            WHERE m.id = ?
            """,
            (user_id, message_id),
        ).fetchone()
        if not message:
            return jsonify({"error": "Message not found"}), 404
        db.execute(
            """
            INSERT INTO message_voice_listens (message_id, user_id, listened_at)
            VALUES (?, ?, ?)
            ON CONFLICT(message_id, user_id)
            DO UPDATE SET listened_at = excluded.listened_at
            """,
            (message_id, user_id, listened_at),
        )

    emit_conversation_event(
        "chat:voice_listened",
        message["conversation_id"],
        lambda db, viewer_id: {
            "message_id": message_id,
            "conversation_id": message["conversation_id"],
            "peer_id": direct_peer_id(db, message["conversation_id"], viewer_id),
            "listener_id": user_id,
            "listened_at": listened_at,
        },
    )
    return jsonify({
        "message_id": message_id,
        "user_id": user_id,
        "listened_at": listened_at,
    })


@app.get("/api/messages")
def messages():
    user_id, error = require_user()
    if error:
        return error
    peer_filter = request.args.get("peer_id") or None
    before_raw = request.args.get("before")
    try:
        before = int(before_raw) if before_raw else None
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid before"}), 400
    try:
        limit = int(request.args.get("limit") or 50)
    except (TypeError, ValueError):
        return jsonify({"error": "Invalid limit"}), 400
    limit = max(1, min(limit, 100))
    fetch_limit = limit + 1

    with connect() as db:
        if peer_filter:
            rows_desc = db.execute(
                """
                SELECT
                    m.id,
                    m.conversation_id,
                    m.sender_id,
                    m.recipient_id,
                    m.box_json,
                    m.created_at,
                    m.read_at,
                    peer.public_key_json AS peer_public_key_json,
                    peer.public_profile_json AS peer_public_profile_json,
                    peer.last_seen AS peer_last_seen
                FROM messages m
                JOIN conversation_participants own
                    ON own.conversation_id = m.conversation_id
                   AND own.user_id = ?
                JOIN users peer
                    ON peer.id = CASE
                        WHEN m.sender_id = ? THEN m.recipient_id
                        ELSE m.sender_id
                    END
                LEFT JOIN message_hides mh
                    ON mh.message_id = m.id
                   AND mh.user_id = ?
                LEFT JOIN conversation_settings cs
                    ON cs.conversation_id = m.conversation_id
                   AND cs.user_id = ?
                WHERE mh.message_id IS NULL
                  AND peer.id = ?
                  AND (? IS NULL OR m.created_at < ?)
                  AND (cs.hidden_at IS NULL OR m.created_at > cs.hidden_at)
                ORDER BY m.created_at DESC
                LIMIT ?
                """,
                (user_id, user_id, user_id, user_id, peer_filter, before, before, fetch_limit),
            ).fetchall()
            has_more = len(rows_desc) > limit
            rows = list(reversed(rows_desc[:limit]))
        else:
            rows = db.execute(
                """
                WITH visible_messages AS (
                    SELECT
                        m.id,
                        m.conversation_id,
                        m.sender_id,
                        m.recipient_id,
                        m.box_json,
                        m.created_at,
                        m.read_at,
                        peer.public_key_json AS peer_public_key_json,
                        peer.public_profile_json AS peer_public_profile_json,
                        peer.last_seen AS peer_last_seen,
                        ROW_NUMBER() OVER (
                            PARTITION BY m.conversation_id
                            ORDER BY m.created_at DESC
                        ) AS rn
                    FROM messages m
                    JOIN conversation_participants own
                        ON own.conversation_id = m.conversation_id
                       AND own.user_id = ?
                    JOIN users peer
                        ON peer.id = CASE
                            WHEN m.sender_id = ? THEN m.recipient_id
                            ELSE m.sender_id
                        END
                    LEFT JOIN message_hides mh
                        ON mh.message_id = m.id
                       AND mh.user_id = ?
                    LEFT JOIN conversation_settings cs
                        ON cs.conversation_id = m.conversation_id
                       AND cs.user_id = ?
                    WHERE mh.message_id IS NULL
                      AND (cs.hidden_at IS NULL OR m.created_at > cs.hidden_at)
                )
                SELECT *
                FROM visible_messages
                WHERE rn <= ?
                ORDER BY created_at ASC
                """,
                (user_id, user_id, user_id, user_id, limit),
            ).fetchall()
            has_more = False
        message_ids = [row["id"] for row in rows]
        message_placeholders = ",".join("?" for _ in message_ids)
        pin_rows = db.execute(
            """
            SELECT
                p.id,
                p.conversation_id,
                p.message_id,
                p.pinned_by,
                p.scope,
                p.created_at,
                CASE
                    WHEN m.sender_id = ? THEN m.recipient_id
                    ELSE m.sender_id
                END AS peer_id
            FROM conversation_pins p
            JOIN messages m
                ON m.id = p.message_id
            JOIN conversation_participants own
                ON own.conversation_id = p.conversation_id
               AND own.user_id = ?
            LEFT JOIN conversation_settings cs
                ON cs.conversation_id = p.conversation_id
               AND cs.user_id = ?
            WHERE (p.scope = 'all'
               OR (p.scope = 'self' AND p.owner_id = ?))
              AND (cs.hidden_at IS NULL OR m.created_at > cs.hidden_at)
            ORDER BY p.created_at ASC
            """,
            (user_id, user_id, user_id, user_id),
        ).fetchall()
        if message_ids and len(message_ids) <= 900:
            reaction_rows = db.execute(
                f"""
                SELECT r.message_id, r.user_id, r.reaction, r.created_at
                FROM message_reactions r
                JOIN messages m
                    ON m.id = r.message_id
                JOIN conversation_participants own
                    ON own.conversation_id = m.conversation_id
                   AND own.user_id = ?
                WHERE r.message_id IN ({message_placeholders})
                ORDER BY r.created_at ASC
                """,
                (user_id, *message_ids),
            ).fetchall()
            voice_listen_rows = db.execute(
                f"""
                SELECT v.message_id, v.user_id, v.listened_at
                FROM message_voice_listens v
                JOIN messages m
                    ON m.id = v.message_id
                JOIN conversation_participants own
                    ON own.conversation_id = m.conversation_id
                   AND own.user_id = ?
                WHERE v.message_id IN ({message_placeholders})
                """,
                (user_id, *message_ids),
            ).fetchall()
        elif message_ids:
            reaction_rows = db.execute(
                """
                SELECT r.message_id, r.user_id, r.reaction, r.created_at
                FROM message_reactions r
                JOIN messages m
                    ON m.id = r.message_id
                JOIN conversation_participants own
                    ON own.conversation_id = m.conversation_id
                   AND own.user_id = ?
                ORDER BY r.created_at ASC
                """,
                (user_id,),
            ).fetchall()
            voice_listen_rows = db.execute(
                """
                SELECT v.message_id, v.user_id, v.listened_at
                FROM message_voice_listens v
                JOIN messages m
                    ON m.id = v.message_id
                JOIN conversation_participants own
                    ON own.conversation_id = m.conversation_id
                   AND own.user_id = ?
                """,
                (user_id,),
            ).fetchall()
        else:
            reaction_rows = []
            voice_listen_rows = []
        setting_rows = db.execute(
            """
            SELECT
                cs.conversation_id,
                cs.hidden_at,
                cs.pinned_at,
                cs.muted_at,
                peer.user_id AS peer_id
            FROM conversation_settings cs
            JOIN conversation_participants own
                ON own.conversation_id = cs.conversation_id
               AND own.user_id = cs.user_id
            JOIN conversation_participants peer
                ON peer.conversation_id = cs.conversation_id
               AND peer.user_id != cs.user_id
            WHERE cs.user_id = ?
            """,
            (user_id,),
        ).fetchall()

    reactions_by_message: dict[str, list[dict]] = {}
    for reaction in reaction_rows:
        reactions_by_message.setdefault(reaction["message_id"], []).append(
            {
                "user_id": reaction["user_id"],
                "reaction": reaction["reaction"],
                "created_at": reaction["created_at"],
            }
        )

    voice_listens_by_message: dict[str, set[str]] = {}
    for listen in voice_listen_rows:
        voice_listens_by_message.setdefault(listen["message_id"], set()).add(listen["user_id"])

    visible = []
    for message in rows:
        outgoing = message["sender_id"] == user_id
        peer_id = message["recipient_id"] if outgoing else message["sender_id"]
        voice_listens = voice_listens_by_message.get(message["id"], set())
        peer_public_profile = public_profile_payload(message["peer_public_profile_json"])
        visible.append(
            {
                "id": message["id"],
                "conversation_id": message["conversation_id"],
                "direction": "out" if outgoing else "in",
                "peer_id": peer_id,
                "peer_public_key": json_load(message["peer_public_key_json"]),
                "peer_public_profile": peer_public_profile,
                "peer_presence": visible_presence_payload(message["peer_last_seen"], peer_public_profile),
                "box": json_load(message["box_json"]),
                "encryption": "chat-v2",
                "created_at": message["created_at"],
                "read_at": message["read_at"],
                "reactions": reactions_by_message.get(message["id"], []),
                "voice_listened_by_me": user_id in voice_listens,
                "voice_listened_by_peer": peer_id in voice_listens,
            }
        )
    pins = [
        {
            "id": pin["id"],
            "conversation_id": pin["conversation_id"],
            "message_id": pin["message_id"],
            "pinned_by": pin["pinned_by"],
            "scope": pin["scope"],
            "created_at": pin["created_at"],
            "peer_id": pin["peer_id"],
        }
        for pin in pin_rows
    ]
    chat_settings = [
        {
            "conversation_id": setting["conversation_id"],
            "peer_id": setting["peer_id"],
            "hidden_at": setting["hidden_at"],
            "pinned_at": setting["pinned_at"],
            "muted_at": setting["muted_at"],
        }
        for setting in setting_rows
    ]
    pagination = {
        "peer_id": peer_filter,
        "before": before,
        "limit": limit,
        "has_more": has_more,
        "oldest_at": visible[0]["created_at"] if visible else None,
    }
    return jsonify({"messages": visible, "pins": pins, "chat_settings": chat_settings, "pagination": pagination})


if __name__ == "__main__":
    socketio.run(app, debug=True, allow_unsafe_werkzeug=True)
