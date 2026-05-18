# Studydesk Server

FastAPI + SQLite backend for the Studydesk study app.

## Quick start (local)

```bash
cd server
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

The API will be available at `http://localhost:8000`. The interactive docs live at `http://localhost:8000/docs`.

A SQLite database file `studydesk.db` is created automatically in the working directory on first run.

## Deploy

Any host that can run a Python ASGI app works. Example with uvicorn directly:

```bash
uvicorn main:app --host 0.0.0.0 --port 8000
```

Behind nginx, set `proxy_pass http://127.0.0.1:8000;` and forward `Authorization`.

You can override the DB file location with the `DB_PATH` environment variable, e.g. `DB_PATH=/var/lib/studydesk/data.db uvicorn main:app ...`.

## Hooking up the client

Open `Study Site.html` and edit the `API_BASE_URL` constant near the top of the page (look for `window.__STUDYDESK_API__`) to point at your server. Examples:

- `http://localhost:8000` (local dev)
- `https://study.example.com/api` (production, with nginx routing `/api` to FastAPI)

For browsers to talk to the API from a different origin, the server is set up to allow all origins (`CORSMiddleware`). Tighten this in `main.py` if you want to lock down origins.

## How it works

### Users & roles
- `POST /api/auth/register` creates a user. **The very first user becomes `admin`.** Subsequent users start as `user`.
- Admins see a "Manage users" panel where they can promote/demote anyone to `user`, `verifier`, or `admin`.
- Only `verifier` and `admin` accounts can mark library items as verified.

### Data
Everything per-user is keyed off the bearer token:
- `subjects`, `progress`, `utilities` — private per-user
- `library_items` — public read; only the author or an admin can delete; only verifiers/admins can verify
- `library_ratings` — one per user per item, editable any time

### Tokens
Tokens are random opaque strings stored server-side. Logout deletes the token. Account deletion cascades and removes all owned data.

### Passwords
Hashed with PBKDF2-HMAC-SHA256 (200k iterations) + per-user random salt. No external dependencies needed.

## Endpoint reference

| Method | Path | Auth | Body |
|---|---|---|---|
| `POST` | `/api/auth/register` | — | `{ username, password }` |
| `POST` | `/api/auth/login` | — | `{ username, password }` |
| `POST` | `/api/auth/logout` | bearer | — |
| `GET`  | `/api/me` | bearer | — |
| `DELETE` | `/api/me` | bearer | — (deletes your account + data) |
| `GET`  | `/api/subjects` | bearer | — |
| `PUT`  | `/api/subjects/{id}` | bearer | full subject doc |
| `DELETE` | `/api/subjects/{id}` | bearer | — |
| `GET`  | `/api/progress` | bearer | — |
| `PUT`  | `/api/progress/{subjectId}` | bearer | progress doc |
| `GET`  | `/api/utilities` | bearer | — |
| `PUT`  | `/api/utilities` | bearer | utilities doc |
| `GET`  | `/api/library` | — | — |
| `POST` | `/api/library` | bearer | subject payload |
| `DELETE` | `/api/library/{id}` | bearer (author or admin) | — |
| `POST` | `/api/library/{id}/rate` | bearer | `{ stars, comment }` |
| `DELETE` | `/api/library/{id}/rate` | bearer | — |
| `POST` | `/api/library/{id}/verify` | bearer (verifier/admin) | — |
| `DELETE` | `/api/library/{id}/verify` | bearer (verifier/admin) | — |
| `GET`  | `/api/admin/users` | bearer (admin) | — |
| `POST` | `/api/admin/users/{id}/role` | bearer (admin) | `{ role: "user" \| "verifier" \| "admin" }` |
| `DELETE` | `/api/admin/users/{id}` | bearer (admin) | — |
