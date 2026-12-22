"""
Excel exporter for the business analytics pipeline.
"""

from __future__ import annotations

from pathlib import Path

import pandas as pd

from .metrics import COLUMN_LABELS

SHEET_NAMES: dict[str, str] = {
    "overview_kpi": "KPI总览",
    "region_ranking": "区域排名",
    "age_group_profile": "年龄段画像",
    "smoker_comparison": "吸烟对比",
    "region_smoker_matrix": "区域吸烟矩阵",
    "age_group_top_region": "各年龄段Top区域",
    "bmi_level_profile": "BMI分层",
    "quality_summary": "数据质量日志",
}


def export_metrics_excel(
    metric_results: dict[str, pd.DataFrame],
    definitions: list[dict],
    output_path: str | Path,
) -> Path:
    """Write every metric result and the metric dictionary into one Excel workbook."""
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with pd.ExcelWriter(output_path, engine="openpyxl") as writer:
        for name, frame in metric_results.items():
            sheet_name = SHEET_NAMES.get(name, name[:31])
            display = frame.rename(columns={col: COLUMN_LABELS.get(col, col) for col in frame.columns})
            display.to_excel(writer, sheet_name=sheet_name, index=False)

        dictionary = pd.DataFrame(
            [
                {
                    "指标标识": item["name"],
                    "指标名称": item["label"],
                    "口径公式": item["formula"],
                    "SQL": item["sql"],
                }
                for item in definitions
            ]
        )
        dictionary.to_excel(writer, sheet_name="指标口径", index=False)

        for sheet in writer.sheets.values():
            for column_cells in sheet.columns:
                longest = max((len(str(cell.value)) for cell in column_cells if cell.value is not None), default=0)
                letter = column_cells[0].column_letter
                sheet.column_dimensions[letter].width = min(max(longest * 1.4 + 2, 12), 80)

    return output_path
