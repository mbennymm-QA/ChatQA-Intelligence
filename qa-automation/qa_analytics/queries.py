from __future__ import annotations

import re
import sqlite3
from pathlib import Path
from typing import Any

import pandas as pd


SQL_FILE = Path(__file__).parent / "sql" / "qa_analytics.sql"
EMPTY_TABLE_COLUMNS = {
    "playwright_tests": [
        "status", "module", "flaky", "duration_ms", "executed_at",
        "run_id", "failure_category",
    ],
    "evaluations": [
        "category", "overall_score", "status", "response_latency_ms",
        "is_synthetic", "source", "evaluated_at",
    ],
    "defects": ["severity", "created_at"],
    "traceability": ["module", "execution_classification"],
}


def load_sql_queries(path: Path = SQL_FILE) -> dict[str, str]:
    try:
        contents = path.read_text(encoding="utf-8")
    except OSError as error:
        raise ValueError(f"Cannot read SQL query file {path}: {error}") from error
    queries: dict[str, list[str]] = {}
    current_name: str | None = None
    for line in contents.splitlines():
        match = re.fullmatch(r"\s*--\s*query:\s*([a-z0-9_]+)\s*", line, re.IGNORECASE)
        if match:
            current_name = match.group(1)
            if current_name in queries:
                raise ValueError(f"Duplicate SQL query name: {current_name}")
            queries[current_name] = []
        elif current_name is not None:
            queries[current_name].append(line)
    parsed = {name: "\n".join(lines).strip() for name, lines in queries.items()}
    empty = [name for name, statement in parsed.items() if not statement]
    if not parsed or empty:
        raise ValueError(f"SQL query file has no statements or empty queries: {empty}")
    return parsed


def run_sql_queries(
    tables: dict[str, pd.DataFrame],
    query_path: Path = SQL_FILE,
) -> dict[str, list[dict[str, Any]]]:
    queries = load_sql_queries(query_path)
    connection = sqlite3.connect(":memory:")
    try:
        for table_name in ("playwright_tests", "evaluations", "defects", "traceability"):
            frame = tables.get(table_name)
            if frame is None:
                frame = pd.DataFrame(columns=EMPTY_TABLE_COLUMNS[table_name])
            safe_frame = frame.astype(object).where(pd.notna(frame), None)
            safe_frame.to_sql(table_name, connection, index=False, if_exists="replace")
        return {
            name: pd.read_sql_query(statement, connection).to_dict(orient="records")
            for name, statement in queries.items()
        }
    finally:
        connection.close()
