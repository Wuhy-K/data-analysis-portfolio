"""
SQLite warehouse loader for the business analytics pipeline.

Creates the tables defined in sql/schema.sql, loads cleaned policies,
loads the region dimension table and records the data quality log.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pandas as pd

from .cleaning import REQUIRED_COLUMNS

DEFAULT_SCHEMA_PATH = Path(__file__).resolve().parents[2] / "sql" / "schema.sql"

REGION_NAMES: dict[str, str] = {
    "northeast": "东北",
    "northwest": "西北",
    "southeast": "东南",
    "southwest": "西南",
}

POLICY_COLUMNS = REQUIRED_COLUMNS + [
    "is_smoker",
    "age_group",
    "age_group_order",
    "bmi_level",
    "bmi_level_order",
    "is_high_risk",
]


def build_warehouse(
    clean_df: pd.DataFrame,
    db_path: str | Path,
    quality_report: dict,
    schema_path: str | Path | None = None,
) -> Path:
    """Rebuild the SQLite warehouse and return the database path."""
    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    if db_path.exists():
        db_path.unlink()

    schema_file = Path(schema_path) if schema_path else DEFAULT_SCHEMA_PATH
    if not schema_file.exists():
        raise FileNotFoundError(f"Schema file not found: {schema_file}")

    connection = sqlite3.connect(db_path)
    try:
        connection.executescript(schema_file.read_text(encoding="utf-8"))

        connection.executemany(
            "INSERT INTO dim_region (region_code, region_cn) VALUES (?, ?)",
            list(REGION_NAMES.items()),
        )

        rows = [
            tuple(row[col] for col in POLICY_COLUMNS)
            for _, row in clean_df[POLICY_COLUMNS].iterrows()
        ]
        placeholders = ", ".join(["?"] * len(POLICY_COLUMNS))
        connection.executemany(
            f"INSERT INTO policies ({', '.join(POLICY_COLUMNS)}) VALUES ({placeholders})",
            rows,
        )

        quality_rows = [
            (
                rule["rule_name"],
                rule["column_name"],
                rule["action"],
                int(rule["affected_rows"]),
                rule["detail"],
            )
            for rule in quality_report.get("rules", [])
        ]
        connection.executemany(
            """
            INSERT INTO data_quality_log (rule_name, column_name, action, affected_rows, detail)
            VALUES (?, ?, ?, ?, ?)
            """,
            quality_rows,
        )
        connection.commit()
    finally:
        connection.close()

    return db_path
