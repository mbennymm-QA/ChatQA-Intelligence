from __future__ import annotations

import argparse
from datetime import datetime, timezone
from pathlib import Path
import sys
from typing import Sequence

import pandas as pd

from .loaders import (
    AnalyticsInputError,
    load_defects_csv,
    load_playwright_reports,
    load_quality_evaluation_reports,
    load_traceability_csv,
)
from .queries import run_sql_queries
from .reporting import build_analytics_report, write_analytics_outputs


ROOT = Path(__file__).resolve().parents[1]


def _paths(values: list[str] | None, defaults: list[Path]) -> list[Path]:
    selected = [Path(value) for value in values] if values else defaults
    return [path if path.is_absolute() else ROOT / path for path in selected]


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Analyze Playwright, AI evaluation, traceability, and defect artifacts.",
    )
    parser.add_argument(
        "--playwright",
        action="append",
        help="Playwright JSON reporter output; repeat for historical runs.",
    )
    parser.add_argument(
        "--quality",
        action="append",
        help="AI evaluation JSON report; repeat to compare evaluation runs.",
    )
    parser.add_argument(
        "--traceability",
        default="reports/traceability.csv",
        help="Existing traceability CSV (default: reports/traceability.csv).",
    )
    parser.add_argument(
        "--defects",
        action="append",
        help="Defect CSV; repeat to combine exports. Defaults to labeled synthetic demo rows.",
    )
    parser.add_argument(
        "--output-dir",
        default="reports/analytics",
        help="Output folder (default: reports/analytics).",
    )
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    playwright_paths = _paths(args.playwright, [])
    quality_paths = _paths(
        args.quality,
        [Path("reports/quality-evaluation/quality-evaluation.json")],
    )
    defect_paths = _paths(
        args.defects,
        [Path("data/defects-demo-synthetic.csv")],
    )
    traceability_path = Path(args.traceability)
    if not traceability_path.is_absolute():
        traceability_path = ROOT / traceability_path
    output_directory = Path(args.output_dir)
    if not output_directory.is_absolute():
        output_directory = ROOT / output_directory

    try:
        tables = {
            "playwright_tests": load_playwright_reports(playwright_paths),
            "evaluations": load_quality_evaluation_reports(quality_paths),
            "defects": _combine_defect_files(defect_paths),
            "traceability": load_traceability_csv(traceability_path),
        }
        sources = {
            "playwright_json": {
                "files": [str(path.resolve()) for path in playwright_paths],
                "record_count": len(tables["playwright_tests"]),
                "provenance": (
                    "provided Playwright JSON; input provenance is not embedded"
                    if not tables["playwright_tests"].empty else "no report supplied"
                ),
            },
            "ai_evaluation_json": {
                "files": [str(path.resolve()) for path in quality_paths],
                "record_count": len(tables["evaluations"]),
                "provenance": _provenance_label(tables["evaluations"]),
            },
            "traceability_csv": {
                "file": str(traceability_path.resolve()),
                "record_count": len(tables["traceability"]),
                "provenance": "automation case classifications, not raw test results",
            },
            "defect_csv": {
                "files": [str(path.resolve()) for path in defect_paths],
                "record_count": len(tables["defects"]),
                "provenance": _provenance_label(tables["defects"]),
            },
        }
        sql_results = run_sql_queries(tables)
        report = build_analytics_report(
            tables,
            sql_results,
            sources,
            generated_at=datetime.now(timezone.utc).isoformat(),
        )
        outputs = write_analytics_outputs(report, tables, output_directory)
    except (AnalyticsInputError, OSError, ValueError) as error:
        print(f"Analytics failed: {error}", file=sys.stderr)
        return 2

    print(f"Analytics report written to {output_directory.resolve()}")
    print(f"Playwright input records: {sources['playwright_json']['record_count']}")
    print(f"AI evaluation records: {sources['ai_evaluation_json']['record_count']} ({sources['ai_evaluation_json']['provenance']})")
    print(f"Defect records: {sources['defect_csv']['record_count']} ({sources['defect_csv']['provenance']})")
    print(f"Traceability classifications: {sources['traceability_csv']['record_count']}")
    for output in outputs:
        print(output)
    return 0


def _combine_defect_files(paths: list[Path]) -> pd.DataFrame:
    from .loaders import DEFECT_COLUMNS

    frames = [load_defects_csv(path) for path in paths]
    if not frames:
        return pd.DataFrame(columns=DEFECT_COLUMNS)
    combined = pd.concat(frames, ignore_index=True)
    if combined["defect_id"].duplicated().any():
        duplicate_ids = combined.loc[
            combined["defect_id"].duplicated(keep=False), "defect_id"
        ].unique().tolist()
        raise AnalyticsInputError(f"Duplicate defect IDs across inputs: {duplicate_ids}")
    return combined


def _provenance_label(frame: pd.DataFrame) -> str:
    if frame.empty:
        return "unavailable"
    values = frame["is_synthetic"].dropna().astype(bool).unique().tolist()
    if not values:
        return "unknown"
    if all(values):
        return "synthetic"
    if any(values):
        return "mixed"
    return "provided; not labeled synthetic"


if __name__ == "__main__":
    raise SystemExit(main())
