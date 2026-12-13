# ChatQA Intelligence

ChatQA Intelligence is a locally runnable chat application built with React, TypeScript, FastAPI, SQLAlchemy, Alembic, and PostgreSQL. It uses a local Ollama model by default and retains a deterministic mock provider for development and automated tests. The browser never communicates directly with Ollama.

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
    providers/     ChatProvider protocol, mock, Ollama and compatible providers, and provider factory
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

## Quick start (Ollama + SQLite)

Install Ollama and download the configured model using the Windows instructions below before sending chat messages. SQLite is the default development database.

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

## Ollama local AI provider

The backend uses Ollama's official Python client and local chat API. The default configuration is `LLM_PROVIDER=ollama`, `OLLAMA_BASE_URL=http://localhost:11434`, and `OLLAMA_MODEL=llama3.2`. Ollama runs locally, so this setup does not require an API key. The backend sends bounded conversation history and persists the assistant response and provider/model metadata as before.

### Windows setup

1. Install Ollama for Windows from [ollama.com/download](https://ollama.com/download).
2. Start the Ollama application. If it is not already running, start the service in a PowerShell terminal with `ollama serve` and leave that terminal open.
3. Download the default model:

   ```powershell
   ollama pull llama3.2
   ```

4. Verify it is installed:

   ```powershell
   ollama list
   ```

5. From the project root, create the backend environment file:

   ```powershell
   Copy-Item .\backend\.env.example .\backend\.env
   ```

   The template already selects Ollama. To use another model, change `OLLAMA_MODEL` in `backend/.env` and download it with `ollama pull <model-name>`. Change `OLLAMA_BASE_URL` if the Ollama service is not at the default local address. No API key is needed.

6. Start or restart FastAPI from the backend directory:

   ```powershell
   Set-Location .\backend
   .\.venv\Scripts\Activate.ps1
   uvicorn app.main:app --reload
   ```

7. In a second PowerShell terminal, run the frontend:

   ```powershell
   Set-Location .\frontend
   npm install
   npm run dev
   ```

8. Open `http://localhost:5173`, sign in, and send a chat message. `GET http://localhost:8000/api/health` reports the selected provider and model, and whether the backend `.env` file exists. It does not make a live Ollama request; sending a chat message tests the connection.

If Ollama is unavailable or the model is missing, the backend returns a clear error and does not switch to mock mode. Automated tests use mocked HTTP responses and do not require Ollama to be installed or running. To intentionally use the deterministic mock provider, set `LLM_PROVIDER=mock` in `backend/.env` and restart FastAPI. The generic `openai_compatible` provider is also retained for other gateways; it uses `LLM_API_KEY`, `LLM_BASE_URL`, and `LLM_MODEL`.

`.env` files are ignored by Git (`.env.example` is the checked-in template). Do not put provider credentials in frontend environment variables, source files, logs, or browser requests.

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
| `GET` | `/api/health` | Health check and non-secret provider/key/env-file diagnostics |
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

- `MockChatProvider` returns deterministic demo responses and does not call an LLM or external service.
- Ollama requires the local service to be running and the configured model to be downloaded; the provider does not fabricate a response when either is unavailable.
- The seed command creates one administrator and a small sample conversation; it does not provision demo credentials.
- There is no email verification, password-reset email workflow, refresh-token rotation, or production deployment configuration.
- SQLite is suitable for local development. Use PostgreSQL for multi-user or deployment testing.


## UI overview

The current interface includes the following primary screens. See [UI overview and screenshot asset guide](docs/ui-overview.md) for the screen-by-screen walkthrough and recommended screenshot filenames.

- **Authentication:** sign-in and account registration.
- **Workspace:** conversation sidebar, search, new conversation, starter prompts, and provider/model indicator.
- **Conversation:** user and assistant message presentation, composer, and response status.
- **Settings:** profile name, password update, appearance preference, and account details.


## QA execution results (2026-12-13)

A documented analysis of the supplied combined report is available at [QA run analysis](reports/qa-run-2026-12-13-analysis.md).

- Playwright: **75 passed, 0 failed, 1 skipped** (76 reported; 100% of non-skipped tests).
- Captured response evaluation: **2 pass, 3 fail, 3 review required** across 8 deterministic-mock responses.
- Automation mapping: **35/35 stories**, **60/60 scenarios**, and **69/70 cases fully or partially automated** (55 full, 14 partial, 1 blocked).
- **Caveat:** quality evaluation used a deterministic mock provider; defect rows are synthetic demo data, not Jira-exported defects. See the analysis for methodology and limitations.
