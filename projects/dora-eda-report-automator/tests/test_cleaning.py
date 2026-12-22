"""
Unit tests for the business cleaning rules.
"""

from pathlib import Path

import pandas as pd
import pytest

from dora.cleaning import REQUIRED_COLUMNS, clean_data

SAMPLE_CSV = Path(__file__).resolve().parents[1] / "data" / "raw" / "insurance.csv"


def build_dirty_frame() -> pd.DataFrame:
    """A small dirty dataset that triggers every cleaning rule once."""
    return pd.DataFrame(
        [
            [30, "male", 25.0, 1, " YES ", "Southeast", 1000.0],
            [30, "male", 25.0, 1, "yes", "southeast", 1000.0],  # duplicate after normalization
            [40, "female", 30.0, 0, "no", " northwest ", 2000.0],
            [31, "unknown", 22.0, 0, "no", "northeast", 1500.0],  # invalid category -> dropped
            [999, "male", 22.0, 0, "no", "northwest", 1600.0],  # out of range -> dropped
            [35, "female", "abc", 0, "no", "southwest", 1700.0],  # invalid numeric -> dropped
            [45, "female", 28.0, 2, "no", pd.NA, 1800.0],  # missing region -> dropped
            [55, "male", 35.0, 1, "yes", "northeast", 5000.0],
        ],
        columns=[" Age ", "Sex", "BMI", "children", "smoker", "REGION", "charges "],
    )


def test_clean_data_applies_all_rules():
    clean_df, report = clean_data(build_dirty_frame())

    assert list(clean_df.columns[: len(REQUIRED_COLUMNS)]) == REQUIRED_COLUMNS
    assert report["raw_rows"] == 8
    assert report["clean_rows"] == 3
    assert report["removed_duplicates"] == 1
    assert report["removed_missing_rows"] == 4
    assert report["invalid_numeric_cells"] == 1
    assert report["invalid_category_cells"] == 1
    assert report["out_of_range_cells"] == 1
    assert report["missing_cells_after"] == 0

    assert set(clean_df["smoker"]) == {"yes", "no"}
    assert set(clean_df["region"]) == {"southeast", "northwest", "northeast"}
    assert clean_df["is_smoker"].tolist() == [1, 0, 1]
    assert clean_df["is_high_risk"].tolist() == [0, 0, 1]
    assert clean_df["age_group"].tolist() == ["30-39岁", "40-49岁", "50岁及以上"]

    rule_names = [row["rule_name"] for row in report["rules"]]
    for expected in [
        "standardize_columns",
        "normalize_text",
        "deduplicate",
        "coerce_numeric",
        "validate_category",
        "range_check",
        "handle_missing",
        "flag_outliers_iqr",
        "derive_dimensions",
    ]:
        assert expected in rule_names


def test_clean_data_requires_mandatory_columns():
    df = pd.DataFrame({"age": [30], "bmi": [22.0]})
    with pytest.raises(ValueError, match="Missing required columns"):
        clean_data(df)


def test_clean_data_on_real_insurance_sample():
    raw_df = pd.read_csv(SAMPLE_CSV)
    clean_df, report = clean_data(raw_df)

    assert report["raw_rows"] == 1338
    assert report["clean_rows"] == 1337
    assert report["removed_duplicates"] == 1
    assert report["removed_missing_rows"] == 0
    assert report["missing_cells_after"] == 0
    assert report["invalid_numeric_cells"] == 0
    assert report["invalid_category_cells"] == 0
    assert report["outlier_counts"]["charges"] > 0
    assert report["outlier_counts"]["bmi"] > 0
    assert len(clean_df) == 1337
    assert clean_df["is_smoker"].sum() == int((clean_df["smoker"] == "yes").sum())
