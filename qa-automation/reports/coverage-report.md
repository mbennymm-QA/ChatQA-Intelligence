# Automation coverage report

## Source baseline

The Jira backlog/scenario document and manual workbook are the read-only source of truth. They contain 9 epics, 35 stories, 60 scenarios, and 70 manual cases. The source assets are unchanged.

The source links TC-001–TC-060 one-to-one with the 60 scenario IDs. TC-061–TC-070 list Jira story IDs in the Scenario ID field; those links remain unresolved in `traceability.csv` and are marked `@TRACEABILITY-GAP`.

## Coverage summary

| Measure | Count | Coverage |
|---|---:|---:|
| Jira stories mapped to automation | 35 / 35 | 100% |
| Test scenarios mapped to automation | 60 / 60 | 100% |
| Manual cases fully automated | 55 / 70 | 78.6% |
| Manual cases partially automated | 14 / 70 | 20.0% |
| Manual cases blocked | 1 / 70 | 1.4% |
| Fully or partially automated | 69 / 70 | 98.6% |

Partially automated means a deterministic portion has an executable test, while an explicitly noted environment or workflow step remains unverified. Blocked means no valid result was obtained for the case in the current environment.

## Module coverage

| Epic/module | Stories | Scenarios | Cases | Full | Partial | Blocked | Full coverage |
|---|---:|---:|---:|---:|---:|---:|---:|
| EPIC-01 Identity, Authentication & Access Control | 4 | 11 | 12 | 12 | 0 | 0 | 100% |
| EPIC-02 Conversation Lifecycle & Ownership | 4 | 8 | 9 | 9 | 0 | 0 | 100% |
| EPIC-03 Chat Messaging & Assistant Experience | 5 | 10 | 12 | 12 | 0 | 0 | 100% |
| EPIC-04 LLM Provider Configuration & Resilience | 5 | 8 | 9 | 2 | 7 | 0 | 22.2% |
| EPIC-05 Profile, Password & Preferences | 4 | 6 | 8 | 8 | 0 | 0 | 100% |
| EPIC-06 Administrator Workspace & User Governance | 4 | 5 | 5 | 4 | 1 | 0 | 80.0% |
| EPIC-07 Persistence, Data Integrity & Migrations | 3 | 5 | 6 | 2 | 3 | 1 | 33.3% |
| EPIC-08 API Validation, Diagnostics & Safe Errors | 3 | 4 | 5 | 3 | 2 | 0 | 60.0% |
| EPIC-09 Developer Setup & Automated Testability | 3 | 3 | 4 | 3 | 1 | 0 | 75.0% |

## Case-level partial and blocked coverage

- **Partial, EPIC-04**: TC-030–TC-035 and TC-037 use provider-level mocked HTTP/unit coverage rather than live provider/API integration.
- **Partial, EPIC-06**: TC-045 verifies recent activity and users; the default seeded database cannot demonstrate the empty-activity state.
- **Partial, EPIC-07**: TC-049 and TC-068 verify new API sessions/reload, not a FastAPI process restart. TC-052 checks the clean Alembic revision, not historical upgrade paths.
- **Partial, EPIC-08**: TC-056 verifies health-response secret redaction, not process logs. TC-067 verifies generated secret markers and sanitized provider errors, but not external service logs.
- **Partial, EPIC-09**: TC-058 verifies documented environment configuration and selected provider, not application startup with intentionally missing settings.
- **Blocked, EPIC-07**: TC-051 requires a PostgreSQL-backed test application. The default isolated suite is SQLite; the case was skipped and is not reported as passed.

## Execution results

Final full-suite command: `npm test`

- Playwright: 73 passed, 1 skipped, 0 failed.
- TypeScript: `npm run typecheck` passed.
- One skipped test is the PostgreSQL-only TC-051; the other 73 executions used isolated SQLite and deterministic Mock behavior.
- Backend provider test suites are invoked from Playwright with `unittest` and mocked HTTP; normal test execution does not require Ollama or live LLM calls.
- The HTML report and failure artifacts are generated under ignored `playwright-report/` and `test-results/`.

## Traceability and limitations

- All 70 source manual-case IDs, all 60 source scenario IDs, and all 35 story IDs are tagged.
- Four cases have both UI and API test executions; therefore 74 total test executions (73 passed plus 1 skipped) map to 70 unique manual cases.
- No source-defined deterministic AI-quality rubric exists. No extra response-quality score or exact live-model response assertion was invented.
- Original workbook scenario-link and supplemental Status/Defect ID alignment discrepancies remain open; the source files were not edited.
- PostgreSQL, actual FastAPI restart verification, live Ollama, and live compatible-provider integrations need explicitly configured service profiles.
