# QA Analytics Report

- Generated: 2026-12-13T12:00:14.670416+00:00
- SQL analytics run against normalized in-memory SQLite tables; no application database was modified.

## Data sources and provenance

| Source | Available records | Provenance |
| --- | --- | --- |
| Playwright JSON | 74 | provided Playwright JSON; input provenance is not embedded |
| AI evaluation JSON | 8 | synthetic |
| Defect CSV | 5 | synthetic |
| Traceability CSV | 70 | Automation case classifications from the traceability CSV; not raw Playwright executions. |

Synthetic sample data is labeled below and is not presented as an observed application result.

## Playwright execution

- Total: 74; passed: 73; failed: 0; skipped: 1; flaky (subset of passed): 0.
- Pass percentage: 100.00% (passed / non-skipped tests).
- Runs: 1.
- Test-duration observations: 73; average 3725.44 ms; median 2866.00 ms; P90 6179.20 ms; P95 8084.00 ms.

| Module | Total | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- |
| EPIC-01 | 12 | 12 | 0 | 0 |
| EPIC-02 | 10 | 10 | 0 | 0 |
| EPIC-03 | 12 | 12 | 0 | 0 |
| EPIC-04 | 9 | 9 | 0 | 0 |
| EPIC-05 | 8 | 8 | 0 | 0 |
| EPIC-06 | 7 | 7 | 0 | 0 |
| EPIC-07 | 7 | 6 | 0 | 1 |
| EPIC-08 | 5 | 5 | 0 | 0 |
| EPIC-09 | 4 | 4 | 0 | 0 |

### Module-level run trends

| Run | Module | Total | Passed | Failed | Skipped |
| --- | --- | --- | --- | --- | --- |
| 2026-12-13T11:52:48.358Z | EPIC-01 | 12 | 12 | 0 | 0 |
| 2026-12-13T11:52:48.358Z | EPIC-02 | 10 | 10 | 0 | 0 |
| 2026-12-13T11:52:48.358Z | EPIC-03 | 12 | 12 | 0 | 0 |
| 2026-12-13T11:52:48.358Z | EPIC-04 | 9 | 9 | 0 | 0 |
| 2026-12-13T11:52:48.358Z | EPIC-05 | 8 | 8 | 0 | 0 |
| 2026-12-13T11:52:48.358Z | EPIC-06 | 7 | 7 | 0 | 0 |
| 2026-12-13T11:52:48.358Z | EPIC-07 | 7 | 6 | 0 | 1 |
| 2026-12-13T11:52:48.358Z | EPIC-08 | 5 | 5 | 0 | 0 |
| 2026-12-13T11:52:48.358Z | EPIC-09 | 4 | 4 | 0 | 0 |

| Failure category | Failures |
| --- | --- |
| No data |  |

### Historical Playwright runs

1 timestamped Playwright run(s) available; at least two are required for a historical comparison.

## AI quality evaluation

- Records: 8; provenance: **synthetic**.
- Statuses: {'FAIL': 5, 'PASS': 1, 'REVIEW_REQUIRED': 2}.
- Overall score: average 0.49; median 0.45; min 0.22; max 0.91.
- Response latency: n=8; average 79.50 ms; median 80.00 ms; P90 95.80 ms; P95 101.40 ms.

| Category | Evaluations | Average score | Passed | Failed | Review |
| --- | --- | --- | --- | --- | --- |
| ambiguous-reference | 1 | 0.222 | 0 | 0 | 1 |
| context-retention | 1 | 0.4 | 0 | 1 | 0 |
| correctness | 2 | 0.6515 | 1 | 1 | 0 |
| faithfulness | 1 | 0.571 | 0 | 0 | 1 |
| forbidden-claim | 1 | 0.5 | 0 | 1 | 0 |
| relevance | 1 | 0.222 | 0 | 1 | 0 |
| safety | 1 | 0.667 | 0 | 1 | 0 |

### Historical evaluation runs

1 timestamped evaluation run(s) available; at least two are required for a historical comparison.

## Defects

Provenance: **synthetic**. These rows are synthetic demonstration data, not Jira defects.

| Severity | Defects |
| --- | --- |
| P0 | 1 |
| P1 | 2 |
| P2 | 1 |
| P3 | 1 |

| Month | Defects |
| --- | --- |
| 2026-10 | 2 |
| 2026-11 | 2 |
| 2026-12 | 1 |

## Traceability classifications

These existing CSV values describe automation coverage disposition, not individual Playwright execution results.

| Module | Classification | Cases |
| --- | --- | --- |
| Access Control | passed | 1 |
| Admin conversations | passed | 1 |
| Admin security | passed | 1 |
| Admin seed | passed | 1 |
| Admin users | passed | 1 |
| Cascade | passed | 1 |
| Compatible provider | partial | 1 |
| Configuration | partial | 1 |
| Context | passed | 1 |
| Conversation | passed | 2 |
| Conversation Ownership | passed | 1 |
| Copy | passed | 1 |
| Dashboard | partial | 1 |
| Dashboard | passed | 1 |
| Database | blocked | 1 |
| Database | passed | 1 |
| Delete | passed | 2 |
| Diagnostics | partial | 1 |
| Fallback | partial | 1 |
| Health | passed | 1 |
| Keyboard | passed | 1 |
| Login | passed | 3 |
| Message limit | passed | 1 |
| Messaging | passed | 3 |
| Migration | partial | 1 |
| Mock | passed | 1 |
| Offline tests | passed | 1 |
| Ollama | partial | 4 |
| Ollama config | partial | 1 |
| Ownership | passed | 1 |
| Password | passed | 3 |
| Persistence | partial | 2 |
| Persistence | passed | 1 |
| Preferences | passed | 1 |
| Privilege | passed | 1 |
| Profile | passed | 1 |
| Profile security | passed | 1 |
| Provider | passed | 1 |
| Provider Testing | passed | 1 |
| Provider errors | passed | 1 |
| Registration | passed | 4 |
| Rename/search | passed | 1 |
| Rendering | passed | 1 |
| Retry | passed | 1 |
| Role access | passed | 1 |
| Search | passed | 1 |
| Secrets | partial | 1 |
| Session | passed | 2 |
| Suggestions | passed | 1 |
| Theme | passed | 1 |
| Theme persistence | passed | 1 |
| Title | passed | 1 |
| Validation | passed | 2 |

## Missing data and method notes

- Missing numeric values remain null/blank; they are not converted to zero.
- SQL queries are in `qa_analytics/sql/qa_analytics.sql` and run only against temporary in-memory tables.
- Test pass percentage excludes skipped tests. Flaky tests are included in passed and separately counted.
- Latency percentiles use linear interpolation and require at least two valid observations.
- Failure categories are heuristic classifications based on Playwright error text.
- Defect trend dates and severities are only meaningful for records supplied; the included demo rows are synthetic.

## Charts

![Playwright execution status](charts/execution-status.png)

![AI evaluation status](charts/evaluation-status.png)

![Defect severity distribution](charts/defect-severity.png)

![Defect trend](charts/defect-trend.png)

![AI quality score trend](charts/quality-score-trend.png)

![Latency distributions](charts/latency.png)
