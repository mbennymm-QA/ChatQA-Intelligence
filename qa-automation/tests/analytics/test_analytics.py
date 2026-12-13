from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import pandas as pd

from qa_analytics.loaders import (
    AnalyticsInputError,
    load_defects_csv,
    load_playwright_reports,
    load_quality_evaluation_reports,
    load_traceability_csv,
    parse_playwright_report,
    parse_quality_evaluation_report,
)
from qa_analytics.metrics import latency_summary, numeric_score_summary
from qa_analytics.queries import run_sql_queries
from qa_analytics.reporting import build_analytics_report, write_analytics_outputs


ROOT = Path(__file__).resolve().parents[2]
FIXTURES = Path(__file__).parent / "fixtures"
PLAYWRIGHT_FIXTURE = FIXTURES / "playwright-valid.json"
QUALITY_FIXTURE = FIXTURES / "quality-valid.json"
TRACEABILITY_FIXTURE = FIXTURES / "traceability.csv"
DEFECT_FIXTURE = ROOT / "data" / "defects-demo-synthetic.csv"


class AnalyticsTests(unittest.TestCase):
    def _tables(self) -> dict[str, pd.DataFrame]:
        return {
            "playwright_tests": load_playwright_reports([PLAYWRIGHT_FIXTURE]),
            "evaluations": load_quality_evaluation_reports([QUALITY_FIXTURE]),
            "defects": load_defects_csv(DEFECT_FIXTURE),
            "traceability": load_traceability_csv(TRACEABILITY_FIXTURE),
        }

    def test_imports_playwright_json_and_normalizes_status_module_and_duration(self) -> None:
        frame = parse_playwright_report(
            json.loads(PLAYWRIGHT_FIXTURE.read_text(encoding="utf-8")),
            str(PLAYWRIGHT_FIXTURE),
        )
        self.assertEqual(len(frame), 3)
        self.assertEqual(frame["status"].value_counts().to_dict(), {
            "passed": 1,
            "failed": 1,
            "skipped": 1,
        })
        failed = frame.loc[frame["status"].eq("failed")].iloc[0]
        self.assertEqual(failed["failure_category"], "assertion")
        self.assertEqual(failed["module"], "EPIC-03")
        self.assertEqual(failed["duration_ms"], 12)

    def test_rejects_invalid_playwright_report_structure(self) -> None:
        with self.assertRaisesRegex(AnalyticsInputError, "suites"):
            parse_playwright_report({"stats": {}}, "invalid.json")
        with self.assertRaisesRegex(AnalyticsInputError, "results"):
            parse_quality_evaluation_report({"results": "not-an-array"}, "invalid.json")

    def test_playwright_expected_failure_is_classified_by_report_outcome(self) -> None:
        payload = {
            "stats": {"startTime": "2026-01-10T09:00:00.000Z"},
            "suites": [{
                "file": "tests/api/epic-04-llm/llm.api.spec.ts",
                "specs": [{
                    "id": "expected-failure",
                    "title": "Expected provider rejection",
                    "tests": [{
                        "projectName": "api",
                        "expectedStatus": "failed",
                        "status": "expected",
                        "results": [{"status": "failed", "duration": 8, "errors": []}],
                    }],
                }],
            }],
        }
        frame = parse_playwright_report(payload)
        self.assertEqual(frame.iloc[0]["status"], "passed")

    def test_missing_quality_scores_and_latency_remain_missing(self) -> None:
        frame = load_quality_evaluation_reports([QUALITY_FIXTURE])
        missing = frame.loc[frame["evaluation_id"].eq("AIQE-FIXTURE-002")].iloc[0]
        self.assertTrue(pd.isna(missing["overall_score"]))
        self.assertTrue(pd.isna(missing["response_latency_ms"]))
        self.assertTrue(bool(missing["is_synthetic"]))

    def test_rejects_duplicate_records(self) -> None:
        with self.assertRaisesRegex(AnalyticsInputError, "Duplicate Playwright records"):
            load_playwright_reports([PLAYWRIGHT_FIXTURE, PLAYWRIGHT_FIXTURE])

        payload = json.loads(QUALITY_FIXTURE.read_text(encoding="utf-8"))
        payload["results"].append(payload["results"][0])
        with self.assertRaisesRegex(AnalyticsInputError, "Duplicate AI evaluation ID"):
            parse_quality_evaluation_report(payload, "duplicate.json")

        with tempfile.TemporaryDirectory() as directory:
            duplicate_csv = Path(directory) / "traceability.csv"
            duplicate_csv.write_text(
                "Manual Test Case ID,Module/Area (manual source),Automation Status,Automation Execution Result\n"
                "TC-1,Chat,Automated,Passed\n"
                "TC-1,Chat,Automated,Passed\n",
                encoding="utf-8",
            )
            with self.assertRaisesRegex(AnalyticsInputError, "Duplicate manual test case IDs"):
                load_traceability_csv(duplicate_csv)

    def test_traceability_and_defect_sources_keep_provenance(self) -> None:
        traceability = load_traceability_csv(TRACEABILITY_FIXTURE)
        self.assertEqual(traceability["execution_classification"].value_counts().to_dict(), {
            "blocked": 1,
            "passed": 1,
        })
        defects = load_defects_csv(DEFECT_FIXTURE)
        self.assertEqual(len(defects), 5)
        self.assertTrue(defects["is_synthetic"].all())

    def test_defect_csv_rejects_missing_columns_and_duplicate_ids(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            defect_csv = Path(directory) / "defects.csv"
            defect_csv.write_text("defect_id,severity\nD-1,P1\n", encoding="utf-8")
            with self.assertRaisesRegex(AnalyticsInputError, "missing columns"):
                load_defects_csv(defect_csv)
            defect_csv.write_text(
                "defect_id,severity,module,created_at\n"
                "D-1,P1,EPIC-01,2026-01-01\n"
                "D-1,P2,EPIC-02,2026-01-02\n",
                encoding="utf-8",
            )
            with self.assertRaisesRegex(AnalyticsInputError, "Duplicate defect IDs"):
                load_defects_csv(defect_csv)

    def test_latency_and_score_metrics_skip_missing_values(self) -> None:
        summary = latency_summary([10, None, 30])
        self.assertEqual(summary, {
            "count": 2,
            "average_ms": 20.0,
            "median_ms": 20.0,
            "p90_ms": 28.0,
            "p95_ms": 29.0,
        })
        one_value = latency_summary([10])
        self.assertEqual(one_value["average_ms"], 10.0)
        self.assertIsNone(one_value["p90_ms"])
        self.assertIsNone(numeric_score_summary([None])["average"])

    def test_sql_queries_aggregate_execution_quality_defects_and_history(self) -> None:
        tables = self._tables()
        results = run_sql_queries(tables)
        execution = results["test_execution_summary"][0]
        self.assertEqual(execution["total_tests"], 3)
        self.assertEqual(execution["passed"], 1)
        self.assertEqual(execution["failed"], 1)
        self.assertEqual(execution["skipped"], 1)
        self.assertEqual(execution["pass_percentage"], 50.0)
        self.assertEqual(results["failure_categories"][0]["failure_category"], "assertion")
        self.assertEqual(len(results["module_historical_comparison"]), 2)
        self.assertEqual(sum(row["evaluations"] for row in results["evaluation_score_summary"]), 2)
        synthetic_counts = [
            row["synthetic_records"]
            for row in results["evaluation_score_summary"]
            if not pd.isna(row["synthetic_records"])
        ]
        self.assertEqual(sum(synthetic_counts), 1)
        self.assertEqual(len(results["historical_evaluation_comparison"]), 1)
        self.assertEqual(sum(row["defects"] for row in results["defect_severity_distribution"]), 5)
        self.assertEqual(len(results["historical_test_run_comparison"]), 1)

    def test_sql_historical_evaluation_comparison_uses_distinct_run_timestamps(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            later = Path(directory) / "quality-later.json"
            payload = json.loads(QUALITY_FIXTURE.read_text(encoding="utf-8"))
            payload["evaluatedAt"] = "2026-02-10T09:05:00.000Z"
            later.write_text(json.dumps(payload), encoding="utf-8")
            evaluations = load_quality_evaluation_reports([QUALITY_FIXTURE, later])
            results = run_sql_queries({"evaluations": evaluations})
        runs = results["historical_evaluation_comparison"]
        self.assertEqual(len(runs), 2)
        self.assertLess(runs[0]["evaluated_at"], runs[1]["evaluated_at"])

    def test_empty_sources_have_no_fabricated_rates_or_scores(self) -> None:
        results = run_sql_queries({})
        execution = results["test_execution_summary"][0]
        self.assertEqual(execution["total_tests"], 0)
        self.assertIsNone(execution["pass_percentage"])
        report = build_analytics_report(
            {
                "playwright_tests": pd.DataFrame(columns=["status", "run_id", "duration_ms"]),
                "evaluations": pd.DataFrame(columns=["status", "overall_score", "response_latency_ms"]),
                "defects": pd.DataFrame(columns=["severity", "created_at"]),
                "traceability": pd.DataFrame(columns=["execution_classification"]),
            },
            results,
            {},
            generated_at="2026-01-10T00:00:00Z",
        )
        self.assertIsNone(report["playwright"]["pass_percentage"])
        self.assertIsNone(report["quality_evaluation"]["score_summary"])
        self.assertIsNone(report["defects"]["total_defects"])

    def test_report_generation_writes_json_csv_markdown_and_charts(self) -> None:
        tables = self._tables()
        query_results = run_sql_queries(tables)
        report = build_analytics_report(
            tables,
            query_results,
            {"playwright_json": {"files": ["fixture"], "provenance": "fixture"}},
            generated_at="2026-01-10T00:00:00Z",
        )
        with tempfile.TemporaryDirectory() as directory:
            outputs = write_analytics_outputs(report, tables, Path(directory))
            names = {path.name for path in outputs}
            self.assertIn("analytics-summary.json", names)
            self.assertIn("analytics-summary.csv", names)
            self.assertIn("analytics-report.md", names)
            self.assertIn("normalized-playwright_tests.csv", names)
            self.assertTrue((Path(directory) / "charts" / "latency.png").is_file())
            saved = json.loads((Path(directory) / "analytics-summary.json").read_text(encoding="utf-8"))
            self.assertEqual(saved["playwright"]["total_tests"], 3)
            markdown = (Path(directory) / "analytics-report.md").read_text(encoding="utf-8")
            self.assertIn("not raw Playwright executions", markdown)
            self.assertIn("synthetic", markdown)


if __name__ == "__main__":
    unittest.main()
