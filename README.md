# ChatQA Intelligence

ChatQA Intelligence is a locally runnable chat application built with React, TypeScript, FastAPI, SQLAlchemy, Alembic, and PostgreSQL. The initial assistant uses a **deterministic local mock provider**; it is not a real AI model. The provider interface is isolated so a real model provider can be added later without changing the chat API.

## Features

- Email/password registration and login, hashed passwords, signed JWT bearer tokens, protected routes, and administrator role checks.
- Persisted conversations, message history, rename/delete, search, Markdown responses, retry on request failure, and responsive chat workspace.
- User profile, password change, and persisted light/dark/system theme preferences.
- Administrator overview, account list/status management, and conversation overview.
- REST API with validation, pagination, consistent error envelopes, ownership checks, request logging, and Swagger documentation.
- Alembic initial migration, PostgreSQL Docker Compose service, plus SQLite for quick local development when Docker is unavailable.

## Architecture

```text
backend/
  app/
    core/          configuration and password/JWT security
    providers/     ChatProvider protocol and deterministic MockChatProvider
    routers/       authentication, conversations, profile, administration
    repositories/  shared user and conversation data access
    services/      conversation response orchestration
    database.py    SQLAlchemy engine and session dependency
    models.py      normalized SQLAlchemy entities
    schemas.py     Pydantic request/response contracts
  migrations/      Alembic environment and initial schema migration
  scripts/         environment-driven development seed command
frontend/
  src/
    components/    protected routes, sidebar, notifications
    contexts/      authenticated user and theme state
    pages/         login, registration, chat, settings, administration
    services/      typed API client
    types/         frontend API contracts
docker-compose.yml PostgreSQL service
```

## Requirements

- Python 3.10+
- Node.js 20+
- Docker Desktop only if you want PostgreSQL locally. SQLite is the default development database.

## Quick start (SQLite)

### Backend

In PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
alembic upgrade head
uvicorn app.main:app --reload
```

The API is at `http://localhost:8000`; interactive docs are at `http://localhost:8000/docs`. With no `JWT_SECRET_KEY` configured, development generates an ephemeral key at process start and prints a warning. Set a long random key in `backend/.env` to keep tokens valid across restarts. Production mode refuses to start token operations without a configured key.

### Frontend

In a second PowerShell terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`, register an account, and start chatting. The Vite development server proxies `/api` requests to `http://localhost:8000`. Chat and account data are stored by the backend database; the browser stores only the bearer token.

## PostgreSQL

Copy the root environment example and replace the placeholder password with a long random local password:

```powershell
Copy-Item .env.example .env
```

Start the database from the project root:

```powershell
docker compose up -d postgres
```

Then set `DATABASE_URL` in `backend/.env` to:

```dotenv
DATABASE_URL=postgresql+psycopg://chatqa:your-password@localhost:5432/chatqa
JWT_SECRET_KEY=replace-with-a-long-random-signing-key
FRONTEND_ORIGIN=http://localhost:5173
APP_ENV=development
```

Run `alembic upgrade head` from `backend/` after changing the database URL. The Compose service is database-only; run the API and frontend with the commands above. Docker Compose is not available in every environment.

## Development seed data

After migrations, create a development administrator and a sample conversation by setting credentials in the current terminal and running the seed script from `backend/`:

```powershell
$env:SEED_ADMIN_EMAIL = "admin@example.com"
$env:SEED_ADMIN_PASSWORD = "set-a-long-unique-password"
python -m scripts.seed
```

The seed command requires a password with at least 12 characters. It does not contain a default administrator password or credentials.

## API overview

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/auth/register` | Register a regular account |
| `POST` | `/api/auth/login` | Issue bearer token |
| `GET` | `/api/auth/me` | Current account |
| `GET/POST` | `/api/conversations` | List/search or create conversations |
| `GET/PATCH/DELETE` | `/api/conversations/{id}` | View, rename, or delete an owned conversation |
| `GET/POST` | `/api/conversations/{id}/messages` | Read history or send a message |
| `GET/PATCH` | `/api/profile` | Read or update profile name |
| `PUT` | `/api/profile/password` | Change password |
| `PUT` | `/api/profile/settings` | Persist theme preference |
| `GET` | `/api/admin/dashboard` | Administrator metrics and recent activity |
| `GET` | `/api/admin/users` | Paginated account list |
| `PATCH` | `/api/admin/users/{id}/status` | Enable or disable an account |
| `GET` | `/api/admin/conversations` | Paginated conversation overview |

Conversation endpoints verify ownership and return `404` for another user’s conversation. New registrations always receive the regular user role; administrator access is granted only through trusted server-side setup such as the seed script.

## Limitations

- `MockChatProvider` returns deterministic, topic-aware demo responses and does not call an LLM or external service.
- The seed command creates one administrator and a small sample conversation; it does not provision demo credentials.
- There is no email verification, password-reset email workflow, refresh-token rotation, or production deployment configuration.
- SQLite is suitable for local development. Use PostgreSQL for multi-user or deployment testing.
