# ChatQA Intelligence Playwright Framework

## Analysis baseline

The source of truth is the supplied Jira backlog/scenario document and manual-test workbook. Their source assets remain unchanged.

- The backlog contains 9 proposed epics and 35 stories. `EPIC-*` and `CHQA-*` identifiers are temporary references in the document, not verified Jira-issued keys.
- The source catalogue contains 60 scenarios, `TS-AUTH-01` through `TS-DEV-03`.
- The workbook contains 70 manual cases. `TC-001` through `TC-060` map one-to-one to the 60 scenario IDs.
- `TC-061` through `TC-070` contain a `CHQA-*` story ID in the Scenario ID field instead of a `TS-*` ID. Their scenario links are unresolved and are preserved as supplied.
- The workbook marks the first 60 cases `Not Run` in Status. For the ten supplemental cases, Status is blank and `Not Run` appears in Defect ID. The traceability report preserves this source layout and flags it rather than correcting it.
- The workbook Read Me says its initial 60 cases use generic step/data templates requiring implementation-specific refinement. The supplemental ten cases provide more specific steps and data descriptions.

## Application inspection

The application has no existing Playwright configuration or frontend test script. The frontend is React/TypeScript/Vite; the backend is FastAPI/SQLAlchemy. Existing backend unit tests use `unittest`.

Inspected user-facing locators are existing accessible labels, buttons, headings, and routes. The authentication page provides labelled Full name, Email address, and Password fields; the chat workspace provides a labelled message composer and existing Sign out control. No application test IDs or application API changes are required.

Relevant API routes include:

- Authentication: `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- Conversations/messages: `/api/conversations` and `/api/conversations/{id}/messages`
- Profile/preferences: `/api/profile`, `/api/profile/password`, `/api/profile/settings`
- Administration: `/api/admin/dashboard`, `/api/admin/users`, `/api/admin/users/{id}/status`, `/api/admin/conversations`
- Provider diagnostics: `GET /api/health`

## Implemented framework structure

```text
qa-automation/
  .env.example
  .gitignore
  package.json
  package-lock.json
  tsconfig.json
  playwright.config.ts
  ARCHITECTURE.md
  README.md
  reports/
    traceability.csv
    coverage-report.md
    module-status.md
  scripts/
    global-teardown.ts
    start-isolated-backend.ps1
  src/
    api/chatqa-client.ts
    config/env.ts
    data/
      auth-helpers.ts
      user-factory.ts
    fixtures/base.fixture.ts
    pages/auth.page.ts
    pages/workspace.page.ts
    utils/backend-process.ts
    utils/jwt.ts
    utils/traceability.ts
  tests/
    api/epic-01-identity/
    api/epic-02-conversations/
    api/epic-03-chat/
    api/epic-04-llm/
    api/epic-05-profile/
    api/epic-06-admin/
    api/epic-07-persistence/
    api/epic-08-api-diagnostics/
    api/epic-09-setup/
    ui/epic-01-identity/
    ui/epic-02-conversations/
    ui/epic-03-chat/
    ui/epic-05-profile/
    ui/epic-06-admin/
    ui/epic-07-persistence/
```

Each module has its own API and/or UI folder. Modules without a meaningful browser flow use API/provider tests only. Test code and helpers remain separate from application source.

## Epic-to-automation mapping

| Source epic/module | Stories | Scenarios | Cases | Fully automated | Partial | Blocked |
|---|---:|---:|---:|---:|---:|---:|
| EPIC-01 Identity, Authentication & Access Control | 4 | 11 | 12 | 12 | 0 | 0 |
| EPIC-02 Conversation Lifecycle & Ownership | 4 | 8 | 9 | 9 | 0 | 0 |
| EPIC-03 Chat Messaging & Assistant Experience | 5 | 10 | 12 | 12 | 0 | 0 |
| EPIC-04 LLM Provider Configuration & Resilience | 5 | 8 | 9 | 2 | 7 | 0 |
| EPIC-05 Profile, Password & Preferences | 4 | 6 | 8 | 8 | 0 | 0 |
| EPIC-06 Administrator Workspace & User Governance | 4 | 5 | 5 | 4 | 1 | 0 |
| EPIC-07 Persistence, Data Integrity & Migrations | 3 | 5 | 6 | 2 | 3 | 1 |
| EPIC-08 API Validation, Diagnostics & Safe Errors | 3 | 4 | 5 | 3 | 2 | 0 |
| EPIC-09 Developer Setup & Automated Testability | 3 | 3 | 4 | 3 | 1 | 0 |
| **Total** | **35** | **60** | **70** | **55** | **14** | **1** |

## Isolation and execution strategy

- The default Playwright run starts a dedicated backend on port 8123 and Vite on port 5174. It uses a fresh SQLite database under the ignored `qa-automation/.artifacts/` directory, a generated test-only JWT signing secret, and `LLM_PROVIDER=mock`.
- Per-run credentials and a generated diagnostic-secret marker are shared through an ignored runtime JSON file so the seed process, test workers, and health-redaction tests use matching values. Global teardown removes that file; credentials are not logged or included in reports.
- The existing application on ports 8000/5173 and the user's configured database are not reused or modified.
- Unique generated users/passwords are used for each test. The seeded admin credentials are generated for the test process and are not printed.
- UI and API tests are separate Playwright projects. Browser tests use existing accessible labels/roles/routes; API tests use the current endpoints.
- External-app mode is opt-in. Admin and expired-token tests are skipped when the required test-only credentials/secrets are not supplied.
- Live Ollama or compatible-provider calls are not part of the default suite. Any live model check must be separately enabled and should assert transport/shape, not an exact nondeterministic answer.
- PostgreSQL test TC-051 is skipped unless an external application reports `E2E_DATABASE_KIND=postgresql`; it is reported as blocked, not passed.
- Traces, screenshots, videos, and HTML reports are retained for failures. Test data uses throwaway accounts; never configure production credentials.

## Risks and open questions

1. Confirm the intended `TS-*` scenario links for supplemental cases `TC-061`–`TC-070`; their current Scenario ID cells contain story IDs.
2. Correct the supplemental cases' Status/Defect ID column alignment in the source workbook separately if desired. Automation will not rewrite that asset.
3. The first 60 manual cases have generic starter steps and test-data guidance; the implemented tests specialize those cases against inspected UI/API behavior while preserving source wording.
4. TC-049 and TC-068 verify persistence after fresh API sessions and browser reload, but do not restart FastAPI. TC-052 verifies the clean database revision, not an upgrade from every historical schema.
5. PostgreSQL and live LLM endpoints are environment-dependent. Provider unit cases use mocked HTTP; selected provider cases are therefore classified as partial where end-to-end/live integration is not exercised.
6. The supplied requirements contain no deterministic AI-quality rubric or reference answers. AI quality scoring is therefore not invented; functional provider tests check documented transport and response behavior.

## Implementation and execution status

All nine source modules have separate traceable automation folders. The full suite completed with 73 Playwright tests passed, one PostgreSQL test skipped, and zero failures; the TypeScript check passed. Some manual cases remain partially automated or blocked for the limits above. See `reports/coverage-report.md`, `reports/module-status.md`, and `reports/traceability.csv` for row-level outcomes.
