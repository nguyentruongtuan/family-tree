# Family Tree

Build a family tree, invite relatives to claim their place in it, and publish it as a public website.

- **API:** Python + FastAPI, MongoDB (`backend/`)
- **UI:** React + Vite + shadcn/ui, React Flow + dagre for the chart (`frontend/`)
- **Auth:** Firebase Authentication (Google, Facebook, email/password)

## Features

| Requirement | Where |
| --- | --- |
| Sign up / sign in with Google, Facebook, email | `frontend/src/pages/AuthPage.tsx`, `frontend/src/lib/auth.tsx`; tokens verified in `backend/app/auth.py` |
| Create your own family trees | Dashboard → **New tree** |
| Add people (name, age, email, social links, photo) and relationships (parents, spouses) | Tree page → **Add person**, or a person's **⋯** menu → Add parent / spouse / child |
| Invite another user as a person in the tree | **⋯** → *Invite as member*. Creates a link (`/invite/<token>`); the invitee also sees it on their dashboard. They must sign in with the invited email. Accepting links that person to their account and gives them view access. |
| Click a linked person → their profile | Clicking a card with the *Member* badge opens `/users/<id>` |
| Family tree chart | `frontend/src/components/tree/` (couples meet at a junction; children hang below) |
| Photo fallback: node photo → linked user's avatar → placeholder | Resolved by the API (`avatar_url` in `backend/app/services.py`), placeholder in `PersonAvatar.tsx` |
| Public share link | Tree page → **Share** → *Create public link* → `/p/<slug>`, viewable without signing in. Emails are never included publicly. |

Permissions: the tree owner can edit; users linked to a person in the tree can view it; anyone can view a tree with a public link.

## Run everything with Docker

```bash
cp .env.example .env   # fill in the Firebase values (see "Firebase" below)
docker compose up -d --build
```

Open http://localhost:8090 (change with `WEB_PORT`; keep `FRONTEND_URL` in step). This starts:

- `mongo` — MongoDB 7, data in the `mongo-data` volume (also published on `MONGO_PORT`, default 27017)
- `api` — the FastAPI app; uploaded photos are kept in the `uploads` volume
- `web` — the built UI served by nginx, which also proxies `/api` and `/uploads` to `api`

The `VITE_*` values are baked into the UI at build time, so rebuild (`--build`) after changing them. To try it without Firebase, set `AUTH_DEV_MODE=true` in `.env` (local only).

## Local development setup

### 1. Firebase

1. Create a Firebase project and add a **Web app**.
2. In **Authentication → Sign-in method**, enable *Email/Password*, *Google* and *Facebook* (Facebook needs an app ID/secret from developers.facebook.com, with Firebase's OAuth redirect URI added there).
3. Add `localhost` (and your production domain) under **Authentication → Settings → Authorized domains**.

### 2. MongoDB

```bash
docker compose up -d mongo
```

### 3. API

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env   # set FIREBASE_PROJECT_ID
.venv/bin/uvicorn app.main:app --reload --port 8000
```

Uploaded photos are stored in `UPLOAD_DIR` (default `backend/uploads/`) and served at `/uploads/...`.

### 4. UI

```bash
cd frontend
npm install
cp .env.example .env   # fill VITE_FIREBASE_* from the Firebase web app config
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` and `/uploads` to the API on port 8000. For a deployed API on another origin, set `VITE_API_URL` and the API's `FRONTEND_URL` (used for CORS and invite links).

### Local development without Firebase

Set `AUTH_DEV_MODE=true` in `backend/.env` and `VITE_AUTH_DEV_MODE=true` in `frontend/.env` (leave the Firebase variables empty). The sign-in page then signs you in with just a name and email. **Never enable this in production** — the API would accept unsigned tokens.

## Tests

```bash
cd backend && .venv/bin/pytest
```

The tests need MongoDB on `localhost:27017` and use a throwaway `family_tree_test` database.

```bash
cd frontend && npm run build
```

## API overview

All routes are under `/api` and take `Authorization: Bearer <Firebase ID token>` unless noted.

- `GET/PATCH /me`, `POST/DELETE /me/avatar`
- `GET /users/{id}` — public profile (auth optional; lists trees the viewer can also see)
- `GET/POST /trees`, `GET/PATCH/DELETE /trees/{id}`, `POST/DELETE /trees/{id}/share`
- `POST /trees/{id}/nodes`, `PATCH/DELETE /trees/{id}/nodes/{nodeId}`, `POST/DELETE .../photo`, `DELETE .../link`
- `POST/DELETE /trees/{id}/nodes/{nodeId}/invite`, `GET /invitations`, `GET /invitations/{token}`, `POST /invitations/{token}/accept|decline`
- `GET /public/trees/{slug}` — no auth

Interactive docs: http://localhost:8000/docs
