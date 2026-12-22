# -*- coding: utf-8 -*-
"""把 JD CSV 清洗后写入 SQLite 数据库（表结构兼容 MySQL 版本见 sql/schema_mysql.sql）。

用法：
    python etl.py
    python etl.py --input data/jd_real_curated.csv --db data/jd_radar.db
"""

import argparse
import csv
import re
import sqlite3
from pathlib import Path

from analyze_jd import SKILL_RULES, TEXT_FIELDS

BASE_DIR = Path(__file__).resolve().parent

FOOTER_RE = re.compile(r"(工作地址|热门职位|热门城市|热门企业|附近城市|求职工具|去App|前往App|查看更多信息|竞争力分析)")


def clean_text(value):
    """去掉招聘平台私有字符、页头页尾噪声，保留 JD 正文。"""
    text = str(value or "").replace("\u00a0", " ")
    text = re.sub(r"[\ue000-\uf8ff]", "", text)
    text = text.replace("\r", "")
    if not text:
        return ""
    # 正文从“职位描述”开始
    idx = text.find("职位描述")
    if idx >= 0:
        text = text[idx + len("职位描述"):]
    # 截掉平台推荐位/工作地址/底部工具区
    cut = FOOTER_RE.search(text)
    if cut and cut.start() > 40:
        text = text[:cut.start()]
    # 去掉平台按钮文字
    for junk in ("取消收藏", "立即沟通", "举报", "微信扫码分享", "前往App 与BOSS随时沟通", "去App 与BOSS随时沟通"):
        text = text.replace(junk, "")
    lines = [ln.strip() for ln in text.split("\n")]
    lines = [ln for ln in lines if ln and ln not in ("职位描述", "任职要求", "岗位职责")]
    return "\n".join(lines).strip()


def parse_attendance(attendance):
    text = str(attendance or "")
    days_match = re.search(r"(\d)\s*天\s*/\s*周", text)
    months_match = re.search(r"(\d+)\s*个月", text)
    return (int(days_match.group(1)) if days_match else None, int(months_match.group(1)) if months_match else None)


def parse_salary(salary):
    text = re.sub(r"[\ue000-\uf8ff]", "", str(salary or ""))
    text = re.sub(r"\s+", "", text)
    return text.strip("-") or "面议"


def parse_score(value):
    try:
        return int(float(str(value).strip()))
    except (TypeError, ValueError):
        return 0


def load_rows(csv_path):
    with Path(csv_path).open("r", encoding="utf-8-sig", newline="") as f:
        return [row for row in csv.DictReader(f) if (row.get("id") or "").strip()]


def create_schema(conn):
    conn.executescript(
        """
        DROP VIEW IF EXISTS v_skill_rank;
        DROP TABLE IF EXISTS job_skills;
        DROP TABLE IF EXISTS jobs;

        CREATE TABLE jobs (
            id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            direction TEXT,
            company TEXT,
            salary TEXT,
            attendance TEXT,
            days_per_week INTEGER,
            months INTEGER,
            education TEXT,
            duty TEXT,
            requirement TEXT,
            source TEXT,
            data_status TEXT,
            score INTEGER DEFAULT 0,
            risk TEXT,
            is_banned INTEGER DEFAULT 0
        );

        CREATE TABLE job_skills (
            job_id TEXT NOT NULL,
            skill TEXT NOT NULL,
            domain TEXT NOT NULL,
            PRIMARY KEY (job_id, skill),
            FOREIGN KEY (job_id) REFERENCES jobs(id)
        );

        CREATE VIEW v_skill_rank AS
        SELECT s.skill, s.domain, COUNT(*) AS job_count,
               ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM jobs), 1) AS coverage_pct
        FROM job_skills s
        GROUP BY s.skill, s.domain;
        """
    )


def run(input_path, db_path):
    rows = load_rows(input_path)
    if not rows:
        raise SystemExit("输入 CSV 为空：" + str(input_path))

    db_path = Path(db_path)
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    create_schema(conn)

    compiled = [(skill, domain, re.compile(pattern, re.IGNORECASE)) for skill, domain, pattern in SKILL_RULES]
    for row in rows:
        duty = clean_text(row.get("岗位职责"))
        requirement = clean_text(row.get("任职要求"))
        days, months = parse_attendance(row.get("出勤要求"))
        risk = clean_text(row.get("风险提示"))
        is_banned = 1 if ("禁投" in str(row.get("风险提示") or "") or "禁投" in risk) else 0
        conn.execute(
            """INSERT INTO jobs
            (id, title, direction, company, salary, attendance, days_per_week, months, education,
             duty, requirement, source, data_status, score, risk, is_banned)
            VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
            (
                row["id"], clean_text(row.get("岗位名称")) or row["id"], clean_text(row.get("方向")) or "其他",
                clean_text(row.get("公司类型")), parse_salary(row.get("薪资")), clean_text(row.get("出勤要求")),
                days, months, clean_text(row.get("学历要求")), duty, requirement, clean_text(row.get("来源")),
                clean_text(row.get("数据状态")), parse_score(row.get("匹配分")), risk, is_banned,
            ),
        )
        body = " ".join((duty, requirement))
        for skill, domain, regex in compiled:
            if regex.search(body):
                conn.execute("INSERT OR IGNORE INTO job_skills (job_id, skill, domain) VALUES (?,?,?)", (row["id"], skill, domain))

    conn.commit()
    job_count = conn.execute("SELECT COUNT(*) FROM jobs").fetchone()[0]
    skill_rows = conn.execute("SELECT COUNT(*) FROM job_skills").fetchone()[0]
    conn.close()
    print(f"已写入 {db_path}")
    print(f"岗位 {job_count} 条，技能命中记录 {skill_rows} 条")


def main():
    parser = argparse.ArgumentParser(description="清洗 JD 数据并写入数据库")
    parser.add_argument("--input", default=str(BASE_DIR / "data" / "jd_real_curated.csv"))
    parser.add_argument("--db", default=str(BASE_DIR / "data" / "jd_radar.db"))
    args = parser.parse_args()
    run(args.input, args.db)


if __name__ == "__main__":
    main()
