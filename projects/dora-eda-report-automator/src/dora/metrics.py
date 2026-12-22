"""
Metric layer for the business analytics pipeline.

Two execution paths share the same business definitions:
- SQLite SQL queries in sql/metrics.sql for the warehouse and automatic report.
- Pandas aggregation helpers for the interactive Streamlit filters.
"""

from __future__ import annotations

import numbers
import re
import sqlite3
from pathlib import Path

import pandas as pd

from .cleaning import HIGH_RISK_BMI_THRESHOLD
from .warehouse import REGION_NAMES

DEFAULT_METRICS_PATH = Path(__file__).resolve().parents[2] / "sql" / "metrics.sql"

COLUMN_LABELS: dict[str, str] = {
    "policy_count": "有效保单数",
    "total_charges": "总保费（元）",
    "avg_charges": "户均保费（元）",
    "avg_bmi": "平均 BMI",
    "avg_age": "平均年龄（岁）",
    "smoker_rate_pct": "吸烟客户占比（%）",
    "high_risk_count": "高风险客户数",
    "high_risk_rate_pct": "高风险客户占比（%）",
    "high_risk_avg_charges": "高风险客户户均保费（元）",
    "other_avg_charges": "其他客户户均保费（元）",
    "region": "区域",
    "avg_charge_rank": "户均保费排名",
    "total_charge_share_pct": "总保费占比（%）",
    "age_group": "年龄段",
    "smoker_group": "吸烟情况",
    "vs_non_smoker_multiple": "相对非吸烟客户倍数",
    "charge_rank_in_region": "区域内排名",
    "top_region": "保费最高区域",
    "bmi_level": "BMI 分层",
    "rule_name": "规则名",
    "column_name": "作用字段",
    "action": "处理动作",
    "affected_rows": "影响行数",
    "detail": "规则说明",
}


def parse_metrics_sql(sql_text: str) -> list[dict]:
    """Parse a metrics.sql file into metric definitions."""
    blocks: list[dict] = []
    current: dict | None = None

    for raw_line in sql_text.splitlines():
        stripped = raw_line.strip()
        metric_match = re.match(r"^--\s*@metric:\s*(\S+)", stripped)
        if metric_match:
            if current is not None:
                blocks.append(current)
            current = {
                "name": metric_match.group(1),
                "label": metric_match.group(1),
                "formula": "",
                "sql_lines": [],
            }
            continue
        if current is None:
            continue
        label_match = re.match(r"^--\s*@label:\s*(.+)$", stripped)
        if label_match:
            current["label"] = label_match.group(1).strip()
            continue
        formula_match = re.match(r"^--\s*@formula:\s*(.+)$", stripped)
        if formula_match:
            current["formula"] = formula_match.group(1).strip()
            continue
        current["sql_lines"].append(raw_line)

    if current is not None:
        blocks.append(current)

    definitions: list[dict] = []
    for block in blocks:
        sql = "\n".join(block["sql_lines"]).strip().rstrip(";").strip()
        if sql:
            definitions.append(
                {
                    "name": block["name"],
                    "label": block["label"],
                    "formula": block["formula"],
                    "sql": sql,
                }
            )
    return definitions


def run_metrics(
    db_path: str | Path,
    metrics_path: str | Path | None = None,
) -> tuple[dict[str, pd.DataFrame], list[dict]]:
    """Execute every metric SQL against the SQLite warehouse."""
    sql_file = Path(metrics_path) if metrics_path else DEFAULT_METRICS_PATH
    if not sql_file.exists():
        raise FileNotFoundError(f"Metrics SQL file not found: {sql_file}")

    definitions = parse_metrics_sql(sql_file.read_text(encoding="utf-8"))
    results: dict[str, pd.DataFrame] = {}

    connection = sqlite3.connect(db_path)
    try:
        for definition in definitions:
            results[definition["name"]] = pd.read_sql_query(definition["sql"], connection)
    finally:
        connection.close()

    return results, definitions


def overview_to_dict(overview_df: pd.DataFrame) -> dict:
    """Convert the single-row overview metric result into a plain dict."""
    if overview_df.empty:
        return {}
    return overview_df.iloc[0].to_dict()


def _region_cn(series: pd.Series) -> pd.Series:
    """Map region codes to Chinese display names."""
    return series.map(lambda value: REGION_NAMES.get(str(value), str(value)))


def summarize_overview(df: pd.DataFrame) -> dict:
    """Pandas version of overview_kpi, used by interactive filters."""
    count = len(df)
    if count == 0:
        return {
            "policy_count": 0,
            "total_charges": 0.0,
            "avg_charges": 0.0,
            "avg_bmi": 0.0,
            "avg_age": 0.0,
            "smoker_rate_pct": 0.0,
            "high_risk_count": 0,
            "high_risk_rate_pct": 0.0,
            "high_risk_avg_charges": None,
            "other_avg_charges": None,
        }

    high_risk_mask = (
        df["is_high_risk"] == 1
        if "is_high_risk" in df.columns
        else (df["is_smoker"] == 1) & (df["bmi"] >= HIGH_RISK_BMI_THRESHOLD)
    )
    high_risk_count = int(high_risk_mask.sum())
    return {
        "policy_count": int(count),
        "total_charges": round(float(df["charges"].sum()), 2),
        "avg_charges": round(float(df["charges"].mean()), 2),
        "avg_bmi": round(float(df["bmi"].mean()), 2),
        "avg_age": round(float(df["age"].mean()), 1),
        "smoker_rate_pct": round(float(df["is_smoker"].mean()) * 100, 2),
        "high_risk_count": high_risk_count,
        "high_risk_rate_pct": round(high_risk_count / count * 100, 2),
        "high_risk_avg_charges": round(float(df.loc[high_risk_mask, "charges"].mean()), 2) if high_risk_count else None,
        "other_avg_charges": round(float(df.loc[~high_risk_mask, "charges"].mean()), 2)
        if high_risk_count < count
        else None,
    }


def summarize_region(df: pd.DataFrame) -> pd.DataFrame:
    """Pandas version of region_ranking."""
    columns = [
        "region",
        "policy_count",
        "total_charges",
        "avg_charges",
        "avg_bmi",
        "smoker_rate_pct",
        "avg_charge_rank",
        "total_charge_share_pct",
    ]
    if df.empty:
        return pd.DataFrame(columns=columns)

    summary = (
        df.assign(region_cn=_region_cn(df["region"]))
        .groupby("region_cn")
        .agg(
            policy_count=("charges", "size"),
            total_charges=("charges", "sum"),
            avg_charges=("charges", "mean"),
            avg_bmi=("bmi", "mean"),
            smoker_rate_pct=("is_smoker", "mean"),
        )
        .reset_index()
        .rename(columns={"region_cn": "region"})
    )
    summary["total_charges"] = summary["total_charges"].round(2)
    summary["avg_charges"] = summary["avg_charges"].round(2)
    summary["avg_bmi"] = summary["avg_bmi"].round(2)
    summary["smoker_rate_pct"] = (summary["smoker_rate_pct"] * 100).round(2)
    summary["avg_charge_rank"] = summary["avg_charges"].rank(method="min", ascending=False).astype(int)
    total = summary["total_charges"].sum()
    summary["total_charge_share_pct"] = (summary["total_charges"] / total * 100).round(2) if total else 0.0
    return summary.sort_values("avg_charge_rank")[columns].reset_index(drop=True)


def summarize_age_group(df: pd.DataFrame) -> pd.DataFrame:
    """Pandas version of age_group_profile."""
    columns = [
        "age_group",
        "policy_count",
        "avg_charges",
        "avg_bmi",
        "smoker_rate_pct",
        "avg_charge_rank",
    ]
    if df.empty:
        return pd.DataFrame(columns=columns)

    work = df.copy()
    if "age_group_order" not in work.columns:
        work["age_group_order"] = 0
    summary = (
        work.groupby(["age_group", "age_group_order"])
        .agg(
            policy_count=("charges", "size"),
            avg_charges=("charges", "mean"),
            avg_bmi=("bmi", "mean"),
            smoker_rate_pct=("is_smoker", "mean"),
        )
        .reset_index()
    )
    summary["avg_charges"] = summary["avg_charges"].round(2)
    summary["avg_bmi"] = summary["avg_bmi"].round(2)
    summary["smoker_rate_pct"] = (summary["smoker_rate_pct"] * 100).round(2)
    summary["avg_charge_rank"] = summary["avg_charges"].rank(method="min", ascending=False).astype(int)
    return summary.sort_values("age_group_order")[columns].reset_index(drop=True)


def summarize_smoker(df: pd.DataFrame) -> pd.DataFrame:
    """Pandas version of smoker_comparison."""
    columns = [
        "smoker_group",
        "policy_count",
        "avg_charges",
        "avg_bmi",
        "total_charges",
        "vs_non_smoker_multiple",
    ]
    if df.empty:
        return pd.DataFrame(columns=columns)

    summary = (
        df.assign(smoker_group=df["is_smoker"].map({1: "吸烟", 0: "不吸烟"}))
        .groupby("smoker_group")
        .agg(
            policy_count=("charges", "size"),
            avg_charges=("charges", "mean"),
            avg_bmi=("bmi", "mean"),
            total_charges=("charges", "sum"),
        )
        .reset_index()
    )
    summary["avg_charges"] = summary["avg_charges"].round(2)
    summary["avg_bmi"] = summary["avg_bmi"].round(2)
    summary["total_charges"] = summary["total_charges"].round(2)

    non_smoker_rows = summary[summary["smoker_group"] == "不吸烟"]["avg_charges"]
    non_smoker_avg = float(non_smoker_rows.iloc[0]) if not non_smoker_rows.empty else float("nan")
    multiples = [
        round(float(avg) / non_smoker_avg, 2)
        if non_smoker_avg and not pd.isna(non_smoker_avg)
        else float("nan")
        for avg in summary["avg_charges"]
    ]
    summary["vs_non_smoker_multiple"] = multiples
    order = {"吸烟": 0, "不吸烟": 1}
    summary["_order"] = summary["smoker_group"].map(order)
    return summary.sort_values("_order")[columns].reset_index(drop=True)


def format_value(value) -> str:
    """Format a metric cell for report display."""
    if value is None:
        return "—"
    if isinstance(value, bool):
        return "是" if value else "否"
    if pd.isna(value):
        return "—"
    if isinstance(value, numbers.Integral):
        return f"{int(value):,}"
    if isinstance(value, numbers.Real):
        return f"{float(value):,.2f}"
    return str(value)


def format_metric_table(df: pd.DataFrame) -> dict:
    """Convert a metric dataframe into template/excel friendly headers and rows."""
    headers = [COLUMN_LABELS.get(col, col) for col in df.columns]
    rows = [[format_value(value) for value in row] for row in df.itertuples(index=False, name=None)]
    return {"headers": headers, "rows": rows, "columns": list(df.columns)}


def build_conclusions(
    overview: dict,
    region_df: pd.DataFrame,
    age_df: pd.DataFrame,
    smoker_df: pd.DataFrame,
    quality_report: dict | None = None,
) -> list[str]:
    """Build rule-based conclusions strictly from computed metric values."""
    if not overview or not overview.get("policy_count"):
        return ["当前筛选条件下没有可分析的记录，请调整筛选条件。"]

    conclusions: list[str] = []
    policy_count = int(overview["policy_count"])
    total_charges = float(overview["total_charges"])
    avg_charges = float(overview["avg_charges"])
    smoker_rate = float(overview["smoker_rate_pct"])
    conclusions.append(
        f"整体经营：有效保单 {policy_count:,} 条，总保费 {total_charges:,.2f} 元"
        f"（约 {total_charges / 10000:,.2f} 万元），户均保费 {avg_charges:,.2f} 元，"
        f"吸烟客户占比 {smoker_rate:.2f}%。"
    )

    if smoker_df is not None and len(smoker_df) == 2:
        smoker_row = smoker_df[smoker_df["smoker_group"] == "吸烟"]
        non_smoker_row = smoker_df[smoker_df["smoker_group"] == "不吸烟"]
        if not smoker_row.empty and not non_smoker_row.empty:
            smoker_avg = float(smoker_row["avg_charges"].iloc[0])
            non_smoker_avg = float(non_smoker_row["avg_charges"].iloc[0])
            multiple = smoker_row["vs_non_smoker_multiple"].iloc[0]
            smoker_total = float(smoker_row["total_charges"].iloc[0])
            share = smoker_total / total_charges * 100 if total_charges else 0.0
            multiple_text = (
                f"，是不吸烟客户的 {float(multiple):.2f} 倍" if pd.notna(multiple) and non_smoker_avg else ""
            )
            conclusions.append(
                f"吸烟因素：吸烟客户户均保费 {smoker_avg:,.2f} 元，不吸烟客户 {non_smoker_avg:,.2f} 元"
                f"{multiple_text}；吸烟客户贡献总保费的 {share:.2f}%。"
            )

    if region_df is not None and not region_df.empty:
        ranked = region_df.sort_values("avg_charges", ascending=False)
        highest = ranked.iloc[0]
        lowest = ranked.iloc[-1]
        gap_text = ""
        if float(lowest["avg_charges"]) > 0:
            gap = (float(highest["avg_charges"]) - float(lowest["avg_charges"])) / float(lowest["avg_charges"]) * 100
            gap_text = f"，最高与最低相差 {gap:.2f}%"
        top_share = ranked.sort_values("total_charge_share_pct", ascending=False).iloc[0]
        conclusions.append(
            f"区域表现：户均保费最高的是{highest['region']}（{float(highest['avg_charges']):,.2f} 元），"
            f"最低的是{lowest['region']}（{float(lowest['avg_charges']):,.2f} 元）{gap_text}；"
            f"总保费占比最高的是{top_share['region']}（{float(top_share['total_charge_share_pct']):.2f}%）。"
        )

    if age_df is not None and not age_df.empty:
        top_age = age_df.sort_values("avg_charges", ascending=False).iloc[0]
        top_smoker_age = age_df.sort_values("smoker_rate_pct", ascending=False).iloc[0]
        conclusions.append(
            f"年龄结构：{top_age['age_group']}客户户均保费最高（{float(top_age['avg_charges']):,.2f} 元）；"
            f"吸烟率最高的年龄段是{top_smoker_age['age_group']}（{float(top_smoker_age['smoker_rate_pct']):.2f}%）。"
        )

    high_risk_count = int(overview.get("high_risk_count", 0))
    high_risk_rate = float(overview.get("high_risk_rate_pct", 0.0))
    high_risk_avg = overview.get("high_risk_avg_charges")
    other_avg = overview.get("other_avg_charges")
    high_risk_text = (
        f"高风险客户（吸烟且 BMI≥{HIGH_RISK_BMI_THRESHOLD:g}）{high_risk_count:,} 人，占比 {high_risk_rate:.2f}%"
    )
    if high_risk_avg is not None and other_avg is not None and pd.notna(high_risk_avg) and pd.notna(other_avg):
        other_avg = float(other_avg)
        multiple = f"，户均保费 {float(high_risk_avg):,.2f} 元"
        if other_avg > 0:
            multiple += f"，是其他客户（{other_avg:,.2f} 元）的 {float(high_risk_avg) / other_avg:.2f} 倍"
        high_risk_text += multiple
    conclusions.append(high_risk_text + "。")

    if quality_report:
        outlier_counts = quality_report.get("outlier_counts", {})
        conclusions.append(
            f"数据质量：源数据 {int(quality_report['raw_rows']):,} 行，去重 {int(quality_report['removed_duplicates'])} 行、"
            f"缺失剔除 {int(quality_report.get('removed_missing_rows', 0))} 行后保留 {int(quality_report['clean_rows']):,} 行；"
            f"IQR 异常值仅标记不删除（BMI {int(outlier_counts.get('bmi', 0))} 条、保费 {int(outlier_counts.get('charges', 0))} 条）。"
        )

    return conclusions
