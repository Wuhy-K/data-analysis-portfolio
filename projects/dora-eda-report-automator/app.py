"""
Streamlit dashboard for DORA business analytics.

Data flow: upload / sample CSV -> Pandas cleaning -> interactive filters ->
KPI + charts + SQL metrics -> one-click HTML/Excel report generation.
"""

from __future__ import annotations

import shutil
import sys
import tempfile
from datetime import datetime
from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd
import streamlit as st

REPO_ROOT = Path(__file__).resolve().parent
SRC_DIR = REPO_ROOT / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from dora.analyzer import run_business_analysis
from dora.cleaning import clean_data
from dora.data_loader import read_data
from dora.metrics import (
    COLUMN_LABELS,
    build_conclusions,
    run_metrics,
    summarize_age_group,
    summarize_overview,
    summarize_region,
    summarize_smoker,
)
from dora.plots.business import create_business_figures
from dora.schema import Config
from dora.warehouse import REGION_NAMES, build_warehouse

SAMPLE_DATA_PATH = REPO_ROOT / "data" / "raw" / "insurance.csv"
OUTPUT_ROOT = REPO_ROOT / "output"


@st.cache_data(show_spinner=False)
def load_sample_data() -> tuple[pd.DataFrame, dict]:
    """Load and clean the bundled insurance sample."""
    raw_df = read_data(SAMPLE_DATA_PATH)
    return clean_data(raw_df)


@st.cache_data(show_spinner=False)
def load_uploaded_data(filename: str, payload: bytes) -> tuple[pd.DataFrame, dict]:
    """Persist an uploaded file to a temp path, read it and clean it."""
    suffix = Path(filename).suffix.lower()
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(payload)
        tmp_path = Path(tmp.name)
    try:
        raw_df = read_data(tmp_path)
        return clean_data(raw_df)
    finally:
        tmp_path.unlink(missing_ok=True)


@st.cache_data(show_spinner=False)
def compute_sql_metrics(clean_df: pd.DataFrame, quality_report: dict):
    """Build an isolated SQLite warehouse and run all metric SQL queries."""
    cache_dir = OUTPUT_ROOT / "_dashboard"
    cache_dir.mkdir(parents=True, exist_ok=True)
    db_path = cache_dir / "metrics_cache.db"
    build_warehouse(clean_df, db_path, quality_report)
    return run_metrics(db_path)


def init_state() -> None:
    """Load the sample dataset on first render."""
    if "clean_df" not in st.session_state:
        clean_df, quality = load_sample_data()
        st.session_state.clean_df = clean_df
        st.session_state.quality = quality
        st.session_state.source_name = SAMPLE_DATA_PATH.name
        st.session_state.data_version = 0


def set_data(clean_df: pd.DataFrame, quality: dict, source_name: str) -> None:
    """Switch the active dataset and reset filter widgets."""
    st.session_state.clean_df = clean_df
    st.session_state.quality = quality
    st.session_state.source_name = source_name
    st.session_state.data_version = int(st.session_state.get("data_version", 0)) + 1
    st.session_state.pop("report_zip", None)
    st.session_state.pop("report_excel", None)
    st.session_state.pop("report_dir", None)


def render_page_style() -> None:
    """Apply lightweight styling for the dashboard."""
    st.markdown(
        """
        <style>
            .block-container { padding-top: 1.6rem; }
            div[data-testid="stMetricValue"] { font-size: 1.55rem; color: #1a535c; }
            div[data-testid="stMetricLabel"] { color: #475467; }
        </style>
        """,
        unsafe_allow_html=True,
    )


def render_data_source() -> None:
    """Sidebar block for switching between sample data and an uploaded file."""
    st.sidebar.title("DORA 业务分析")
    st.sidebar.caption(f"当前数据：{st.session_state.source_name}")
    with st.sidebar.expander("切换数据源", expanded=False):
        uploaded = st.file_uploader("上传 CSV / Excel / JSON / Parquet", type=["csv", "xlsx", "json", "parquet"])
        if uploaded is not None and st.button("加载并清洗上传文件", use_container_width=True):
            try:
                with st.spinner("正在清洗上传数据..."):
                    clean_df, quality = load_uploaded_data(uploaded.name, uploaded.getvalue())
                set_data(clean_df, quality, uploaded.name)
                st.success(f"已加载 {uploaded.name}：{quality['raw_rows']} → {quality['clean_rows']} 行")
            except (ValueError, KeyError, TypeError, OSError, RuntimeError) as exc:
                st.error(f"加载失败：{exc}")
        if st.session_state.source_name != SAMPLE_DATA_PATH.name and st.button(
            "恢复示例数据", use_container_width=True
        ):
            clean_df, quality = load_sample_data()
            set_data(clean_df, quality, SAMPLE_DATA_PATH.name)


def render_filters(clean_df: pd.DataFrame) -> tuple[pd.DataFrame, str]:
    """Render sidebar filters and return (filtered_df, scope_note)."""
    st.sidebar.divider()
    st.sidebar.subheader("筛选条件")
    version = int(st.session_state.get("data_version", 0))
    sex_labels = {"male": "男", "female": "女"}
    smoker_labels = {"yes": "吸烟", "no": "不吸烟"}

    region_options = sorted(clean_df["region"].unique())
    region_code_by_label = {REGION_NAMES.get(region, region): region for region in region_options}
    region_labels = list(region_code_by_label.keys())
    selected_region_labels = st.sidebar.multiselect(
        "区域",
        options=region_labels,
        default=region_labels,
        key=f"filter_regions_{version}",
    )
    selected_regions = [region_code_by_label[label] for label in selected_region_labels]

    selected_smoker_labels = st.sidebar.multiselect(
        "吸烟情况",
        options=["吸烟", "不吸烟"],
        default=["吸烟", "不吸烟"],
        key=f"filter_smoker_{version}",
    )
    selected_smoker = [code for code, label in smoker_labels.items() if label in selected_smoker_labels]

    selected_sex_labels = st.sidebar.multiselect(
        "性别",
        options=["男", "女"],
        default=["男", "女"],
        key=f"filter_sex_{version}",
    )
    selected_sex = [code for code, label in sex_labels.items() if label in selected_sex_labels]

    min_age, max_age = int(clean_df["age"].min()), int(clean_df["age"].max())
    age_range = st.sidebar.slider(
        "年龄范围",
        min_value=min_age,
        max_value=max_age,
        value=(min_age, max_age),
        key=f"filter_age_{version}",
    )

    mask = (
        clean_df["region"].isin(selected_regions)
        & clean_df["smoker"].isin(selected_smoker)
        & clean_df["sex"].isin(selected_sex)
        & clean_df["age"].between(age_range[0], age_range[1])
    )
    filtered = clean_df[mask].reset_index(drop=True)

    scope_parts: list[str] = []
    if len(selected_region_labels) != len(region_labels):
        scope_parts.append(f"区域={'/'.join(selected_region_labels) or '无'}")
    if len(selected_smoker_labels) != 2:
        scope_parts.append(f"吸烟情况={'/'.join(selected_smoker_labels) or '无'}")
    if len(selected_sex_labels) != 2:
        scope_parts.append(f"性别={'/'.join(selected_sex_labels) or '无'}")
    if age_range != (min_age, max_age):
        scope_parts.append(f"年龄={age_range[0]}-{age_range[1]}岁")

    st.sidebar.caption(f"筛选后 {len(filtered):,} / {len(clean_df):,} 条记录")
    scope_note = "；".join(scope_parts) if scope_parts else "全量数据（未筛选）"
    return filtered, scope_note


def render_overview_tab(filtered: pd.DataFrame, quality: dict, scope_note: str) -> None:
    """Render KPI cards, auto conclusions and charts for the filtered data."""
    overview = summarize_overview(filtered)
    region_df = summarize_region(filtered)
    age_df = summarize_age_group(filtered)
    smoker_df = summarize_smoker(filtered)
    conclusions = build_conclusions(
        overview,
        region_df,
        age_df,
        smoker_df,
        quality if scope_note.startswith("全量") else None,
    )

    st.caption(
        f"筛选范围：{scope_note} ｜ 源数据清洗：{quality['raw_rows']:,} 行 → {quality['clean_rows']:,} 行"
        f"（删除重复 {quality['removed_duplicates']} 行、缺失剔除 {quality.get('removed_missing_rows', 0)} 行）"
    )

    kpi_columns = st.columns(5)
    kpi_columns[0].metric("有效保单数", f"{int(overview['policy_count']):,}")
    kpi_columns[1].metric("总保费", f"{float(overview['total_charges']) / 10000:,.2f} 万元")
    kpi_columns[2].metric("户均保费", f"{float(overview['avg_charges']):,.2f} 元")
    kpi_columns[3].metric("吸烟客户占比", f"{float(overview['smoker_rate_pct']):.2f}%")
    kpi_columns[4].metric(
        "高风险客户占比", f"{float(overview['high_risk_rate_pct']):.2f}%（{int(overview['high_risk_count']):,} 人）"
    )

    st.markdown("#### 自动分析结论")
    with st.container():
        for index, text in enumerate(conclusions, start=1):
            st.markdown(f"{index}. {text}")

    st.markdown("#### 关键图表（随筛选实时重算）")
    figures = create_business_figures(filtered)
    chart_columns = st.columns(2)
    for index, item in enumerate(figures):
        with chart_columns[index % 2]:
            st.pyplot(item["fig"])
            st.caption(item["caption"])
        plt.close(item["fig"])

    st.markdown("#### 分区域指标明细")
    st.dataframe(
        region_df.rename(columns=COLUMN_LABELS),
        use_container_width=True,
        hide_index=True,
    )


def render_sql_tab() -> None:
    """Render SQL metric tables and metric definitions from SQLite."""
    st.caption(
        "以下 SQL 指标基于完整清洗数据（SQLite 数仓），与自动报告、Excel、metrics.json 同源，不受左侧筛选影响。"
    )
    results, definitions = compute_sql_metrics(st.session_state.clean_df, st.session_state.quality)
    for definition in definitions:
        with st.expander(
            f"{definition['label']}（{definition['name']}）",
            expanded=definition["name"] in {"overview_kpi", "region_ranking"},
        ):
            st.caption(f"口径：{definition['formula']}")
            display_df = results[definition["name"]].rename(columns=COLUMN_LABELS)
            st.dataframe(display_df, use_container_width=True, hide_index=True)


def render_quality_tab(quality: dict) -> None:
    """Render data quality summary cards and rule execution log."""
    invalid_total = (
        int(quality.get("invalid_numeric_cells", 0))
        + int(quality.get("invalid_category_cells", 0))
        + int(quality.get("out_of_range_cells", 0))
    )
    outlier_counts = quality.get("outlier_counts", {})
    cards = st.columns(6)
    cards[0].metric("原始行数", f"{int(quality['raw_rows']):,}")
    cards[1].metric("清洗后行数", f"{int(quality['clean_rows']):,}")
    cards[2].metric("删除重复行", f"{int(quality['removed_duplicates']):,}")
    cards[3].metric("缺失 / 非法 / 越界剔除", f"{int(quality.get('removed_missing_rows', 0)):,} 行")
    cards[4].metric("非法或越界单元格", f"{invalid_total:,}")
    cards[5].metric(
        "IQR 异常值（仅标记）", f"BMI {int(outlier_counts.get('bmi', 0))} / 保费 {int(outlier_counts.get('charges', 0))}"
    )
    st.caption("清洗规则按固定顺序执行，每条规则的影响行数都会写入 SQLite 的 data_quality_log 表并可追溯到报告。")
    rules_df = pd.DataFrame(quality["rules"]).rename(columns=COLUMN_LABELS)
    st.dataframe(rules_df, use_container_width=True, hide_index=True)


def render_detail_tab(filtered: pd.DataFrame, scope_note: str) -> None:
    """Render filtered detail rows with CSV export."""
    st.caption(f"当前筛选：{scope_note}，共 {len(filtered):,} 行。")
    st.dataframe(filtered, use_container_width=True, hide_index=True)
    st.download_button(
        "下载当前筛选明细 CSV",
        data=filtered.to_csv(index=False).encode("utf-8-sig"),
        file_name="filtered_policies.csv",
        mime="text/csv",
    )


def render_report_tab(filtered: pd.DataFrame, quality: dict, scope_note: str) -> None:
    """Generate the full report for the current filtered scope on demand."""
    st.info(
        "点击按钮后，将用当前筛选后的清洗数据重建 SQLite 数仓、执行 SQL 指标、生成自动结论与图表，"
        "输出 HTML 报告、多 Sheet Excel、metrics.json 与商业数据库，并打包为 ZIP。"
    )
    if st.button("按当前筛选生成自动报告", type="primary"):
        with st.spinner("正在生成报告（清洗结果 → SQLite → SQL 指标 → HTML/Excel）..."):
            timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            output_dir = OUTPUT_ROOT / "dashboard_reports" / f"report_{timestamp}"
            full_scope = scope_note.startswith("全量")
            title = "保险业务数据分析与自动报告" if full_scope else "保险业务数据分析报告（筛选范围）"
            config = Config(
                input_file=Path(st.session_state.source_name),
                output_dir=output_dir,
                report_title=title,
                scenario="business",
            )
            result = run_business_analysis(
                filtered,
                config,
                clean_df=filtered,
                quality_report=quality,
                scope_note=None if full_scope else scope_note,
                source_name=st.session_state.source_name,
            )
            zip_base = output_dir.parent / f"dora_business_report_{timestamp}"
            zip_path = Path(shutil.make_archive(str(zip_base), "zip", output_dir))
            st.session_state.report_zip = str(zip_path)
            st.session_state.report_excel = str(result["excel_path"])
            st.session_state.report_dir = str(output_dir)
            st.session_state.report_scope = scope_note
            st.success("报告已生成。")

    zip_path = st.session_state.get("report_zip")
    if zip_path and Path(zip_path).exists():
        st.caption(f"生成范围：{st.session_state.get('report_scope', '')} ｜ 输出目录：{st.session_state.get('report_dir', '')}")
        download_columns = st.columns(2)
        download_columns[0].download_button(
            "下载完整报告包 ZIP（HTML + 图表 + Excel + SQLite）",
            data=Path(zip_path).read_bytes(),
            file_name=Path(zip_path).name,
            mime="application/zip",
            use_container_width=True,
        )
        excel_path = st.session_state.get("report_excel")
        if excel_path and Path(excel_path).exists():
            download_columns[1].download_button(
                "下载指标 Excel",
                data=Path(excel_path).read_bytes(),
                file_name=Path(excel_path).name,
                mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                use_container_width=True,
            )
        st.caption("解压 ZIP 后双击 business_report.html 即可查看完整报告（图表使用相对路径）。")


def main() -> None:
    """Run the Streamlit application."""
    st.set_page_config(
        page_title="DORA | 业务数据分析与自动报告",
        page_icon="📊",
        layout="wide",
        initial_sidebar_state="expanded",
    )
    render_page_style()
    init_state()
    render_data_source()
    clean_df = st.session_state.clean_df
    quality = st.session_state.quality
    filtered, scope_note = render_filters(clean_df)

    st.title("DORA · 业务数据分析与自动报告")
    st.caption(
        "开源 EDA 工具二次改造：Pandas 清洗 → SQLite 入库 → SQL 指标（JOIN / 窗口函数）→ HTML + Excel 自动报告 → Streamlit 自助看板"
    )

    if filtered.empty:
        st.warning("当前筛选条件下没有数据，请调整左侧筛选条件（区域 / 吸烟情况 / 性别 / 年龄）。")
        return

    overview_tab, sql_tab, quality_tab, detail_tab, report_tab = st.tabs(
        ["业务概览", "SQL 指标与口径", "数据质量", "明细与导出", "自动报告"]
    )
    with overview_tab:
        render_overview_tab(filtered, quality, scope_note)
    with sql_tab:
        render_sql_tab()
    with quality_tab:
        render_quality_tab(quality)
    with detail_tab:
        render_detail_tab(filtered, scope_note)
    with report_tab:
        render_report_tab(filtered, quality, scope_note)


if __name__ == "__main__":
    main()
