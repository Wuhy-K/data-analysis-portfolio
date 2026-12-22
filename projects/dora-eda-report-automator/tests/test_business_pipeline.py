"""
End-to-end tests for the business analytics pipeline and config loader.
"""

import json
from pathlib import Path

import pandas as pd

from dora.analyzer import run_business_analysis
from dora.cleaning import clean_data
from dora.config_loader import load_config
from dora.data_loader import read_data
from dora.schema import Config

REPO_ROOT = Path(__file__).resolve().parents[1]
SAMPLE_CSV = REPO_ROOT / "data" / "raw" / "insurance.csv"
CONFIG_YAML = REPO_ROOT / "config.yaml"


def build_config(output_dir: Path) -> Config:
    """Business scenario config pointing to a temporary output directory."""
    return Config(
        input_file=SAMPLE_CSV,
        output_dir=output_dir,
        db_path=output_dir / "business.db",
        report_title="保险业务数据分析与自动报告",
        scenario="business",
    )


def test_repo_config_yaml_is_valid():
    config = load_config(CONFIG_YAML)
    assert config.scenario == "business"
    assert config.input_file == SAMPLE_CSV.resolve()
    assert config.output_dir == (REPO_ROOT / "output" / "business_report").resolve()
    assert config.db_path == (REPO_ROOT / "output" / "business_report" / "business.db").resolve()


def test_business_pipeline_end_to_end(tmp_path: Path):
    raw_df = read_data(SAMPLE_CSV)
    output_dir = tmp_path / "business_report"
    result = run_business_analysis(raw_df, build_config(output_dir), source_name="insurance.csv")

    assert result["report_path"].exists()
    assert result["excel_path"].exists()
    assert result["db_path"].exists()
    assert result["metrics_json_path"].exists()
    assert len(result["charts"]) == 4
    for chart in result["charts"]:
        assert (output_dir / chart["path"]).exists()

    html = result["report_path"].read_text(encoding="utf-8")
    assert "核心指标总览" in html
    assert "自动分析结论" in html
    assert "数据质量与清洗日志" in html
    assert "1,337" in html

    overview = result["overview"]
    deduped = raw_df.drop_duplicates()
    assert overview["policy_count"] == 1337 == len(deduped)
    assert overview["total_charges"] == round(float(deduped["charges"].sum()), 2)
    assert overview["avg_charges"] == round(float(deduped["charges"].mean()), 2)

    payload = json.loads(result["metrics_json_path"].read_text(encoding="utf-8"))
    assert payload["overview"]["policy_count"] == 1337
    assert len(payload["metrics"]) == 8
    assert len(payload["conclusions"]) >= 5

    excel_sheets = pd.ExcelFile(result["excel_path"]).sheet_names
    assert "KPI总览" in excel_sheets
    assert "指标口径" in excel_sheets
    assert "数据质量日志" in excel_sheets


def test_business_pipeline_respects_filtered_scope(tmp_path: Path):
    raw_df = read_data(SAMPLE_CSV)
    clean_df, quality = clean_data(raw_df)
    filtered = clean_df[clean_df["region"] == "southeast"].reset_index(drop=True)

    result = run_business_analysis(
        filtered,
        build_config(tmp_path / "filtered_report"),
        clean_df=filtered,
        quality_report=quality,
        scope_note="区域=东南",
        source_name="insurance.csv",
    )

    assert result["overview"]["policy_count"] == len(filtered)
    assert result["overview"]["total_charges"] == round(float(filtered["charges"].sum()), 2)
    html = result["report_path"].read_text(encoding="utf-8")
    assert "筛选范围：区域=东南" in html
    assert f"{len(filtered):,}" in html
