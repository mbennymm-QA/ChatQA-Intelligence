# Module implementation status

The source contains 9 epics, 35 stories, 60 scenario IDs, and 70 manual test cases. The module-specific folders preserve the epic organization from the source assets. Source workbook and backlog files remain unchanged.

| Epic | Module | Stories | Scenarios | Cases | Fully automated | Partial | Blocked | Module status |
|---|---|---:|---:|---:|---:|---:|---:|---|
| EPIC-01 | Identity, Authentication & Access Control | 4 | 11 | 12 | 12 | 0 | 0 | Complete |
| EPIC-02 | Conversation Lifecycle & Ownership | 4 | 8 | 9 | 9 | 0 | 0 | Complete |
| EPIC-03 | Chat Messaging & Assistant Experience | 5 | 10 | 12 | 12 | 0 | 0 | Complete |
| EPIC-04 | LLM Provider Configuration & Resilience | 5 | 8 | 9 | 2 | 7 | 0 | Implemented; live integration is partial |
| EPIC-05 | Profile, Password & Preferences | 4 | 6 | 8 | 8 | 0 | 0 | Complete |
| EPIC-06 | Administrator Workspace & User Governance | 4 | 5 | 5 | 4 | 1 | 0 | Implemented; empty-activity state is partial |
| EPIC-07 | Persistence, Data Integrity & Migrations | 3 | 5 | 6 | 2 | 3 | 1 | Implemented; PostgreSQL blocked |
| EPIC-08 | API Validation, Diagnostics & Safe Errors | 3 | 4 | 5 | 3 | 2 | 0 | Implemented; log inspection is partial |
| EPIC-09 | Developer Setup & Automated Testability | 3 | 3 | 4 | 3 | 1 | 0 | Implemented; invalid-config startup is partial |
| **Total** | | **35** | **60** | **70** | **55** | **14** | **1** | |

## Validation results

- `npm test`: 73 passed, 1 skipped, 0 failed. There are 70 unique source cases; several cases have both UI and API coverage.
- `npm run typecheck`: passed.
- All 70 source IDs appear in test titles/tags; all 60 source scenario IDs and 35 story IDs are mapped.
- Tests use the isolated SQLite profile and deterministic Mock provider. Ollama/OpenAI-compatible provider unit tests use mocked HTTP and require no live LLM.
- TC-051 is skipped because no PostgreSQL test service/profile is configured; it is recorded as blocked, not passed.

## Partial automation and blocked items

- **Provider integration**: TC-030–TC-035 and TC-037 validate provider configuration/behavior with unit-level mocked HTTP. They do not prove a live Ollama or compatible endpoint.
- **Dashboard empty state**: TC-045 validates activity and recent-user records; the seeded database makes the empty-activity state unavailable in the standard fixture.
- **Persistence**: TC-049 and TC-068 validate across fresh API sessions/browser reload, not after restarting FastAPI. TC-052 verifies the clean migration revision, not upgrades from every prior schema.
- **Diagnostics/setup**: TC-056 checks health-response redaction, not process logs. TC-058 checks documented configuration and active provider, not startup with deliberately missing required settings.
- **PostgreSQL**: TC-051 requires an external PostgreSQL-backed test application and is skipped in the default SQLite suite.

## Source traceability notes

- TC-001–TC-060 map to the 60 source scenario IDs. TC-061–TC-070 have Jira story IDs, not scenario IDs, in the workbook's Scenario ID cells. Their original values are preserved and tagged `@TRACEABILITY-GAP`; no scenario IDs were invented.
- The workbook places supplemental status values in the Defect ID column. The source workbook is unchanged; the discrepancy remains an open source-data issue.
- The backlog's CHQA/EPIC identifiers are source-document identifiers and have not been independently confirmed as Jira-issued keys.

See `traceability.csv` for each case's source fields, tags, automation status, and execution classification.
