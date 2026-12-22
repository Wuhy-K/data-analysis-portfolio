"""
This module orchestrates the analysis pipelines.

Two scenarios are supported:
- "eda": the original DORA exploratory profiling pipeline.
- "business": clean data -> SQLite warehouse -> SQL metrics -> HTML/Excel report.
"""

import json
import logging
import math
import os
from pathlib import Path

import pandas as pd

from .cleaning import clean_data
from .export import export_metrics_excel
from .metrics import (
    build_conclusions,
    format_metric_table,
    format_value,
    overview_to_dict,
    run_metrics,
)
from .plots import bivariate, multivariate, univariate
from .plots.business import save_business_plots
from .profiling import generate_profile
from .reporting.generator import create_business_report, create_report
from .schema import Config
from .warehouse import build_warehouse

logger = logging.getLogger(__name__)


def run_analysis(df: pd.DataFrame, config: Config):
    """Executes the legacy EDA analysis pipeline defined in the config."""
    output_dir = config.output_dir
    charts_dir = os.path.join(output_dir, "charts")
    report_data = {"title": config.report_title}

    os.makedirs(charts_dir, exist_ok=True)

    if config.profile_enabled:
        logger.info("--- Running Step: Profile ---")
        report_data["profile"] = generate_profile(df)

    if config.univariate_enabled:
        logger.info("--- Running Step: Univariate ---")
        params = {"plot_types": config.univariate_plot_types, "max_categories": config.univariate_max_categories}
        report_data["univariate_plots"] = univariate.generate_plots(df, charts_dir, params)

    if config.bivariate_enabled:
        logger.info("--- Running Step: Bivariate ---")
        target = config.target_variable
        if config.bivariate_target_centric and not target:
            logger.warning("Bivariate 'target_centric' is true, but no 'target_variable' is defined. Skipping.")
        else:
            params = {
                "target_centric": config.bivariate_target_centric,
                "max_categories": config.bivariate_max_categories,
            }
            report_data["bivariate_plots"] = bivariate.generate_plots(df, target, charts_dir, params)

    if config.multivariate_enabled:
        logger.info("--- Running Step: Multivariate ---")
        params = {"correlation_cols": config.multivariate_correlation_cols}
        report_data["multivariate_plots"] = multivariate.generate_plots(df, charts_dir, params)

    logger.info("--- Generating HTML Report ---")
    create_report(report_data, output_dir)


def _to_native(value):
    """Convert numpy/pandas scalars into JSON friendly Python values."""
    if value is None or value is pd.NA:
        return None
    if hasattr(value, "item"):
        try:
            value = value.item()
        except (ValueError, AttributeError):
            pass
    if isinstance(value, float) and math.isnan(value):
        return None
    return value


def _build_kpi_cards(overview: dict) -> list[dict]:
    """Build the KPI cards displayed at the top of the business report."""
    return [
        {"label": "有效保单数", "value": f"{int(overview['policy_count']):,}"},
        {"label": "总保费（万元）", "value": f"{float(overview['total_charges']) / 10000:,.2f}"},
        {"label": "户均保费（元）", "value": f"{float(overview['avg_charges']):,.2f}"},
        {"label": "吸烟客户占比", "value": f"{float(overview['smoker_rate_pct']):.2f}%"},
        {"label": "高风险客户数", "value": f"{int(overview['high_risk_count']):,}"},
        {"label": "高风险客户占比", "value": f"{float(overview['high_risk_rate_pct']):.2f}%"},
        {"label": "高风险户均保费（元）", "value": format_value(overview.get("high_risk_avg_charges"))},
        {"label": "平均 BMI", "value": f"{float(overview['avg_bmi']):.2f}"},
    ]


def _build_quality_cards(quality_report: dict) -> list[dict]:
    """Build summary cards for the data quality section."""
    outlier_counts = quality_report.get("outlier_counts", {})
    invalid_total = (
        int(quality_report.get("invalid_numeric_cells", 0))
        + int(quality_report.get("invalid_category_cells", 0))
        + int(quality_report.get("out_of_range_cells", 0))
    )
    return [
        {"label": "原始行数", "value": f"{int(quality_report['raw_rows']):,}"},
        {"label": "清洗后行数", "value": f"{int(quality_report['clean_rows']):,}"},
        {"label": "删除重复行", "value": f"{int(quality_report['removed_duplicates']):,}"},
        {"label": "缺失剔除行", "value": f"{int(quality_report.get('removed_missing_rows', 0)):,}"},
        {"label": "非法 / 越界单元格", "value": f"{invalid_total:,}"},
        {
            "label": "IQR 异常值（BMI / 保费，仅标记）",
            "value": f"{int(outlier_counts.get('bmi', 0))} / {int(outlier_counts.get('charges', 0))}",
        },
    ]


def run_business_analysis(
    df: pd.DataFrame,
    config: Config,
    *,
    clean_df: pd.DataFrame | None = None,
    quality_report: dict | None = None,
    scope_note: str | None = None,
    source_name: str | None = None,
) -> dict:
    """
    Execute the business analytics pipeline.

    When clean_df is provided (for example the filtered dataframe from the
    Streamlit dashboard), the cleaning step is skipped but the original quality
    report is still stored in the warehouse and report.
    """
    if clean_df is None:
        clean_df, computed_quality = clean_data(df)
        quality_report = quality_report or computed_quality
    elif quality_report is None:
        _, quality_report = clean_data(df)

    output_dir = Path(config.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)
    charts_dir = output_dir / "charts"
    charts_dir.mkdir(parents=True, exist_ok=True)

    db_path = Path(config.db_path) if config.db_path else output_dir / "business.db"

    logger.info("--- Step 1/5: Build SQLite warehouse (%s) ---", db_path)
    build_warehouse(clean_df, db_path, quality_report)

    logger.info("--- Step 2/5: Run SQL metric layer ---")
    metric_results, definitions = run_metrics(db_path, config.metrics_sql)
    overview = overview_to_dict(metric_results["overview_kpi"])

    logger.info("--- Step 3/5: Build conclusions and charts ---")
    conclusions = build_conclusions(
        overview,
        metric_results["region_ranking"],
        metric_results["age_group_profile"],
        metric_results["smoker_comparison"],
        quality_report,
    )
    charts = save_business_plots(clean_df, charts_dir)

    logger.info("--- Step 4/5: Render HTML report ---")
    metric_tables = [
        {
            "label": definition["label"],
            "formula": definition["formula"],
            "table": format_metric_table(metric_results[definition["name"]]),
        }
        for definition in definitions
        if definition["name"] not in {"overview_kpi", "quality_summary"}
    ]
    quality_table = format_metric_table(metric_results.get("quality_summary", pd.DataFrame()))

    report_data = {
        "title": config.report_title,
        "entity_name": config.entity_name,
        "target_label": config.target_label,
        "source_name": source_name or config.input_file.name,
        "scope_note": scope_note,
        "kpi_cards": _build_kpi_cards(overview),
        "conclusions": conclusions,
        "quality_cards": _build_quality_cards(quality_report),
        "quality_table": quality_table,
        "metric_tables": metric_tables,
        "charts": charts,
    }
    report_path = create_business_report(report_data, output_dir)

    logger.info("--- Step 5/5: Export Excel workbook and metric JSON ---")
    excel_path = export_metrics_excel(metric_results, definitions, output_dir / "business_metrics.xlsx")

    metrics_dump = [
        {
            "name": definition["name"],
            "label": definition["label"],
            "formula": definition["formula"],
            "rows": json.loads(metric_results[definition["name"]].to_json(orient="records", force_ascii=False)),
        }
        for definition in definitions
    ]
    metrics_payload = {
        "source_name": source_name or str(config.input_file.name),
        "scope_note": scope_note,
        "overview": {key: _to_native(value) for key, value in overview.items()},
        "conclusions": conclusions,
        "quality": quality_report,
        "metrics": metrics_dump,
    }
    metrics_json_path = output_dir / "metrics.json"
    metrics_json_path.write_text(json.dumps(metrics_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    return {
        "output_dir": output_dir,
        "report_path": report_path,
        "excel_path": excel_path,
        "db_path": db_path,
        "metrics_json_path": metrics_json_path,
        "clean_df": clean_df,
        "quality": quality_report,
        "overview": overview,
        "conclusions": conclusions,
        "metric_results": metric_results,
        "definitions": definitions,
        "charts": charts,
    }
