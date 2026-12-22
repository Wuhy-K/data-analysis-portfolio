"""
This module would be responsible to put together a HTML report
"""

import datetime
import logging

logger = logging.getLogger(__name__)

import os
from pathlib import Path

import pandas as pd
from jinja2 import Environment, FileSystemLoader


def create_report(report_data: dict, output_dir: str) -> None:
    """
    Generates an HTML report from the analysis using the Jinja2 templates

    :param report_data: The report data that needs to be added to the report
    :param output_dir: Path to the location we want to save the report to
    """
    # pointing to the directory containing the html template
    # NOTE: Changing the template would mean verifying if the class names are the same.
    template_dir = os.path.join(os.path.dirname(__file__), "templates")

    # Creating a Jinja object here to hold all the configurations and process the template file
    # essentially a template manager and the loader param helps the manager look at the template it needs to manage
    # While the current data flow appears to use only internally generated content, setting autoescape=True
    # provides defense-in-depth protection against potential future changes that might introduce untrusted data.
    env = Environment(loader=FileSystemLoader(template_dir), autoescape=True)
    template = env.get_template("report_template.html")

    # FIXME: This logic could be faulty, verify when report is generated
    if "profile" in report_data and report_data.get("profile"):
        # Check for and process missing values data
        if "missing_values" in report_data["profile"]:
            missing_df = pd.DataFrame.from_dict(
                report_data["profile"]["missing_values"],
                orient="index",
                columns=["missing_count"],
            )
            missing_df = missing_df[missing_df["missing_count"] > 0]
            report_data["profile"]["missing_values_html"] = missing_df.to_html(classes="table table-striped")

        if "descriptive_statistics" in report_data["profile"]:
            desc_stats_df = pd.DataFrame(report_data["profile"]["descriptive_statistics"])
            report_data["profile"]["descriptive_statistics_html"] = desc_stats_df.to_html(
                classes="table table-striped", float_format="%.2f"
            )

    # Generates timestamp for the time of report generation
    report_data["generation_time"] = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M:%S")

    html_content = template.render(report_data)

    report_path = os.path.join(output_dir, "eda_report.html")

    try:
        with open(report_path, "w", encoding="utf-8") as f:
            f.write(html_content)
    # Handling potential IOErrors (permission, disk full etc.) to provide the user with more specific errors
    except OSError as e:
        logger.error("Failed to write report to %s: %s", report_path, e)
        raise


def create_business_report(report_data: dict, output_dir: str | Path) -> Path:
    """
    Generate the Chinese business analytics HTML report.

    :param report_data: KPI cards, quality tables, metric tables, conclusions and charts.
    :param output_dir: Directory where business_report.html will be written.
    :returns: Path to the generated report.
    """
    template_dir = os.path.join(os.path.dirname(__file__), "templates")
    env = Environment(loader=FileSystemLoader(template_dir), autoescape=True)
    template = env.get_template("business_report_template.html")

    report_data = dict(report_data)
    report_data["generation_time"] = datetime.datetime.now(datetime.UTC).strftime("%Y-%m-%d %H:%M:%S UTC")

    html_content = template.render(report_data)
    output_path = Path(output_dir)
    output_path.mkdir(parents=True, exist_ok=True)
    report_path = output_path / "business_report.html"
    try:
        report_path.write_text(html_content, encoding="utf-8")
    except OSError as e:
        logger.error("Failed to write business report to %s: %s", report_path, e)
        raise
    return report_path
