from __future__ import annotations

from typing import Any

import pandas as pd


def latency_summary(values: Any, minimum_percentile_sample: int = 2) -> dict[str, Any]:
    numeric = pd.to_numeric(pd.Series(values, dtype="object"), errors="coerce").dropna()
    if numeric.empty:
        return {
            "count": 0,
            "average_ms": None,
            "median_ms": None,
            "p90_ms": None,
            "p95_ms": None,
        }
    summary: dict[str, Any] = {
        "count": int(numeric.count()),
        "average_ms": round(float(numeric.mean()), 2),
        "median_ms": round(float(numeric.median()), 2),
        "p90_ms": None,
        "p95_ms": None,
    }
    if numeric.count() >= minimum_percentile_sample:
        summary["p90_ms"] = round(float(numeric.quantile(0.9, interpolation="linear")), 2)
        summary["p95_ms"] = round(float(numeric.quantile(0.95, interpolation="linear")), 2)
    return summary


def numeric_score_summary(values: Any) -> dict[str, Any]:
    numeric = pd.to_numeric(pd.Series(values, dtype="object"), errors="coerce").dropna()
    if numeric.empty:
        return {
            "count": 0,
            "average": None,
            "median": None,
            "minimum": None,
            "maximum": None,
        }
    return {
        "count": int(numeric.count()),
        "average": round(float(numeric.mean()), 4),
        "median": round(float(numeric.median()), 4),
        "minimum": round(float(numeric.min()), 4),
        "maximum": round(float(numeric.max()), 4),
    }


def missing_value_counts(frame: pd.DataFrame) -> dict[str, int]:
    return {
        str(column): int(count)
        for column, count in frame.isna().sum().items()
        if int(count) > 0
    }
