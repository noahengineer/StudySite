"""Studydesk API server — FastAPI + SQLite + PBKDF2 password hashing.

Run with:  uvicorn main:app --reload --port 8000
"""
import hashlib
import json
import os
import secrets
import sqlite3
import time
import uuid
from contextlib import contextmanager
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

DB_PATH = os.environ.get("DB_PATH", "studydesk.db")


# ---------- DB ----------
def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@contextmanager
def db():
    conn = get_conn()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def _migrate(conn):
    try:
        conn.execute("ALTER TABLE library_items ADD COLUMN updated_at REAL")
        conn.execute("UPDATE library_items SET updated_at = created_at WHERE updated_at IS NULL")
        conn.commit()
    except Exception:
        pass


def init_db():
    with db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              username TEXT UNIQUE NOT NULL COLLATE NOCASE,
              password_hash TEXT NOT NULL,
              salt TEXT NOT NULL,
              role TEXT NOT NULL DEFAULT 'user',
              created_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS tokens (
              token TEXT PRIMARY KEY,
              user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              created_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS subjects (
              id TEXT PRIMARY KEY,
              user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              data TEXT NOT NULL,
              updated_at REAL NOT NULL
            );
            CREATE INDEX IF NOT EXISTS idx_subjects_user ON subjects(user_id);
            CREATE TABLE IF NOT EXISTS progress (
              user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              subject_id TEXT NOT NULL,
              data TEXT NOT NULL,
              PRIMARY KEY (user_id, subject_id)
            );
            CREATE TABLE IF NOT EXISTS library_items (
              id TEXT PRIMARY KEY,
              author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
              author_name TEXT NOT NULL,
              title TEXT NOT NULL,
              tagline TEXT,
              color TEXT,
              payload TEXT NOT NULL,
              created_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS library_ratings (
              item_id TEXT NOT NULL REFERENCES library_items(id) ON DELETE CASCADE,
              user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              stars INTEGER NOT NULL,
              comment TEXT,
              at REAL NOT NULL,
              PRIMARY KEY (item_id, user_id)
            );
            CREATE TABLE IF NOT EXISTS library_verifications (
              item_id TEXT NOT NULL REFERENCES library_items(id) ON DELETE CASCADE,
              user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
              at REAL NOT NULL,
              PRIMARY KEY (item_id, user_id)
            );
            CREATE TABLE IF NOT EXISTS utilities (
              user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
              data TEXT NOT NULL
            );
            """
        )


init_db()
with db() as _c:
    _migrate(_c)


# ---------- App ----------
app = FastAPI(title="Yoursubjects API", version="1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://yoursubjects.com", "http://localhost:5500", "http://127.0.0.1:5500"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


# ---------- Auth helpers ----------
PBKDF2_ITER = 200_000


def hash_password(plain: str, salt: Optional[str] = None):
    if salt is None:
        salt = secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", plain.encode(), salt.encode(), PBKDF2_ITER)
    return h.hex(), salt


def verify_password(plain: str, password_hash: str, salt: str) -> bool:
    h, _ = hash_password(plain, salt)
    return secrets.compare_digest(h, password_hash)


def current_user(authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing or invalid Authorization header")
    token = authorization[7:].strip()
    with db() as conn:
        row = conn.execute(
            """
            SELECT u.id, u.username, u.role, u.created_at
            FROM tokens t JOIN users u ON u.id = t.user_id
            WHERE t.token = ?
            """,
            (token,),
        ).fetchone()
        if not row:
            raise HTTPException(401, "Invalid token")
        return dict(row)


def require_role(user: dict, *roles: str):
    if user["role"] not in roles:
        raise HTTPException(403, "Forbidden")


# ---------- Models ----------
class AuthReq(BaseModel):
    username: str = Field(min_length=2, max_length=40)
    password: str = Field(min_length=4, max_length=200)


class RatingReq(BaseModel):
    stars: int = Field(ge=1, le=5)
    comment: str = ""


class RoleReq(BaseModel):
    role: str


# ---------- Auth ----------
@app.post("/api/auth/register")
def register(req: AuthReq):
    username = req.username.strip()
    if not username:
        raise HTTPException(400, "Username required")
    h, salt = hash_password(req.password)
    with db() as conn:
        n = conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
        role = "admin" if n == 0 else "user"
        try:
            cur = conn.execute(
                "INSERT INTO users (username, password_hash, salt, role, created_at) VALUES (?,?,?,?,?)",
                (username, h, salt, role, time.time()),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(409, "That username is taken.")
        user_id = cur.lastrowid
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO tokens (token, user_id, created_at) VALUES (?,?,?)",
            (token, user_id, time.time()),
        )
        return {"token": token, "user": {"id": user_id, "username": username, "role": role}}


@app.post("/api/auth/login")
def login(req: AuthReq):
    with db() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE username = ? COLLATE NOCASE", (req.username.strip(),)
        ).fetchone()
        if not row or not verify_password(req.password, row["password_hash"], row["salt"]):
            raise HTTPException(401, "Invalid username or password.")
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO tokens (token, user_id, created_at) VALUES (?,?,?)",
            (token, row["id"], time.time()),
        )
        return {
            "token": token,
            "user": {"id": row["id"], "username": row["username"], "role": row["role"]},
        }


@app.post("/api/auth/logout")
def logout(authorization: str = Header(None)):
    if authorization and authorization.startswith("Bearer "):
        token = authorization[7:].strip()
        with db() as conn:
            conn.execute("DELETE FROM tokens WHERE token = ?", (token,))
    return {"ok": True}


@app.get("/api/me")
def me(user=Depends(current_user)):
    return {"id": user["id"], "username": user["username"], "role": user["role"]}


@app.delete("/api/me")
def delete_me(user=Depends(current_user)):
    with db() as conn:
        conn.execute("DELETE FROM users WHERE id = ?", (user["id"],))
    return {"ok": True}


# ---------- Subjects ----------
@app.get("/api/subjects")
def list_subjects(user=Depends(current_user)):
    with db() as conn:
        rows = conn.execute(
            "SELECT data FROM subjects WHERE user_id = ? ORDER BY updated_at ASC",
            (user["id"],),
        ).fetchall()
        return [json.loads(r["data"]) for r in rows]


@app.put("/api/subjects/{subject_id}")
def upsert_subject(subject_id: str, data: dict, user=Depends(current_user)):
    data["id"] = subject_id
    with db() as conn:
        existing = conn.execute(
            "SELECT user_id FROM subjects WHERE id = ?", (subject_id,)
        ).fetchone()
        if existing and existing["user_id"] != user["id"]:
            raise HTTPException(403, "Not your subject")
        conn.execute(
            """
            INSERT INTO subjects (id, user_id, data, updated_at) VALUES (?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at
            """,
            (subject_id, user["id"], json.dumps(data), time.time()),
        )
    return data


@app.delete("/api/subjects/{subject_id}")
def delete_subject(subject_id: str, user=Depends(current_user)):
    with db() as conn:
        conn.execute(
            "DELETE FROM subjects WHERE id = ? AND user_id = ?", (subject_id, user["id"])
        )
        conn.execute(
            "DELETE FROM progress WHERE subject_id = ? AND user_id = ?",
            (subject_id, user["id"]),
        )
    return {"ok": True}


# ---------- Progress ----------
@app.get("/api/progress")
def get_progress(user=Depends(current_user)):
    with db() as conn:
        rows = conn.execute(
            "SELECT subject_id, data FROM progress WHERE user_id = ?", (user["id"],)
        ).fetchall()
        return {r["subject_id"]: json.loads(r["data"]) for r in rows}


@app.put("/api/progress/{subject_id}")
def put_progress(subject_id: str, data: dict, user=Depends(current_user)):
    with db() as conn:
        conn.execute(
            """
            INSERT INTO progress (user_id, subject_id, data) VALUES (?,?,?)
            ON CONFLICT(user_id, subject_id) DO UPDATE SET data = excluded.data
            """,
            (user["id"], subject_id, json.dumps(data)),
        )
    return data


# ---------- Utilities ----------
@app.get("/api/utilities")
def get_utilities(user=Depends(current_user)):
    with db() as conn:
        row = conn.execute(
            "SELECT data FROM utilities WHERE user_id = ?", (user["id"],)
        ).fetchone()
        return json.loads(row["data"]) if row else {}


@app.put("/api/utilities")
def put_utilities(data: dict, user=Depends(current_user)):
    with db() as conn:
        conn.execute(
            """
            INSERT INTO utilities (user_id, data) VALUES (?, ?)
            ON CONFLICT(user_id) DO UPDATE SET data = excluded.data
            """,
            (user["id"], json.dumps(data)),
        )
    return data


# ---------- Library ----------
def _serialize_library_item(conn, item) -> dict:
    ratings = conn.execute(
        """
        SELECT r.stars, r.comment, r.at, u.username
        FROM library_ratings r JOIN users u ON u.id = r.user_id
        WHERE r.item_id = ?
        """,
        (item["id"],),
    ).fetchall()
    verifs = conn.execute(
        """
        SELECT v.at, u.username FROM library_verifications v JOIN users u ON u.id = v.user_id
        WHERE v.item_id = ? ORDER BY v.at ASC
        """,
        (item["id"],),
    ).fetchall()
    payload_obj = json.loads(item["payload"])
    return {
        "id": item["id"],
        "title": item["title"],
        "tagline": item["tagline"] or "",
        "color": item["color"] or "",
        "author": item["author_name"],
        "authorId": item["author_id"],
        "sourceSubjectId": payload_obj.get("id"),
        "publishedAt": int(item["created_at"] * 1000),
        "updatedAt": int((item["updated_at"] or item["created_at"]) * 1000),
        "payload": payload_obj,
        "ratings": {
            r["username"]: {
                "stars": r["stars"],
                "comment": r["comment"] or "",
                "at": int(r["at"] * 1000),
            }
            for r in ratings
        },
        "verifications": [
            {"byName": v["username"], "at": int(v["at"] * 1000)} for v in verifs
        ],
    }


@app.get("/api/library")
def list_library():
    with db() as conn:
        items = conn.execute(
            "SELECT * FROM library_items ORDER BY created_at DESC"
        ).fetchall()
        return [_serialize_library_item(conn, i) for i in items]


@app.post("/api/library")
def publish(payload: dict, user=Depends(current_user)):
    item_id = "lib-" + uuid.uuid4().hex[:12]
    with db() as conn:
        conn.execute(
            """
            INSERT INTO library_items (id, author_id, author_name, title, tagline, color, payload, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?)
            """,
            (
                item_id,
                user["id"],
                user["username"],
                payload.get("name", "Untitled"),
                payload.get("tagline", ""),
                payload.get("color", ""),
                json.dumps(payload),
                time.time(),
                time.time(),
            ),
        )
        row = conn.execute("SELECT * FROM library_items WHERE id = ?", (item_id,)).fetchone()
        return _serialize_library_item(conn, row)


@app.put("/api/library/{item_id}")
def update_library(item_id: str, payload: dict, user=Depends(current_user)):
    with db() as conn:
        row = conn.execute("SELECT author_id, author_name FROM library_items WHERE id = ?", (item_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Not found")
        if row["author_name"] != user["username"]:
            raise HTTPException(403, "Forbidden")
        conn.execute(
            "UPDATE library_items SET title=?, tagline=?, color=?, payload=?, updated_at=? WHERE id=?",
            (
                payload.get("name", "Untitled"),
                payload.get("tagline", ""),
                payload.get("color", ""),
                json.dumps(payload),
                time.time(),
                item_id,
            ),
        )
        row = conn.execute("SELECT * FROM library_items WHERE id = ?", (item_id,)).fetchone()
        return _serialize_library_item(conn, row)


@app.delete("/api/library/{item_id}")
def delete_library(item_id: str, user=Depends(current_user)):
    with db() as conn:
        row = conn.execute(
            "SELECT author_id FROM library_items WHERE id = ?", (item_id,)
        ).fetchone()
        if not row:
            raise HTTPException(404, "Not found")
        if row["author_id"] != user["id"] and user["role"] != "admin":
            raise HTTPException(403, "Forbidden")
        conn.execute("DELETE FROM library_items WHERE id = ?", (item_id,))
    return {"ok": True}


@app.post("/api/library/{item_id}/rate")
def rate(item_id: str, req: RatingReq, user=Depends(current_user)):
    with db() as conn:
        if not conn.execute("SELECT 1 FROM library_items WHERE id = ?", (item_id,)).fetchone():
            raise HTTPException(404, "Not found")
        conn.execute(
            """
            INSERT INTO library_ratings (item_id, user_id, stars, comment, at) VALUES (?,?,?,?,?)
            ON CONFLICT(item_id, user_id) DO UPDATE SET stars = excluded.stars, comment = excluded.comment, at = excluded.at
            """,
            (item_id, user["id"], req.stars, req.comment, time.time()),
        )
        row = conn.execute("SELECT * FROM library_items WHERE id = ?", (item_id,)).fetchone()
        return _serialize_library_item(conn, row)


@app.delete("/api/library/{item_id}/rate")
def remove_rating(item_id: str, user=Depends(current_user)):
    with db() as conn:
        conn.execute(
            "DELETE FROM library_ratings WHERE item_id = ? AND user_id = ?",
            (item_id, user["id"]),
        )
        row = conn.execute("SELECT * FROM library_items WHERE id = ?", (item_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Not found")
        return _serialize_library_item(conn, row)


@app.post("/api/library/{item_id}/verify")
def verify(item_id: str, user=Depends(current_user)):
    require_role(user, "verifier", "admin")
    with db() as conn:
        if not conn.execute("SELECT 1 FROM library_items WHERE id = ?", (item_id,)).fetchone():
            raise HTTPException(404, "Not found")
        conn.execute(
            """
            INSERT INTO library_verifications (item_id, user_id, at) VALUES (?,?,?)
            ON CONFLICT(item_id, user_id) DO UPDATE SET at = excluded.at
            """,
            (item_id, user["id"], time.time()),
        )
        row = conn.execute("SELECT * FROM library_items WHERE id = ?", (item_id,)).fetchone()
        return _serialize_library_item(conn, row)


@app.delete("/api/library/{item_id}/verify")
def unverify(item_id: str, user=Depends(current_user)):
    require_role(user, "verifier", "admin")
    with db() as conn:
        conn.execute(
            "DELETE FROM library_verifications WHERE item_id = ? AND user_id = ?",
            (item_id, user["id"]),
        )
        row = conn.execute("SELECT * FROM library_items WHERE id = ?", (item_id,)).fetchone()
        if not row:
            raise HTTPException(404, "Not found")
        return _serialize_library_item(conn, row)


# ---------- Admin ----------
@app.get("/api/admin/users")
def list_users(user=Depends(current_user)):
    require_role(user, "admin")
    with db() as conn:
        rows = conn.execute(
            "SELECT id, username, role, created_at FROM users ORDER BY id ASC"
        ).fetchall()
        return [dict(r) for r in rows]


@app.post("/api/admin/users/{uid}/role")
def set_role(uid: int, req: RoleReq, user=Depends(current_user)):
    require_role(user, "admin")
    if req.role not in ("user", "verifier", "admin"):
        raise HTTPException(400, "Invalid role")
    with db() as conn:
        n = conn.execute("UPDATE users SET role = ? WHERE id = ?", (req.role, uid)).rowcount
        if not n:
            raise HTTPException(404, "User not found")
    return {"ok": True}


@app.delete("/api/admin/users/{uid}")
def admin_delete_user(uid: int, user=Depends(current_user)):
    require_role(user, "admin")
    if uid == user["id"]:
        raise HTTPException(400, "Use DELETE /api/me to delete your own account.")
    with db() as conn:
        conn.execute("DELETE FROM users WHERE id = ?", (uid,))
    return {"ok": True}


@app.get("/")
def root():
    return {"name": "Studydesk API", "version": "1.0"}
