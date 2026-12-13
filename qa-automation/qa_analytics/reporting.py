from __future__ import annotations

import json
import math
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
from matplotlib import pyplot as plt
import pandas as pd

from .metrics import latency_summary, missing_value_counts, numeric_score_summary


def _json_safe(value: Any) -> Any:
    if value is None or value is pd.NA or value is pd.NaT:
        return None
    if isinstance(value, dict):
        return {str(key): _json_safe(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [_json_safe(item) for item in value]
    if isinstance(value, (datetime, pd.Timestamp)):
        return value.isoformat()
    if hasattr(value, "item"):
        return _json_safe(value.item())
    if isinstance(value, float) and not math.isfinite(value):
        return None
    return value


def _provenance(frame: pd.DataFrame) -> str:
    if frame.empty or "is_synthetic" not in frame.columns:
        return "unavailable"
    values = frame["is_synthetic"].dropna().astype(bool).unique().tolist()
    if not values:
        return "unknown"
    if all(values):
        return "synthetic"
    if not any(values):
        return "observed"
    return "mixed"


def _count_statuses(frame: pd.DataFrame, column: str) -> dict[str, int]:
    if frame.empty or column not in frame.columns:
        return {}
    counts = frame[column].dropna().astype(str).value_counts().sort_index()
    return {str(key): int(value) for key, value in counts.items()}


def _first_row(query_results: dict[str, list[dict[str, Any]]], name: str) -> dict[str, Any]:
    rows = query_results.get(name, [])
    return rows[0] if rows else {}


def build_analytics_report(
    tables: dict[str, pd.DataFrame],
    query_results: dict[str, list[dict[str, Any]]],
    sources: dict[str, Any],
    generated_at: str | None = None,
) -> dict[str, Any]:
    tests = tables["playwright_tests"]
    evaluations = tables["evaluations"]
    defects = tables["defects"]
    traceability = tables["traceability"]
    test_sql = _first_row(query_results, "test_execution_summary")
    score_summary = numeric_score_summary(evaluations.get("overall_score", pd.Series(dtype="object")))
    response_latency = latency_summary(
        evaluations.get("response_latency_ms", pd.Series(dtype="object"))
    )
    test_durations = (
        tests.loc[tests["status"].ne("skipped"), "duration_ms"]
        if not tests.empty else pd.Series(dtype="object")
    )
    run_count = int(tests["run_id"].nunique(dropna=True)) if not tests.empty else 0
    timestamp = generated_at or datetime.now(timezone.utc).isoformat()

    report = {
        "generated_at": timestamp,
        "data_sources": sources,
        "playwright": {
            "available": not tests.empty,
            "total_tests": int(test_sql.get("total_tests") or 0) if not tests.empty else None,
            "passed": int(test_sql.get("passed") or 0) if not tests.empty else None,
            "failed": int(test_sql.get("failed") or 0) if not tests.empty else None,
            "skipped": int(test_sql.get("skipped") or 0) if not tests.empty else None,
            "flaky": int(test_sql.get("flaky") or 0) if not tests.empty else None,
            "pass_percentage": test_sql.get("pass_percentage") if not tests.empty else None,
            "test_duration_ms": latency_summary(test_durations),
            "failure_categories": query_results.get("failure_categories", []),
            "module_results": query_results.get("module_failure_summary", []),
            "module_historical_trends": query_results.get("module_historical_comparison", []),
            "historical_runs": query_results.get("historical_test_run_comparison", []),
            "run_count": run_count,
            "provenance": (
                "provided Playwright JSON; input provenance is not embedded"
                if not tests.empty else "unavailable"
            ),
        },
        "quality_evaluation": {
            "available": not evaluations.empty,
            "total_evaluations": len(evaluations) if not evaluations.empty else None,
            "statuses": _count_statuses(evaluations, "status"),
            "score_summary": score_summary if not evaluations.empty else None,
            "category_summary": query_results.get("evaluation_score_summary", []),
            "response_latency_ms": response_latency if not evaluations.empty else None,
            "latency_by_provenance": query_results.get("evaluation_latency_summary", []),
            "historical_runs": query_results.get("historical_evaluation_comparison", []),
            "provenance": _provenance(evaluations),
        },
        "defects": {
            "available": not defects.empty,
            "total_defects": len(defects) if not defects.empty else None,
            "severity_distribution": query_results.get("defect_severity_distribution", []),
            "monthly_trend": query_results.get("defect_trends", []),
            "provenance": _provenance(defects),
        },
        "traceability": {
            "available": not traceability.empty,
            "case_count": len(traceability) if not traceability.empty else None,
            "classifications": _count_statuses(traceability, "execution_classification"),
            "by_module": query_results.get("traceability_classifications_by_module", []),
            "interpretation": "Automation case classifications from the traceability CSV; not raw Playwright executions.",
        },
        "missing_values": {
            "playwright_tests": missing_value_counts(tests),
            "evaluations": missing_value_counts(evaluations),
            "defects": missing_value_counts(defects),
            "traceability": missing_value_counts(traceability),
        },
        "sql": query_results,
        "limitations": [
            "Defect demonstration rows are synthetic and are not Jira defects.",
            "The supplied AI quality report labels its responses synthetic; it is not evidence of live chatbot quality.",
            "Traceability classifications are not substitutes for Playwright execution records.",
            "Historical comparisons require multiple timestamped Playwright JSON reports.",
            "P90/P95 are omitted when fewer than two valid observations are available.",
        ],
    }
    return _json_safe(report)


def _display(value: Any, suffix: str = "") -> str:
    if value is None or pd.isna(value):
        return "N/A"
    if isinstance(value, float):
        return f"{value:.2f}{suffix}"
    return f"{value}{suffix}"


def _markdown_table(headers: list[str], rows: list[list[Any]]) -> list[str]:
    header = "| " + " | ".join(headers) + " |"
    divider = "| " + " | ".join("---" for _ in headers) + " |"
    body = []
    for row in rows:
        cells = []
        for value in row:
            safe_value = _json_safe(value)
            cells.append(("N/A" if safe_value is None else str(safe_value)).replace("|", "\\|"))
        body.append("| " + " | ".join(cells) + " |")
    return [header, divider, *body] if rows else [header, divider, f"| {' | '.join(['No data'] + [''] * (len(headers) - 1))} |"]


def render_markdown_report(report: dict[str, Any]) -> str:
    playwright = report["playwright"]
    quality = report["quality_evaluation"]
    defects = report["defects"]
    traceability = report["traceability"]
    test_latency = playwright["test_duration_ms"]
    response_latency = quality["response_latency_ms"] or {}
    lines = [
        "# QA Analytics Report",
        "",
        f"- Generated: {report['generated_at']}",
        "- SQL analytics run against normalized in-memory SQLite tables; no application database was modified.",
        "",
        "## Data sources and provenance",
        "",
        *_markdown_table(
            ["Source", "Available records", "Provenance"],
            [
                ["Playwright JSON", playwright["total_tests"], playwright["provenance"]],
                ["AI evaluation JSON", quality["total_evaluations"], quality["provenance"]],
                ["Defect CSV", defects["total_defects"], defects["provenance"]],
                ["Traceability CSV", traceability["case_count"], traceability["interpretation"]],
            ],
        ),
        "",
        "Synthetic sample data is labeled below and is not presented as an observed application result.",
        "",
        "## Playwright execution",
        "",
    ]
    if not playwright["available"]:
        lines.append("No Playwright JSON report was supplied; execution counts and pass rate are unavailable.")
    else:
        lines.extend([
            f"- Total: {playwright['total_tests']}; passed: {playwright['passed']}; failed: {playwright['failed']}; skipped: {playwright['skipped']}; flaky (subset of passed): {playwright['flaky']}.",
            f"- Pass percentage: {_display(playwright['pass_percentage'], '%')} (passed / non-skipped tests).",
            f"- Runs: {playwright['run_count']}.",
            f"- Test-duration observations: {test_latency['count']}; average {_display(test_latency['average_ms'], ' ms')}; median {_display(test_latency['median_ms'], ' ms')}; P90 {_display(test_latency['p90_ms'], ' ms')}; P95 {_display(test_latency['p95_ms'], ' ms')}.",
            "",
            *_markdown_table(
                ["Module", "Total", "Passed", "Failed", "Skipped"],
                [[row["module"], row["total_tests"], row["passed"], row["failed"], row["skipped"]]
                 for row in playwright["module_results"]],
            ),
            "",
            "### Module-level run trends",
            "",
            *_markdown_table(
                ["Run", "Module", "Total", "Passed", "Failed", "Skipped"],
                [[row["run_id"], row["module"], row["total_tests"], row["passed"],
                  row["failed"], row["skipped"]]
                 for row in playwright["module_historical_trends"]],
            ),
            "",
            *_markdown_table(
                ["Failure category", "Failures"],
                [[row["failure_category"], row["failures"]]
                 for row in playwright["failure_categories"]],
            ),
            "",
            "### Historical Playwright runs",
            "",
        ])
        test_runs = playwright["historical_runs"]
        timestamped_test_runs = [row for row in test_runs if row.get("executed_at")]
        if len(timestamped_test_runs) < 2:
            lines.append(
                f"{len(timestamped_test_runs)} timestamped Playwright run(s) available; at least two are required for a historical comparison."
            )
        else:
            lines.extend(_markdown_table(
                ["Run", "Executed at", "Total", "Passed", "Failed", "Skipped", "Pass percentage"],
                [[row["run_id"], row["executed_at"], row["total_tests"], row["passed"],
                  row["failed"], row["skipped"], row["pass_percentage"]]
                 for row in timestamped_test_runs],
            ))
    lines.extend(["", "## AI quality evaluation", ""])
    if not quality["available"]:
        lines.append("No AI evaluation JSON was supplied; score and response-latency metrics are unavailable.")
    else:
        score = quality["score_summary"] or {}
        lines.extend([
            f"- Records: {quality['total_evaluations']}; provenance: **{quality['provenance']}**.",
            f"- Statuses: {quality['statuses']}.",
            f"- Overall score: average {_display(score.get('average'))}; median {_display(score.get('median'))}; min {_display(score.get('minimum'))}; max {_display(score.get('maximum'))}.",
            f"- Response latency: n={response_latency.get('count', 0)}; average {_display(response_latency.get('average_ms'), ' ms')}; median {_display(response_latency.get('median_ms'), ' ms')}; P90 {_display(response_latency.get('p90_ms'), ' ms')}; P95 {_display(response_latency.get('p95_ms'), ' ms')}.",
            "",
            *_markdown_table(
                ["Category", "Evaluations", "Average score", "Passed", "Failed", "Review"],
                [[row["category"], row["evaluations"], row["average_overall_score"],
                  row["passed"], row["failed"], row["review_required"]]
                 for row in quality["category_summary"]],
            ),
            "",
            "### Historical evaluation runs",
            "",
        ])
        evaluation_runs = quality["historical_runs"]
        timestamped_evaluation_runs = [row for row in evaluation_runs if row.get("evaluated_at")]
        if len(timestamped_evaluation_runs) < 2:
            lines.append(
                f"{len(timestamped_evaluation_runs)} timestamped evaluation run(s) available; at least two are required for a historical comparison."
            )
        else:
            lines.extend(_markdown_table(
                ["Source", "Evaluated at", "Evaluations", "Average score", "Average response latency (ms)"],
                [[row["source"], row["evaluated_at"], row["evaluations"],
                  row["average_overall_score"], row["average_response_latency_ms"]]
                 for row in timestamped_evaluation_runs],
            ))
    lines.extend(["", "## Defects", ""])
    if not defects["available"]:
        lines.append("No defect records supplied; defect metrics are unavailable.")
    else:
        lines.extend([
            f"Provenance: **{defects['provenance']}**. These rows are synthetic demonstration data, not Jira defects." if defects["provenance"] == "synthetic" else f"Provenance: **{defects['provenance']}**.",
            "",
            *_markdown_table(
                ["Severity", "Defects"],
                [[row["severity"], row["defects"]] for row in defects["severity_distribution"]],
            ),
            "",
            *_markdown_table(
                ["Month", "Defects"],
                [[row["month"], row["defects"]] for row in defects["monthly_trend"]],
            ),
        ])
    lines.extend([
        "",
        "## Traceability classifications",
        "",
        "These existing CSV values describe automation coverage disposition, not individual Playwright execution results.",
        "",
        *_markdown_table(
            ["Module", "Classification", "Cases"],
            [[row["module"], row["execution_classification"], row["cases"]]
             for row in traceability["by_module"]],
        ),
        "",
        "## Missing data and method notes",
        "",
        "- Missing numeric values remain null/blank; they are not converted to zero.",
        "- SQL queries are in `qa_analytics/sql/qa_analytics.sql` and run only against temporary in-memory tables.",
        "- Test pass percentage excludes skipped tests. Flaky tests are included in passed and separately counted.",
        "- Latency percentiles use linear interpolation and require at least two valid observations.",
        "- Failure categories are heuristic classifications based on Playwright error text.",
        "- Defect trend dates and severities are only meaningful for records supplied; the included demo rows are synthetic.",
        "",
        "## Charts",
        "",
        "![Playwright execution status](charts/execution-status.png)",
        "",
        "![AI evaluation status](charts/evaluation-status.png)",
        "",
        "![Defect severity distribution](charts/defect-severity.png)",
        "",
        "![Defect trend](charts/defect-trend.png)",
        "",
        "![AI quality score trend](charts/quality-score-trend.png)",
        "",
        "![Latency distributions](charts/latency.png)",
        "",
    ])
    return "\n".join(lines)


def _summary_rows(report: dict[str, Any]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []

    def add(prefix: str, values: dict[str, Any], provenance: str) -> None:
        for key, value in values.items():
            if isinstance(value, (int, float)) or value is None:
                rows.append({
                    "metric": f"{prefix}.{key}",
                    "value": value,
                    "provenance": provenance,
                })

    playwright = report["playwright"]
    add("playwright", {
        "total_tests": playwright["total_tests"],
        "passed": playwright["passed"],
        "failed": playwright["failed"],
        "skipped": playwright["skipped"],
        "pass_percentage": playwright["pass_percentage"],
    }, playwright["provenance"])
    quality = report["quality_evaluation"]
    add("quality", {
        "evaluations": quality["total_evaluations"],
        "average_score": (quality["score_summary"] or {}).get("average"),
    }, quality["provenance"])
    add("quality_latency", quality["response_latency_ms"] or {}, quality["provenance"])
    defects = report["defects"]
    add("defects", {"total": defects["total_defects"]}, defects["provenance"])
    traceability = report["traceability"]
    add("traceability", {"cases": traceability["case_count"]}, "existing CSV classifications")
    return rows


def _write_charts(report: dict[str, Any], tables: dict[str, pd.DataFrame], output: Path) -> list[str]:
    chart_directory = output / "charts"
    chart_directory.mkdir(parents=True, exist_ok=True)
    written: list[str] = []

    chart_specs = [
        ("execution-status.png", tables["playwright_tests"], "status", "Playwright execution status"),
        ("evaluation-status.png", tables["evaluations"], "status", "AI evaluation status"),
        ("defect-severity.png", tables["defects"], "severity", "Defect severity distribution"),
    ]
    for filename, frame, column, title in chart_specs:
        fig, axis = plt.subplots(figsize=(7, 4))
        if frame.empty or column not in frame.columns or frame[column].dropna().empty:
            axis.text(0.5, 0.5, "No data supplied", ha="center", va="center")
            axis.set_axis_off()
        else:
            counts = frame[column].dropna().astype(str).value_counts().sort_index()
            axis.bar(counts.index, counts.values)
            axis.set_ylabel("Records")
            axis.tick_params(axis="x", rotation=25)
        if filename == "evaluation-status.png" and report["quality_evaluation"]["provenance"] == "synthetic":
            title += " (synthetic)"
        if filename == "defect-severity.png" and report["defects"]["provenance"] == "synthetic":
            title += " (synthetic demo)"
        axis.set_title(title)
        fig.tight_layout()
        path = chart_directory / filename
        fig.savefig(path, dpi=120)
        plt.close(fig)
        written.append(str(path))

    fig, axis = plt.subplots(figsize=(7, 4))
    monthly_defects = report["defects"]["monthly_trend"]
    if monthly_defects:
        axis.bar(
            [row["month"] for row in monthly_defects],
            [row["defects"] for row in monthly_defects],
        )
        axis.set_ylabel("Defects")
        axis.tick_params(axis="x", rotation=25)
    else:
        axis.text(0.5, 0.5, "No dated defect records", ha="center", va="center")
        axis.set_axis_off()
    title = "Monthly defect trend"
    if report["defects"]["provenance"] == "synthetic":
        title += " (synthetic demo)"
    axis.set_title(title)
    fig.tight_layout()
    path = chart_directory / "defect-trend.png"
    fig.savefig(path, dpi=120)
    plt.close(fig)
    written.append(str(path))

    fig, axis = plt.subplots(figsize=(7, 4))
    evaluations = tables["evaluations"]
    if not evaluations.empty:
        trend = evaluations.dropna(subset=["evaluated_at", "overall_score"])
        if not trend.empty:
            trend = (
                trend.groupby("evaluated_at", as_index=False)["overall_score"]
                .mean()
                .sort_values("evaluated_at")
            )
            axis.plot(trend["evaluated_at"], trend["overall_score"], marker="o")
            axis.set_ylabel("Average overall score")
            axis.set_ylim(0, 1)
            axis.tick_params(axis="x", rotation=25)
        else:
            axis.text(0.5, 0.5, "No timestamped scores", ha="center", va="center")
            axis.set_axis_off()
    else:
        axis.text(0.5, 0.5, "No AI evaluation data", ha="center", va="center")
        axis.set_axis_off()
    title = "AI quality score trend"
    if report["quality_evaluation"]["provenance"] == "synthetic":
        title += " (synthetic)"
    axis.set_title(title)
    fig.tight_layout()
    path = chart_directory / "quality-score-trend.png"
    fig.savefig(path, dpi=120)
    plt.close(fig)
    written.append(str(path))

    fig, axis = plt.subplots(figsize=(7, 4))
    test_durations = pd.to_numeric(
        tables["playwright_tests"].get("duration_ms", pd.Series(dtype="object")),
        errors="coerce",
    ).dropna()
    response_latencies = pd.to_numeric(
        tables["evaluations"].get("response_latency_ms", pd.Series(dtype="object")),
        errors="coerce",
    ).dropna()
    series = []
    labels = []
    if not test_durations.empty:
        series.append(test_durations)
        labels.append("Playwright test duration")
    if not response_latencies.empty:
        series.append(response_latencies)
        suffix = " (synthetic)" if report["quality_evaluation"]["provenance"] == "synthetic" else ""
        labels.append(f"AI response latency{suffix}")
    if series:
        axis.boxplot(series, tick_labels=labels, showmeans=True)
        axis.set_ylabel("Milliseconds")
        axis.tick_params(axis="x", rotation=15)
    else:
        axis.text(0.5, 0.5, "No latency observations", ha="center", va="center")
        axis.set_axis_off()
    axis.set_title("Latency distributions (different timing boundaries)")
    fig.tight_layout()
    path = chart_directory / "latency.png"
    fig.savefig(path, dpi=120)
    plt.close(fig)
    written.append(str(path))
    return written


def write_analytics_outputs(
    report: dict[str, Any],
    tables: dict[str, pd.DataFrame],
    output_directory: Path,
) -> list[Path]:
    output_directory.mkdir(parents=True, exist_ok=True)
    outputs = {
        "analytics-summary.json": output_directory / "analytics-summary.json",
        "analytics-summary.csv": output_directory / "analytics-summary.csv",
        "analytics-report.md": output_directory / "analytics-report.md",
    }
    outputs["analytics-summary.json"].write_text(
        json.dumps(_json_safe(report), indent=2, ensure_ascii=False, allow_nan=False) + "\n",
        encoding="utf-8",
    )
    pd.DataFrame(_summary_rows(report), columns=["metric", "value", "provenance"]).to_csv(
        outputs["analytics-summary.csv"], index=False, encoding="utf-8",
    )
    outputs["analytics-report.md"].write_text(render_markdown_report(report), encoding="utf-8")
    for name, frame in tables.items():
        path = output_directory / f"normalized-{name}.csv"
        frame.to_csv(path, index=False, encoding="utf-8")
        outputs[f"normalized-{name}.csv"] = path
    for index, chart_path in enumerate(_write_charts(report, tables, output_directory), start=1):
        outputs[f"chart-{index}"] = Path(chart_path)
    return list(outputs.values())
