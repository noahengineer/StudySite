# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the app

**Frontend** — no build step. Open `Study Site.html` directly in a browser, or serve the root directory with any static file server:

```bash
python3 -m http.server 5500   # then open http://localhost:5500/Study%20Site.html
```

**Backend** — FastAPI + SQLite:

```bash
cd server
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

API docs available at `http://localhost:8000/docs`. The SQLite database (`studydesk.db`) is created automatically on first run.

## Architecture

The frontend is a **no-build-step React SPA**. All JSX is compiled in-browser by Babel Standalone. There is no npm, no webpack, no node_modules — just files loaded via `<script type="text/babel">` tags in `Study Site.html`.

All frontend modules expose their exports by assigning to `window` (e.g., `Object.assign(window, { StudyApi, ... })`). Scripts depend on load order, which is defined in `Study Site.html`.

### Frontend modules (load order matters)

| File | Role |
|---|---|
| `api.jsx` | `StudyApi` — fetch wrapper + token management. URL resolved from `window.__STUDYDESK_API__`. |
| `store.jsx` | `useApiStore` — all client state + debounced sync queue. Guest mode falls back to localStorage. |
| `blocks.jsx` | Block content system (paragraph, heading, image, table, graph) — renderers + editors. |
| `modals.jsx` | Shared modal components (new/edit subject, question editor, etc.). |
| `accounts.jsx` | Account menu, delete-account modal. |
| `auth.jsx` | `AuthSplash` — login / register / guest entry. |
| `home.jsx` | Subject list view. |
| `flashcards.jsx` | Flashcard study session. |
| `practice.jsx` | Practice quiz session. |
| `subject.jsx` | Subject detail view — tabs for Notes, Flashcards, Practice. |
| `utilities.jsx` | Tools view (timer, etc.). |
| `progress.jsx` | Progress overview across subjects. |
| `library.jsx` | Public subject library — browse, rate, verify, adopt. |
| `admin.jsx` | Admin user-management table. |
| `app.jsx` | `App` root, `AuthedApp`, `Topbar`. Mounts to `#root`. |

### Routing

State-based, not URL-based. `AuthedApp` holds a `view` object `{ name, subjectId }` and renders the matching view directly. Navigation is function calls (`openSubject`, `backHome`, etc.), not links.

### State management

`useApiStore` (in `store.jsx`) is the single source of truth for subjects and progress. It:
- Loads data from the API on mount (or from localStorage in guest mode).
- Exposes mutation methods (`addSubject`, `updateSection`, `addFlashcard`, etc.) that update local state immediately and enqueue a debounced (400 ms) `PUT` to the server.
- Coalesces rapid writes to the same resource key so only one request fires per burst.
- Reports sync status via `SyncBus` (observed with `useSyncState`).

### Data model

A **subject** contains three content lists:
- `sections` — notes, each section has `blocks` (paragraph / heading / image / table / graph) or a legacy `body` string.
- `flashcards` — `{ front, back }` pairs.
- `practice` — questions with `type` (`mc` = multiple choice, `tf` = true/false), `choices`, `answer`, `explanation`, `difficulty`.

**Progress** is stored separately per `(user, subjectId)` and tracks `readSections`, `learnedCards`, and `practiceAttempts`.

### API URL configuration

Override the API base URL by setting `window.__STUDYDESK_API__` in the `<head>` of `Study Site.html` before any scripts load. Defaults to `http://localhost:8000` for local development and `${origin}/api` in production.

### Backend

`server/main.py` is the entire backend — a single FastAPI file. All routes follow the pattern in `server/README.md`. The first registered user automatically becomes `admin`. Passwords are hashed with PBKDF2-HMAC-SHA256 (200k iterations + per-user salt). Tokens are opaque random strings stored in the `tokens` table.

Override the database path with the `DB_PATH` environment variable.
