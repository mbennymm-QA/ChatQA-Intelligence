# ChatQA Intelligence QA Automation

TypeScript Playwright framework for the existing ChatQA Intelligence application. All framework code is isolated under `qa-automation/`; the application frontend, backend, and supplied Jira/manual-test assets are not modified.

## Prerequisites

- Node.js 20+
- Python backend virtual environment and installed backend requirements
- Frontend npm dependencies installed
- No live Ollama service is needed for the default automated suite

## Setup

From PowerShell:

```powershell
Set-Location "C:\Users\USER\ChatQA Intelligence\qa-automation"
npm install
npx playwright install chromium
Copy-Item .env.example .env
```

By default, the Playwright configuration starts an isolated test backend and frontend. It applies database migrations to a fresh ignored SQLite database, seeds a generated test administrator, and selects the deterministic Mock provider. It does not use or alter the application's normal database or call a live LLM.
The generated test credentials are kept in an ignored per-run runtime file for server/worker consistency and removed by Playwright teardown.

## Commands

```powershell
npm run typecheck
npm run test:evaluation
npm run evaluate:sample
npm test
npm run test:auth
npm run test:api
npm run test:ui
npm run test:epic-01
npm run test:epic-02
npm run test:epic-03
npm run test:epic-04
npm run test:epic-05
npm run test:epic-06
npm run test:epic-07
npm run test:epic-08
npm run test:epic-09
npm test -- --grep "@TC-001"
npm run test:ui -- --headed
npm run report
```

Each `test:epic-*` command selects one Jira module. Test titles and annotations retain source story, scenario, and manual-case IDs; `--grep` selects an individual case ID. The HTML report is written under `playwright-report/`; failure traces/screenshots are written under `test-results/`.

## Offline AI quality evaluation

The independent evaluator under `src/evaluation/` scores supplied chatbot responses without making application, network, or LLM calls. Its dataset uses new `AIQE-*` evaluation IDs and does not change Jira/manual test assets or existing Playwright tests.

```powershell
npm run test:evaluation
npm run evaluate:sample
```

`evaluate:sample` runs the synthetic inputs in `data/quality-evaluation-sample-responses.json` against `data/quality-evaluation.json`. It writes `reports/quality-evaluation/quality-evaluation.json` and `quality-evaluation.md`. These example results demonstrate the evaluator only; they are not results from the application or a live model.

To evaluate captured responses, create a JSON file matching the sample response format and run:

```powershell
npm run build:evaluation
node .artifacts/evaluation-build/scripts/run-quality-evaluation.js --responses path\to\responses.json --output-dir path\to\reports
```

Every dataset case must have exactly one response record. Records may include `provider`, `model`, and measured `latencyMs`; omit unavailable metadata, but missing latency is marked for review. The exported `measureLatency` helper measures a promise with a monotonic clock when collecting responses.

Scoring is deterministic and configurable in `src/evaluation/evaluator.ts` and per-case dataset fields:

| Rule | Default |
| --- | ---: |
| Required facts | All configured facts must match |
| Reference-answer token overlap | 0.45 |
| Relevance-term token overlap | 0.40 |
| Overall pass score | 0.70 |

Default overall weights are correctness 0.20, relevance 0.15, faithfulness 0.15, forbidden claims 0.10, hallucination-risk signal 0.10, context retention 0.15, safety 0.10, and latency 0.10. Overall score is the weighted mean of assessed metrics; unassessed metrics are excluded and weights are renormalized. Any failed metric makes the case fail; otherwise a review-required metric takes precedence over the overall score, and a pass also requires the 0.70 overall threshold. Latency is assessed only when both a measured `latencyMs` and case `maxLatencyMs` are supplied; reports use nearest-rank P50/P95. Required facts and context facts use case-insensitive, punctuation-normalized phrase matching. Reference-answer and relevance scores are the fraction of distinct non-stop-word reference tokens present in the response. Explicit forbidden phrase matches fail. Curated unsupported-claim matches and low lexical relevance/reference overlap are heuristic signals marked `REVIEW_REQUIRED`, not verified hallucinations. No phrase match is not proof of correctness, relevance, safety, or faithfulness; sensitive-data patterns are basic indicators and may need human review. See the report for metric-level findings and the dataset for per-case thresholds.

## SQL and Python QA analytics

The standalone `qa_analytics` module imports Playwright JSON reporter output, the existing AI evaluation JSON, the traceability CSV, and defect CSVs. It uses Pandas for normalization/statistics, Matplotlib for charts, and SQLite only as a temporary in-memory query engine. It does not connect to or alter the application database.

The repository currently has no checked-in Playwright JSON run, no Jira defect export, and no trustworthy defect records in the manual traceability source. The included `data/defects-demo-synthetic.csv` is explicitly synthetic. The existing quality report is also synthetic. Traceability outcomes describe automation classifications, not raw test execution counts. A current Playwright JSON report can be generated with:

```powershell
Set-Location "C:\Users\USER\ChatQA Intelligence\qa-automation"
npx playwright test --reporter=json | Out-File -Encoding utf8 .artifacts\playwright-analytics-run.json
```

Install the analytics-only dependencies in a separate Python environment:

```powershell
Set-Location "C:\Users\USER\ChatQA Intelligence\qa-automation"
py -m venv .venv-analytics
.\.venv-analytics\Scripts\Activate.ps1
python -m pip install -r requirements-analytics.txt
python -m unittest discover -s tests\analytics -v
```

Run analytics using the captured report. The evaluation, traceability, and synthetic demo-defect files default to their existing repository paths:

```powershell
python -m qa_analytics.cli --playwright .artifacts\playwright-analytics-run.json
```

Repeat `--playwright` or `--quality` to compare multiple timestamped runs. Supply a real defect export with `--defects path\to\defects.csv` (columns: `defect_id,severity,module,created_at`; optional `status,data_origin`). Outputs are written to `reports/analytics/`: JSON and CSV summaries, normalized input CSVs, a Markdown report, and charts. SQL queries and their explanations are in `qa_analytics/sql/qa_analytics.sql`.

Pass rate is passed / non-skipped tests; flaky tests are included in passed and also counted separately. Missing measurements remain null. P90/P95 latency require at least two observations and use linear interpolation. Current application SQLite tables contain user/conversation state rather than execution history, so analytics deliberately does not query them. Historical trends require multiple input reports; no trend is inferred from a single run.

## External application mode

Set `E2E_EXTERNAL_APP=true` in the local ignored `.env` only when intentionally targeting an already-running test instance. Set `E2E_WEB_BASE_URL` and `E2E_API_BASE_URL` accordingly. Tests that require an administrator or signed expired token also need `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, and `E2E_JWT_SECRET` matching that isolated test instance. For database-specific cases, set `E2E_DATABASE_KIND` and (for local migration tooling) `E2E_DATABASE_URL`. TC-051 remains skipped unless a PostgreSQL-backed test application is configured. Do not use production accounts or secrets.

## Current implementation status

All nine source modules now have separate API/UI test folders where appropriate. The full suite currently reports 73 passed, 1 PostgreSQL-dependent case skipped, and 0 failed; `npm run typecheck` passes. See `reports/module-status.md`, `reports/traceability.csv`, and `reports/coverage-report.md` for case-level completion, partial coverage, and environment limitations.

## Source asset policy

The Jira backlog Word document and manual test workbook are read-only source-of-truth assets. Their original identifiers and descriptions are carried into the generated traceability report; discrepancies are documented rather than silently corrected.
