from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

import pandas as pd


class AnalyticsInputError(ValueError):
    """Raised when an input artifact does not match a supported format."""


PLAYWRIGHT_COLUMNS = [
    "test_id",
    "test_id_source",
    "project",
    "title",
    "module",
    "status",
    "flaky",
    "duration_ms",
    "executed_at",
    "run_id",
    "failure_category",
    "source_file",
    "source",
    "is_synthetic",
]
EVALUATION_COLUMNS = [
    "evaluation_id",
    "category",
    "overall_score",
    "status",
    "response_latency_ms",
    "provider",
    "model",
    "evaluated_at",
    "source",
    "is_synthetic",
]
DEFECT_COLUMNS = [
    "defect_id",
    "severity",
    "status",
    "module",
    "created_at",
    "data_origin",
    "source",
    "is_synthetic",
]
TRACEABILITY_COLUMNS = [
    "manual_case_id",
    "module",
    "automation_status",
    "execution_classification",
    "source",
    "is_synthetic",
]


def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as error:
        raise AnalyticsInputError(
            f"Invalid JSON in {path} at line {error.lineno}, column {error.colno}: {error.msg}"
        ) from error
    except OSError as error:
        raise AnalyticsInputError(f"Cannot read input file {path}: {error}") from error


def _require_list(value: Any, label: str, source: str) -> list[Any]:
    if not isinstance(value, list):
        raise AnalyticsInputError(f"{label} must be a JSON array in {source}.")
    return value


def _module_name(title: str, file_path: str, tags: list[str]) -> str:
    searchable = " ".join([title, *tags, file_path])
    epic = re.search(r"\bEPIC[-_ ]?(\d{1,2})\b", searchable, flags=re.IGNORECASE)
    if epic:
        return f"EPIC-{int(epic.group(1)):02d}"
    path_match = re.search(r"epic-(\d{1,2})", file_path, flags=re.IGNORECASE)
    if path_match:
        return f"EPIC-{int(path_match.group(1)):02d}"
    return "Unassigned"


def _failure_category(status: str, error_text: str) -> str | None:
    if status != "failed":
        return None
    lower_error = error_text.lower()
    if "timeout" in lower_error or "timed out" in lower_error:
        return "timeout"
    if "assertionerror" in lower_error or "expect(" in lower_error or "expected:" in lower_error:
        return "assertion"
    if any(signal in lower_error for signal in ("econnrefused", "connection refused", "browser closed")):
        return "infrastructure"
    return "other"


def _test_status(test: dict[str, Any], results: list[Any]) -> tuple[str, bool]:
    outcome = str(test.get("status", "")).lower()
    final = results[-1] if results and isinstance(results[-1], dict) else {}
    result_status = str(final.get("status", "")).lower()
    if outcome == "skipped" or result_status == "skipped" or (
        not results and str(test.get("expectedStatus", "")).lower() == "skipped"
    ):
        return "skipped", False
    if outcome == "expected":
        return "passed", False
    if outcome == "flaky":
        return "passed", True
    if outcome == "unexpected" or result_status in {"failed", "timedout", "interrupted"}:
        return "failed", False
    if result_status == "passed":
        return "passed", False
    raise AnalyticsInputError(
        f"Unsupported Playwright test outcome/status: {outcome!r}/{result_status!r}."
    )


def parse_playwright_report(payload: Any, source: str = "<memory>") -> pd.DataFrame:
    if not isinstance(payload, dict) or not isinstance(payload.get("suites"), list):
        raise AnalyticsInputError(f"Playwright JSON must contain a 'suites' array: {source}")
    stats = payload.get("stats") or {}
    if not isinstance(stats, dict):
        raise AnalyticsInputError(f"Playwright 'stats' must be an object: {source}")
    executed_at = stats.get("startTime")
    run_id = str(executed_at) if executed_at else f"untimestamped:{Path(source).name}"
    rows: list[dict[str, Any]] = []
    seen: set[tuple[str, str, str]] = set()

    def walk_suite(suite: dict[str, Any], inherited_file: str = "") -> None:
        file_path = str(suite.get("file") or inherited_file)
        for spec in _require_list(suite.get("specs", []), "suite.specs", source):
            if not isinstance(spec, dict):
                raise AnalyticsInputError(f"Each Playwright spec must be an object: {source}")
            spec_title = str(spec.get("title") or "")
            tags = [str(tag) for tag in spec.get("tags", []) if isinstance(tag, str)]
            for test in _require_list(spec.get("tests", []), "spec.tests", source):
                if not isinstance(test, dict):
                    raise AnalyticsInputError(f"Each Playwright test must be an object: {source}")
                results = _require_list(test.get("results", []), "test.results", source)
                status, flaky = _test_status(test, results)
                project = str(test.get("projectName") or "default")
                title = str(test.get("title") or spec_title)
                line = spec.get("line")
                raw_test_id = test.get("testId") or test.get("id") or spec.get("id")
                identity = str(raw_test_id) if raw_test_id else f"{file_path}:{line or ''}:{title}"
                duplicate_key = (run_id, project, identity)
                if duplicate_key in seen:
                    raise AnalyticsInputError(
                        f"Duplicate Playwright test record in {source}: {project}/{identity}"
                    )
                seen.add(duplicate_key)
                error_messages: list[str] = []
                durations: list[float] = []
                for result in results:
                    if not isinstance(result, dict):
                        continue
                    duration = result.get("duration")
                    if isinstance(duration, (int, float)) and duration >= 0:
                        durations.append(float(duration))
                    errors = result.get("errors", [])
                    if isinstance(errors, list):
                        error_messages.extend(
                            str(error.get("message", "")) if isinstance(error, dict) else str(error)
                            for error in errors
                        )
                test_errors = test.get("errors", [])
                if isinstance(test_errors, list):
                    error_messages.extend(
                        str(error.get("message", "")) if isinstance(error, dict) else str(error)
                        for error in test_errors
                    )
                error_text = "\n".join(error_messages)
                rows.append({
                    "test_id": str(raw_test_id) if raw_test_id else identity,
                    "test_id_source": "playwright" if raw_test_id else "derived-from-location",
                    "project": project,
                    "title": title,
                    "module": _module_name(title, file_path, tags),
                    "status": status,
                    "flaky": flaky,
                    "duration_ms": sum(durations) if durations else pd.NA,
                    "executed_at": executed_at if executed_at else pd.NA,
                    "run_id": run_id,
                    "failure_category": _failure_category(status, error_text),
                    "source_file": file_path or pd.NA,
                    "source": Path(source).name,
                    "is_synthetic": pd.NA,
                })
        for child in _require_list(suite.get("suites", []), "suite.suites", source):
            if not isinstance(child, dict):
                raise AnalyticsInputError(f"Each nested Playwright suite must be an object: {source}")
            walk_suite(child, file_path)

    for suite in payload["suites"]:
        if not isinstance(suite, dict):
            raise AnalyticsInputError(f"Each Playwright suite must be an object: {source}")
        walk_suite(suite)
    return pd.DataFrame(rows, columns=PLAYWRIGHT_COLUMNS)


def load_playwright_reports(paths: list[Path]) -> pd.DataFrame:
    frames = [
        parse_playwright_report(_read_json(path), str(path))
        for path in paths
    ]
    if not frames:
        return pd.DataFrame(columns=PLAYWRIGHT_COLUMNS)
    combined = pd.concat(frames, ignore_index=True)
    duplicate_keys = combined.duplicated(subset=["run_id", "project", "test_id"], keep=False)
    if duplicate_keys.any():
        duplicates = combined.loc[duplicate_keys, ["run_id", "project", "test_id"]]
        raise AnalyticsInputError(
            f"Duplicate Playwright records across inputs: {duplicates.to_dict(orient='records')}"
        )
    return combined


def parse_quality_evaluation_report(payload: Any, source: str = "<memory>") -> pd.DataFrame:
    if not isinstance(payload, dict):
        raise AnalyticsInputError(f"AI evaluation JSON must be an object: {source}")
    results = _require_list(payload.get("results"), "results", source)
    report_time = payload.get("evaluatedAt", pd.NA)
    rows: list[dict[str, Any]] = []
    seen: set[str] = set()
    for result in results:
        if not isinstance(result, dict):
            raise AnalyticsInputError(f"Each AI evaluation result must be an object: {source}")
        evaluation_id = result.get("evaluationId")
        category = result.get("category")
        if not isinstance(evaluation_id, str) or not evaluation_id.strip():
            raise AnalyticsInputError(f"AI evaluation result is missing evaluationId: {source}")
        if evaluation_id in seen:
            raise AnalyticsInputError(f"Duplicate AI evaluation ID {evaluation_id} in {source}.")
        if not isinstance(category, str) or not category.strip():
            raise AnalyticsInputError(f"AI evaluation {evaluation_id} is missing category: {source}")
        seen.add(evaluation_id)
        provider = result.get("provider")
        explicit_synthetic = result.get("isSynthetic")
        is_synthetic: bool | None = (
            True if explicit_synthetic is True or provider == "synthetic"
            else False if explicit_synthetic is False
            else None
        )
        rows.append({
            "evaluation_id": evaluation_id,
            "category": category,
            "overall_score": result.get("overallScore", pd.NA),
            "status": result.get("status", pd.NA),
            "response_latency_ms": result.get("responseLatencyMs", pd.NA),
            "provider": provider if isinstance(provider, str) else pd.NA,
            "model": result.get("model", pd.NA),
            "evaluated_at": result.get("evaluatedAt", report_time),
            "source": Path(source).name,
            "is_synthetic": is_synthetic,
        })
    frame = pd.DataFrame(rows, columns=EVALUATION_COLUMNS)
    for column in ("overall_score", "response_latency_ms"):
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    return frame


def load_quality_evaluation_reports(paths: list[Path]) -> pd.DataFrame:
    frames = [
        parse_quality_evaluation_report(_read_json(path), str(path))
        for path in paths
    ]
    if not frames:
        return pd.DataFrame(columns=EVALUATION_COLUMNS)
    combined = pd.concat(frames, ignore_index=True)
    seen: set[tuple[str, str]] = set()
    duplicates: list[tuple[str, str]] = []
    for row in combined.itertuples(index=False):
        evaluated_at = getattr(row, "evaluated_at")
        source = str(getattr(row, "source"))
        evaluation_id = str(getattr(row, "evaluation_id"))
        report_key = str(evaluated_at) if pd.notna(evaluated_at) else source
        key = (report_key, evaluation_id)
        if key in seen:
            duplicates.append(key)
        seen.add(key)
    if duplicates:
        raise AnalyticsInputError(
            f"Duplicate evaluation records across inputs: {duplicates}"
        )
    return combined


def load_traceability_csv(path: Path) -> pd.DataFrame:
    try:
        frame = pd.read_csv(path, encoding="utf-8-sig", dtype=str, keep_default_na=False)
    except (OSError, pd.errors.ParserError) as error:
        raise AnalyticsInputError(f"Cannot read traceability CSV {path}: {error}") from error
    required = {
        "Manual Test Case ID",
        "Module/Area (manual source)",
        "Automation Status",
        "Automation Execution Result",
    }
    missing = required.difference(frame.columns)
    if missing:
        raise AnalyticsInputError(f"Traceability CSV is missing columns: {', '.join(sorted(missing))}")
    ids = frame["Manual Test Case ID"].str.strip()
    if ids.eq("").any():
        raise AnalyticsInputError("Traceability CSV contains a blank Manual Test Case ID.")
    if ids.duplicated().any():
        duplicates = ids[ids.duplicated(keep=False)].unique().tolist()
        raise AnalyticsInputError(f"Duplicate manual test case IDs in traceability CSV: {duplicates}")
    outcomes = frame["Automation Execution Result"].str.strip().str.lower()

    def classify(value: str) -> str:
        if value.startswith("blocked"):
            return "blocked"
        if value.startswith("partially"):
            return "partial"
        if value == "passed":
            return "passed"
        if not value:
            return "unknown"
        return "other"

    result = pd.DataFrame({
        "manual_case_id": ids,
        "module": frame["Module/Area (manual source)"].str.strip().replace("", "Unassigned"),
        "automation_status": frame["Automation Status"].str.strip(),
        "execution_classification": outcomes.map(classify),
        "source": path.name,
        "is_synthetic": False,
    }, columns=TRACEABILITY_COLUMNS)
    return result


def load_defects_csv(path: Path) -> pd.DataFrame:
    try:
        frame = pd.read_csv(path, encoding="utf-8-sig", dtype=str, keep_default_na=False)
    except (OSError, pd.errors.ParserError) as error:
        raise AnalyticsInputError(f"Cannot read defect CSV {path}: {error}") from error
    required = {"defect_id", "severity", "module", "created_at"}
    missing = required.difference(frame.columns)
    if missing:
        raise AnalyticsInputError(f"Defect CSV is missing columns: {', '.join(sorted(missing))}")
    for column in required:
        frame[column] = frame[column].str.strip()
    if frame["defect_id"].eq("").any():
        raise AnalyticsInputError("Defect CSV contains a blank defect_id.")
    if frame["defect_id"].duplicated().any():
        duplicate_ids = frame.loc[frame["defect_id"].duplicated(keep=False), "defect_id"].unique().tolist()
        raise AnalyticsInputError(f"Duplicate defect IDs: {duplicate_ids}")
    if "status" not in frame:
        frame["status"] = pd.NA
    if "data_origin" not in frame:
        frame["data_origin"] = pd.NA
    synthetic_flags = frame["data_origin"].str.lower().str.startswith("synthetic").astype("boolean")
    frame["is_synthetic"] = synthetic_flags.mask(frame["data_origin"].eq(""), pd.NA)
    frame["source"] = path.name
    parsed_dates = pd.to_datetime(frame["created_at"], errors="coerce", utc=True)
    frame["created_at"] = parsed_dates.dt.strftime("%Y-%m-%dT%H:%M:%SZ")
    return frame.reindex(columns=DEFECT_COLUMNS)
