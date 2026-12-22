"""
Data quality checks and cleaning rules for the business analytics pipeline.

The module turns a raw dataframe into an analysis-ready dataframe and returns
a structured quality report that can be shown in the HTML report and stored
in the SQLite warehouse for auditing.
"""

from __future__ import annotations

import pandas as pd

REQUIRED_COLUMNS = ["age", "sex", "bmi", "children", "smoker", "region", "charges"]

NUMERIC_RANGES: dict[str, tuple[float, float]] = {
    "age": (18, 100),
    "bmi": (10.0, 80.0),
    "children": (0, 10),
    "charges": (0, 1_000_000),
}

CATEGORY_DOMAINS: dict[str, set[str]] = {
    "sex": {"male", "female"},
    "smoker": {"yes", "no"},
    "region": {"northeast", "northwest", "southeast", "southwest"},
}

OUTLIER_COLUMNS = ["bmi", "charges"]

AGE_BIN_EDGES = [17, 29, 39, 49, 100]
AGE_BIN_LABELS = ["18-29岁", "30-39岁", "40-49岁", "50岁及以上"]
AGE_BIN_ORDER = [1, 2, 3, 4]

BMI_BIN_EDGES = [0, 18.5, 25.0, 30.0, 100]
BMI_BIN_LABELS = ["偏瘦", "正常", "超重", "肥胖"]
BMI_BIN_ORDER = [1, 2, 3, 4]

HIGH_RISK_BMI_THRESHOLD = 30.0


def _log(rule_name: str, column_name: str, action: str, affected_rows: int, detail: str) -> dict:
    """Build one row of the quality log."""
    return {
        "rule_name": rule_name,
        "column_name": column_name,
        "action": action,
        "affected_rows": int(affected_rows),
        "detail": detail,
    }


def _iqr_outlier_mask(series: pd.Series) -> pd.Series:
    """Return a boolean mask of IQR outliers for a numeric series."""
    q1 = series.quantile(0.25)
    q3 = series.quantile(0.75)
    iqr = q3 - q1
    lower = q1 - 1.5 * iqr
    upper = q3 + 1.5 * iqr
    return (series < lower) | (series > upper)


def clean_data(df: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    """
    Apply the business cleaning rules and return (clean_df, quality_report).

    The rules are intentionally explicit so that every number in the report can
    be traced back to a concrete rule and its affected row count.
    """
    work = df.copy()
    logs: list[dict] = []

    raw_rows, raw_columns = int(work.shape[0]), int(work.shape[1])

    # 1. Standardize column names and check required schema.
    original_columns = list(work.columns)
    work.columns = [str(col).strip().lower().replace(" ", "_") for col in work.columns]
    renamed = sum(1 for old, new in zip(original_columns, work.columns) if old != new)
    logs.append(
        _log(
            "standardize_columns",
            "all",
            "rename",
            renamed,
            "列名去空格、转小写，空格替换为下划线",
        )
    )

    missing_columns = [col for col in REQUIRED_COLUMNS if col not in work.columns]
    if missing_columns:
        raise ValueError(f"Missing required columns: {', '.join(missing_columns)}")
    logs.append(
        _log(
            "schema_check",
            ",".join(REQUIRED_COLUMNS),
            "validate",
            0,
            "校验 7 个必需字段全部存在",
        )
    )

    # 2. Normalize text columns (trim whitespace, lower case).
    text_changed = 0
    for col in CATEGORY_DOMAINS:
        original = work[col]
        normalized = original.where(original.isna(), original.astype("string").str.strip().str.lower())
        text_changed += int((original.notna() & (original.astype("string") != normalized.astype("string"))).sum())
        work[col] = normalized.astype(object)
    logs.append(
        _log(
            "normalize_text",
            ",".join(CATEGORY_DOMAINS),
            "normalize",
            text_changed,
            "去首尾空格并统一小写（sex / smoker / region）",
        )
    )

    # 3. Remove exact duplicate rows after normalization.
    duplicate_mask = work.duplicated(keep="first")
    removed_duplicates = int(duplicate_mask.sum())
    work = work[~duplicate_mask].reset_index(drop=True)
    logs.append(
        _log(
            "deduplicate",
            "all",
            "drop",
            removed_duplicates,
            "删除完全重复记录，保留首条",
        )
    )

    # 4. Coerce numeric columns; invalid strings become missing values.
    invalid_numeric_cells = 0
    for col in NUMERIC_RANGES:
        original = work[col]
        converted = pd.to_numeric(original, errors="coerce")
        invalid_mask = original.notna() & converted.isna()
        invalid_numeric_cells += int(invalid_mask.sum())
        work[col] = converted
    logs.append(
        _log(
            "coerce_numeric",
            ",".join(NUMERIC_RANGES),
            "coerce",
            invalid_numeric_cells,
            "非数值内容无法解析时置为空值",
        )
    )

    # 5. Validate categorical domains; invalid labels become missing values.
    invalid_category_cells = 0
    for col, domain in CATEGORY_DOMAINS.items():
        invalid_mask = work[col].notna() & ~work[col].isin(domain)
        invalid_category_cells += int(invalid_mask.sum())
        work.loc[invalid_mask, col] = pd.NA
    logs.append(
        _log(
            "validate_category",
            ",".join(CATEGORY_DOMAINS),
            "nullify",
            invalid_category_cells,
            "不在合法枚举内的取值置为空值（sex / smoker / region）",
        )
    )

    # 6. Range validation for numeric business fields.
    out_of_range_cells = 0
    for col, (lower, upper) in NUMERIC_RANGES.items():
        values = work[col]
        invalid_mask = values.notna() & ((values < lower) | (values > upper))
        out_of_range_cells += int(invalid_mask.sum())
        work.loc[invalid_mask, col] = pd.NA
    logs.append(
        _log(
            "range_check",
            ",".join(NUMERIC_RANGES),
            "nullify",
            out_of_range_cells,
            "超出合理业务区间的值置为空值（age 18-100、bmi 10-80 等）",
        )
    )

    # 7. Missing value handling: drop rows with missing key fields.
    missing_by_column = {
        col: int(work[col].isna().sum()) for col in REQUIRED_COLUMNS if int(work[col].isna().sum()) > 0
    }
    missing_cells_before = int(work[REQUIRED_COLUMNS].isna().sum().sum())
    valid_mask = work[REQUIRED_COLUMNS].notna().all(axis=1)
    removed_missing_rows = int((~valid_mask).sum())
    work = work[valid_mask].reset_index(drop=True)
    logs.append(
        _log(
            "handle_missing",
            ",".join(REQUIRED_COLUMNS),
            "drop",
            removed_missing_rows,
            "关键字段缺失的记录整行剔除，不做主观填补",
        )
    )

    # 8. Cast numeric columns to clean types.
    work["age"] = work["age"].astype(int)
    work["children"] = work["children"].astype(int)
    work["bmi"] = work["bmi"].astype(float)
    work["charges"] = work["charges"].astype(float)

    # 9. Flag IQR outliers without dropping them (kept for business review).
    outlier_counts: dict[str, int] = {}
    for col in OUTLIER_COLUMNS:
        outlier_mask = _iqr_outlier_mask(work[col])
        outlier_counts[col] = int(outlier_mask.sum())
        logs.append(
            _log(
                "flag_outliers_iqr",
                col,
                "flag_only",
                int(outlier_mask.sum()),
                "IQR 1.5 倍法则识别异常值，仅标记不删除",
            )
        )

    # 10. Derived business dimensions used by SQL metrics and charts.
    work["is_smoker"] = (work["smoker"] == "yes").astype(int)
    work["age_group"] = pd.cut(work["age"], bins=AGE_BIN_EDGES, labels=AGE_BIN_LABELS, ordered=True)
    work["age_group"] = work["age_group"].astype(str)
    age_group_map = dict(zip(AGE_BIN_LABELS, AGE_BIN_ORDER))
    work["age_group_order"] = work["age_group"].map(age_group_map).astype(int)

    work["bmi_level"] = pd.cut(work["bmi"], bins=BMI_BIN_EDGES, labels=BMI_BIN_LABELS, ordered=True)
    work["bmi_level"] = work["bmi_level"].astype(str)
    bmi_level_map = dict(zip(BMI_BIN_LABELS, BMI_BIN_ORDER))
    work["bmi_level_order"] = work["bmi_level"].map(bmi_level_map).astype(int)
    work["is_high_risk"] = ((work["is_smoker"] == 1) & (work["bmi"] >= HIGH_RISK_BMI_THRESHOLD)).astype(int)

    logs.append(
        _log(
            "derive_dimensions",
            "age_group,bmi_level,is_smoker,is_high_risk",
            "derive",
            int(work.shape[0]),
            "派生年龄段、BMI 分层、是否吸烟与高风险标识（吸烟且 BMI≥30）",
        )
    )

    clean_rows = int(work.shape[0])
    report = {
        "raw_rows": raw_rows,
        "raw_columns": raw_columns,
        "clean_rows": clean_rows,
        "clean_columns": int(work.shape[1]),
        "removed_rows": raw_rows - clean_rows,
        "removed_duplicates": removed_duplicates,
        "removed_missing_rows": removed_missing_rows,
        "missing_cells_before": missing_cells_before,
        "missing_cells_after": int(work[REQUIRED_COLUMNS].isna().sum().sum()),
        "missing_by_column": missing_by_column,
        "invalid_numeric_cells": invalid_numeric_cells,
        "invalid_category_cells": invalid_category_cells,
        "out_of_range_cells": out_of_range_cells,
        "outlier_counts": outlier_counts,
        "rules": logs,
    }
    return work, report
