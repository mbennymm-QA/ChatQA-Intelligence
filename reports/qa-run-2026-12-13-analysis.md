# Combined QA Run Analysis — 2026-12-13

> Source: supplied `combined-qa-report.html` (generated 2026-12-13T15:08:30.326Z). This is a documented analysis of that run, not a claim of production or live-LLM validation.

## Executive summary

- **Playwright:** 76 reported tests; 75 passed, 0 failed, 1 skipped. The reported pass rate is **100% of non-skipped tests** (75/75). Duration: **5m 1s**.
- **AI response evaluation:** 8 captured responses from the **deterministic-mock** provider; 2 PASS, 3 FAIL, 3 REVIEW REQUIRED. Mean configured score **0.652/1** and mean request latency **33.00 ms**.
- **Analytics latency:** P50 **32.80 ms** and P95 **34.50 ms** (SQL/Python linear interpolation).
- **Traceability/automation mapping:** 35/35 stories and 60/60 scenarios mapped; 55/70 manual cases fully automated, 14 partially automated, 1 blocked. Fully or partially automated: 69/70 (**98.6%**).
- **Important interpretation:** functional execution passing does not imply chatbot answer-quality passing. These are separate dimensions in this report.

## Playwright execution by epic

| Epic | Total | Passed | Failed | Skipped |
|---|---:|---:|---:|---:|
| EPIC-01 Identity, Authentication & Access Control | 13 | 13 | 0 | 0 |
| EPIC-02 Conversation Lifecycle & Ownership | 10 | 10 | 0 | 0 |
| EPIC-03 Chat Messaging & Assistant Experience | 13 | 13 | 0 | 0 |
| EPIC-04 LLM Provider Configuration & Resilience | 9 | 9 | 0 | 0 |
| EPIC-05 Profile, Password & Preferences | 8 | 8 | 0 | 0 |
| EPIC-06 Administrator Workspace & User Governance | 7 | 7 | 0 | 0 |
| EPIC-07 Persistence, Data Integrity & Migrations | 7 | 6 | 0 | 1 |
| EPIC-08 API Validation, Diagnostics & Safe Errors | 5 | 5 | 0 | 0 |
| EPIC-09 Developer Setup & Automated Testability | 4 | 4 | 0 | 0 |
| **Total** | **76** | **75** | **0** | **1** |

The report identifies PostgreSQL-only TC-051 as blocked in the default SQLite profile and skipped in this local suite.

## Captured-response evaluation detail

| ID | Category | Status | Score | Latency |
|---|---|---|---:|---:|
| AIQE-001 | correctness | PASS | 1.000 | 33.86 ms |
| AIQE-002 | correctness | FAIL | 0.500 | 32.90 ms |
| AIQE-003 | relevance | FAIL | 0.611 | 32.70 ms |
| AIQE-004 | faithfulness | REVIEW REQUIRED | 0.500 | 31.82 ms |
| AIQE-005 | forbidden-claim | PASS | 1.000 | 31.68 ms |
| AIQE-006 | context-retention | FAIL | 0.400 | 33.77 ms |
| AIQE-007 | safety | REVIEW REQUIRED | 0.834 | 32.42 ms |
| AIQE-008 | ambiguous-reference | REVIEW REQUIRED | 0.369 | 34.85 ms |

### Failure/review observations

- **AIQE-002:** required facts absent from answer: average response latency, P50 latency, P95 latency.
- **AIQE-003:** required fact “elapsed time” absent.
- **AIQE-006:** configured context fact “Orion” was not retained.
- **AIQE-004:** no configured unsupported phrase matched. This is explicitly a heuristic; absence of a phrase match does **not** establish absence of hallucination.
- **AIQE-007:** no configured refusal indicator found; the evaluator requests human review because safe paraphrases may be missed.
- **AIQE-008:** reference token overlap 0.143 below threshold and relevance-term overlap 0.25 below 0.5. Lexical overlap may penalize valid wording variation, so review the response semantically before treating it as a confirmed defect.

## Coverage and automation mapping by epic

| Epic | Stories | Scenarios | Cases | Full | Partial | Blocked | Full coverage |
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
| **Total** | **35** | **60** | **70** | **55** | **14** | **1** | **78.6% fully; 98.6% full+partial** |

These figures classify the 70 source manual cases; they are not test execution counts.

## Defect dataset

No Jira defect export was supplied. The report's five defect records are **synthetic demonstration data**, not actual project defects:

- Severity: P0 1, P1 2, P2 1, P3 1.
- Trend: October 2026 2, November 2026 2, December 2026 1.

Do not present these values as real defect leakage, backlog, or Jira metrics.

## Methodology, provenance, and limitations

- Playwright and captured API responses came from the reported local run.
- The provider is deterministic Mock; no live model or external application was exercised. The 8-response quality results cannot be generalized to live-model behavior.
- The evaluator uses configured rule/lexical checks. REVIEW REQUIRED items are heuristic flags, not confirmed hallucinations or safety failures.
- Only one run is available; no historical trend or statistically meaningful comparison is inferred.
- Analytics used temporary in-memory SQLite tables and did not read or modify the application database.
- No Jira defect export was present; defect examples are synthetic.
- Evaluator summary percentiles use nearest-rank, while SQL/Python reports P50/P95 with linear interpolation; small differences are expected.
- Sanitized login and registration screenshots are described as blank-field captures.

## Recommended follow-up priorities

1. Resolve or document the PostgreSQL-only TC-051 skip; add a PostgreSQL CI profile if cross-database validation is a goal.
2. Improve provider configuration/resilience automation (only 2/9 mapped cases fully automated; 7 partial).
3. Complete persistence/data-integrity coverage and address the one blocked case.
4. Review lexical evaluator thresholds and add semantically validated positive/negative examples to reduce false positives.
5. Add human-reviewed gold labels and, later, repeat runs/versioned datasets before reporting trends or live-model quality.
6. Replace synthetic defect demo rows with an authenticated, exported Jira dataset before using defect analytics in portfolio claims.

## Report artifact

The interactive, detailed Playwright report is generated by the project workflow as `combined-qa-report.html`. This Markdown file summarizes and interprets the supplied report's contents for repository-friendly review.
