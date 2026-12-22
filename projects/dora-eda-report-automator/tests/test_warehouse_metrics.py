"""
Tests for the SQLite warehouse, SQL metric layer and pandas parity helpers.
"""

import sqlite3
from pathlib import Path

import pandas as pd

from dora.cleaning import clean_data
from dora.metrics import (
    build_conclusions,
    parse_metrics_sql,
    run_metrics,
    summarize_age_group,
    summarize_overview,
    summarize_region,
    summarize_smoker,
)
from dora.warehouse import REGION_NAMES, build_warehouse

METRICS_SQL = Path(__file__).resolve().parents[1] / "sql" / "metrics.sql"


def build_valid_frame() -> pd.DataFrame:
    """A valid dataset covering multiple regions, age groups, BMI levels and smoking status."""
    return pd.DataFrame(
        [
            [25, "male", 22.0, 0, "no", "northeast", 1000.0],
            [32, "female", 27.0, 1, "no", "northeast", 1200.0],
            [38, "male", 31.0, 2, "yes", "southeast", 4000.0],
            [45, "female", 21.0, 1, "no", "southeast", 1500.0],
            [52, "male", 33.0, 0, "yes", "northwest", 5000.0],
            [58, "female", 24.0, 3, "no", "southwest", 1800.0],
        ],
        columns=["age", "sex", "bmi", "children", "smoker", "region", "charges"],
    )


def test_parse_metrics_sql_definitions():
    definitions = parse_metrics_sql(METRICS_SQL.read_text(encoding="utf-8"))
    names = [item["name"] for item in definitions]
    assert names == [
        "overview_kpi",
        "region_ranking",
        "age_group_profile",
        "smoker_comparison",
        "region_smoker_matrix",
        "age_group_top_region",
        "bmi_level_profile",
        "quality_summary",
    ]
    for item in definitions:
        assert item["label"]
        assert item["formula"]
        assert item["sql"].upper().startswith(("SELECT", "WITH"))


def test_warehouse_tables_and_metric_results(tmp_path: Path):
    clean_df, quality = clean_data(build_valid_frame())
    db_path = build_warehouse(clean_df, tmp_path / "test.db", quality)

    connection = sqlite3.connect(db_path)
    try:
        tables = {
            row[0]
            for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
        }
        assert {"policies", "dim_region", "data_quality_log"}.issubset(tables)
        assert connection.execute("SELECT COUNT(*) FROM policies").fetchone()[0] == 6
        assert connection.execute("SELECT COUNT(*) FROM dim_region").fetchone()[0] == 4
        assert connection.execute("SELECT COUNT(*) FROM data_quality_log").fetchone()[0] == len(quality["rules"])
    finally:
        connection.close()

    results, definitions = run_metrics(db_path)
    assert len(results) == len(definitions) == 8

    overview = results["overview_kpi"].iloc[0]
    assert overview["policy_count"] == 6
    assert overview["total_charges"] == 14500.0
    assert overview["high_risk_count"] == 2
    assert overview["high_risk_rate_pct"] == 33.33

    region = results["region_ranking"]
    assert region["avg_charge_rank"].tolist() == [1, 2, 3, 4]
    assert round(region["total_charge_share_pct"].sum(), 0) == 100

    smoker = results["smoker_comparison"].set_index("smoker_group")
    assert smoker.loc["吸烟", "avg_charges"] == 4500.0
    assert smoker.loc["不吸烟", "avg_charges"] == 1375.0
    assert smoker.loc["吸烟", "vs_non_smoker_multiple"] == 3.27
    assert smoker.loc["不吸烟", "vs_non_smoker_multiple"] == 1.0

    matrix = results["region_smoker_matrix"]
    assert matrix["charge_rank_in_region"].min() == 1
    assert len(matrix) == 5

    top_regions = results["age_group_top_region"]
    assert len(top_regions) == 4
    assert top_regions["avg_charges"].max() == 5000.0

    quality_rows = results["quality_summary"]
    assert len(quality_rows) == len(quality["rules"])


def test_pandas_helpers_match_sql_results(tmp_path: Path):
    clean_df, quality = clean_data(build_valid_frame())
    db_path = build_warehouse(clean_df, tmp_path / "parity.db", quality)
    results, _ = run_metrics(db_path)

    sql_overview = results["overview_kpi"].iloc[0].to_dict()
    pandas_overview = summarize_overview(clean_df)
    for key in [
        "policy_count",
        "total_charges",
        "avg_charges",
        "avg_bmi",
        "avg_age",
        "smoker_rate_pct",
        "high_risk_count",
        "high_risk_rate_pct",
        "high_risk_avg_charges",
        "other_avg_charges",
    ]:
        assert pandas_overview[key] == sql_overview[key], key

    pandas_region = summarize_region(clean_df)
    sql_region = results["region_ranking"]
    pd.testing.assert_frame_equal(
        pandas_region[["region", "policy_count", "avg_charges", "avg_charge_rank"]].reset_index(drop=True),
        sql_region[["region", "policy_count", "avg_charges", "avg_charge_rank"]].reset_index(drop=True),
        check_dtype=False,
    )
    assert set(pandas_region["region"]) == set(REGION_NAMES.values())

    pandas_age = summarize_age_group(clean_df)
    sql_age = results["age_group_profile"]
    pd.testing.assert_frame_equal(
        pandas_age[["age_group", "policy_count", "avg_charges", "avg_charge_rank"]].reset_index(drop=True),
        sql_age[["age_group", "policy_count", "avg_charges", "avg_charge_rank"]].reset_index(drop=True),
        check_dtype=False,
    )

    pandas_smoker = summarize_smoker(clean_df)
    sql_smoker = results["smoker_comparison"]
    pd.testing.assert_frame_equal(
        pandas_smoker[["smoker_group", "policy_count", "avg_charges", "total_charges"]].reset_index(drop=True),
        sql_smoker[["smoker_group", "policy_count", "avg_charges", "total_charges"]].reset_index(drop=True),
        check_dtype=False,
    )


def test_conclusions_use_computed_numbers_only(tmp_path: Path):
    clean_df, quality = clean_data(build_valid_frame())
    db_path = build_warehouse(clean_df, tmp_path / "conclusions.db", quality)
    results, _ = run_metrics(db_path)
    overview = results["overview_kpi"].iloc[0].to_dict()

    conclusions = build_conclusions(
        overview,
        results["region_ranking"],
        results["age_group_profile"],
        results["smoker_comparison"],
        quality,
    )
    joined = "\n".join(conclusions)
    assert "有效保单 6 条" in joined
    assert "14,500.00 元" in joined
    assert "3.27 倍" in joined
    assert "高风险客户（吸烟且 BMI≥30）2 人" in joined
    assert "源数据 6 行" in joined
