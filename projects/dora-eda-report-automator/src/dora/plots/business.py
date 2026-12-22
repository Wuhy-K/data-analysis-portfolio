"""
Business charts shared by the HTML report and the Streamlit dashboard.
"""

from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")

import matplotlib.pyplot as plt
import pandas as pd
import seaborn as sns
from matplotlib import font_manager
from matplotlib.figure import Figure

from ..warehouse import REGION_NAMES
from .styling import ACCENT_AQUA, PRIMARY_BLUE, apply_custom_styling


def _configure_chinese_font() -> None:
    """Pick an installed CJK font so Chinese titles render without missing glyphs."""
    available = {font.name for font in font_manager.fontManager.ttflist}
    for candidate in [
        "Microsoft YaHei",
        "SimHei",
        "Noto Sans CJK SC",
        "WenQuanYi Micro Hei",
        "PingFang SC",
        "Arial Unicode MS",
    ]:
        if candidate in available:
            plt.rcParams["font.sans-serif"] = [candidate, "DejaVu Sans"]
            break
    plt.rcParams["axes.unicode_minus"] = False


def _annotate_bars(ax, values) -> None:
    """Write value labels on top of vertical bars."""
    for patch, value in zip(ax.patches, values):
        ax.annotate(
            f"{value:,.0f}",
            (patch.get_x() + patch.get_width() / 2, patch.get_height()),
            ha="center",
            va="bottom",
            xytext=(0, 4),
            textcoords="offset points",
            fontsize=9,
        )


def create_business_figures(df: pd.DataFrame) -> list[dict]:
    """Build the four core business figures from a cleaned dataframe."""
    apply_custom_styling()
    _configure_chinese_font()
    figures: list[dict] = []

    region_avg = df.groupby("region")["charges"].mean().sort_values(ascending=False)
    fig, ax = plt.subplots(figsize=(8, 4.6))
    ax.bar([REGION_NAMES.get(region, region) for region in region_avg.index], region_avg.values, color=PRIMARY_BLUE, width=0.58)
    ax.set_title("各区域户均保费对比", loc="left", fontsize=15, fontweight="bold")
    ax.set_xlabel("区域")
    ax.set_ylabel("户均保费（元）")
    ax.margins(y=0.15)
    _annotate_bars(ax, region_avg.values)
    fig.tight_layout()
    figures.append(
        {
            "fig": fig,
            "filename": "business_charge_by_region.png",
            "caption": "各区域户均保费对比",
        }
    )

    age_avg = (
        df.groupby(["age_group", "age_group_order"])["charges"].mean().reset_index().sort_values("age_group_order")
    )
    fig, ax = plt.subplots(figsize=(8, 4.6))
    ax.bar(age_avg["age_group"], age_avg["charges"], color=ACCENT_AQUA, width=0.58)
    ax.set_title("各年龄段户均保费对比", loc="left", fontsize=15, fontweight="bold")
    ax.set_xlabel("年龄段")
    ax.set_ylabel("户均保费（元）")
    ax.margins(y=0.15)
    _annotate_bars(ax, age_avg["charges"].values)
    fig.tight_layout()
    figures.append(
        {
            "fig": fig,
            "filename": "business_charge_by_age_group.png",
            "caption": "各年龄段户均保费对比",
        }
    )

    smoker_labels = {0: "不吸烟", 1: "吸烟"}
    smoker_avg = df.groupby("is_smoker")["charges"].mean()
    ordered_keys = [key for key in [0, 1] if key in smoker_avg.index]
    labels = [smoker_labels[key] for key in ordered_keys]
    values = [float(smoker_avg[key]) for key in ordered_keys]
    title = "吸烟与不吸烟客户户均保费对比"
    if len(ordered_keys) == 2:
        title += f"（吸烟为不吸烟的 {values[1] / values[0]:.2f} 倍）"
    fig, ax = plt.subplots(figsize=(8, 4.6))
    colors = [PRIMARY_BLUE if key == 0 else "#e76f51" for key in ordered_keys]
    ax.bar(labels, values, color=colors, width=0.46)
    ax.set_title(title, loc="left", fontsize=14, fontweight="bold")
    ax.set_xlabel("吸烟情况")
    ax.set_ylabel("户均保费（元）")
    ax.margins(y=0.15)
    _annotate_bars(ax, values)
    fig.tight_layout()
    figures.append(
        {
            "fig": fig,
            "filename": "business_charge_by_smoker.png",
            "caption": "吸烟与不吸烟客户户均保费对比",
        }
    )

    fig, ax = plt.subplots(figsize=(8, 4.6))
    scatter_frame = df.assign(smoker_label=df["is_smoker"].map(smoker_labels))
    sns.scatterplot(
        data=scatter_frame,
        x="bmi",
        y="charges",
        hue="smoker_label",
        hue_order=[label for label in ["不吸烟", "吸烟"] if label in set(scatter_frame["smoker_label"])],
        palette={"不吸烟": PRIMARY_BLUE, "吸烟": "#e76f51"},
        alpha=0.65,
        s=28,
        ax=ax,
    )
    ax.set_title("BMI 与保费关系（按是否吸烟着色）", loc="left", fontsize=15, fontweight="bold")
    ax.set_xlabel("BMI")
    ax.set_ylabel("保费（元）")
    ax.legend(title="吸烟情况", frameon=False)
    fig.tight_layout()
    figures.append(
        {
            "fig": fig,
            "filename": "business_bmi_vs_charges.png",
            "caption": "BMI 与保费关系（按是否吸烟着色）",
        }
    )

    return figures


def save_business_plots(df: pd.DataFrame, charts_dir: str | Path) -> list[dict]:
    """Render business figures to PNG files and return relative paths with captions."""
    charts_path = Path(charts_dir)
    charts_path.mkdir(parents=True, exist_ok=True)

    saved: list[dict] = []
    for item in create_business_figures(df):
        figure: Figure = item["fig"]
        target = charts_path / item["filename"]
        figure.savefig(target, dpi=110, bbox_inches="tight")
        plt.close(figure)
        saved.append(
            {
                "path": f"charts/{item['filename']}",
                "caption": item["caption"],
            }
        )
    return saved
