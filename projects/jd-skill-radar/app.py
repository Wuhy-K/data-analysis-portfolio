# -*- coding: utf-8 -*-
"""长沙数据类实习 JD 分析看板（Streamlit + SQLite）。

先运行 python etl.py 生成 data/jd_radar.db，再运行：
    streamlit run app.py
"""

import re
import sqlite3
from pathlib import Path

import pandas as pd
import streamlit as st

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "data" / "jd_radar.db"
METRICS_SQL_PATH = BASE_DIR / "sql" / "metrics.sql"


def load_queries(path):
    """解析 sql/metrics.sql，返回 {name: sql}。"""
    text = Path(path).read_text(encoding="utf-8")
    parts = re.split(r"^--\s*name:\s*(\w+)\s*$", text, flags=re.MULTILINE)
    return {parts[i].strip(): parts[i + 1].strip() for i in range(1, len(parts), 2)}


@st.cache_data
def query_db(sql, params=()):
    if not DB_PATH.exists():
        st.error("未找到数据库：请先在 jd-skill-radar 目录运行 `python etl.py`")
        st.stop()
    with sqlite3.connect(DB_PATH) as conn:
        return pd.read_sql_query(sql, conn, params=params)


def main():
    st.set_page_config(page_title="长沙数据类实习 JD 分析看板", layout="wide")
    st.title("长沙数据类实习 JD 分析看板")
    st.caption("数据源：BOSS 直聘真实采集 JD（清洗后入库 SQLite；MySQL 版 Schema 见 sql/schema_mysql.sql）")

    queries = load_queries(METRICS_SQL_PATH)
    overview = query_db(queries["overview"]).iloc[0]

    c1, c2, c3, c4, c5 = st.columns(5)
    c1.metric("岗位总数", int(overview["total_jobs"]))
    c2.metric("平均匹配分", float(overview["avg_score"] or 0))
    c3.metric("AI 方向岗位", int(overview["ai_jobs"]))
    c4.metric("可投岗位", int(overview["applyable_jobs"]))
    c5.metric("禁投岗位", int(overview["banned_jobs"]))

    tab_skill, tab_direction, tab_jobs = st.tabs(["技能排行", "分方向对比", "岗位明细"])

    with tab_skill:
        top_n = st.slider("显示 Top N 技能", min_value=5, max_value=15, value=10)
        skill_top = query_db(queries["skill_top"]).head(top_n)
        left, right = st.columns([3, 2])
        with left:
            st.subheader(f"技能覆盖率 Top {top_n}")
            chart_df = skill_top.set_index("skill")[["coverage_pct"]]
            st.bar_chart(chart_df, horizontal=True, height=420)
        with right:
            st.subheader("AI 能力词条")
            st.dataframe(query_db(queries["ai_skill_top"]), use_container_width=True, hide_index=True)
            st.subheader("实习时长分布")
            st.dataframe(query_db(queries["duration_distribution"]), use_container_width=True, hide_index=True)
        st.subheader("全量技能排行")
        st.dataframe(skill_top, use_container_width=True, hide_index=True)

    with tab_direction:
        st.subheader("各方向概况")
        direction_summary = query_db(queries["direction_summary"])
        st.dataframe(direction_summary, use_container_width=True, hide_index=True)
        col1, col2 = st.columns(2)
        with col1:
            st.subheader("各方向岗位数")
            st.bar_chart(direction_summary.set_index("direction")[["job_count"]], height=300)
        with col2:
            st.subheader("各方向平均匹配分")
            st.bar_chart(direction_summary.set_index("direction")[["avg_score"]], height=300)
        st.subheader("各方向 Top 5 技能")
        dstats = query_db(queries["direction_skill_top"])
        st.dataframe(dstats, use_container_width=True, hide_index=True)

    with tab_jobs:
        directions = query_db("SELECT DISTINCT direction FROM jobs ORDER BY direction")["direction"].tolist()
        skills = query_db("SELECT DISTINCT skill FROM job_skills ORDER BY skill")["skill"].tolist()
        f1, f2, f3, f4 = st.columns([1.2, 1.6, 1.2, 1.6])
        sel_dir = f1.multiselect("方向", directions)
        sel_skills = f2.multiselect("命中技能（需全部命中）", skills)
        only_apply = f3.checkbox("只看可投（隐藏禁投）", value=True)
        keyword = f4.text_input("关键词（岗位名/职责/要求）")

        sql = """
        SELECT j.id, j.title AS 岗位, j.direction AS 方向, j.score AS 匹配分,
               j.salary AS 薪资, j.attendance AS 出勤, j.months AS 月数,
               j.is_banned AS 禁投, j.risk AS 风险提示,
               (SELECT COUNT(*) FROM job_skills s WHERE s.job_id = j.id) AS 命中技能数
        FROM jobs j
        WHERE 1=1
        """
        params = []
        if sel_dir:
            sql += " AND j.direction IN (%s)" % ",".join("?" * len(sel_dir))
            params += sel_dir
        if only_apply:
            sql += " AND j.is_banned = 0"
        if keyword:
            sql += " AND (j.title LIKE ? OR j.duty LIKE ? OR j.requirement LIKE ?)"
            like = f"%{keyword}%"
            params += [like, like, like]
        for skill in sel_skills:
            sql += " AND EXISTS (SELECT 1 FROM job_skills s WHERE s.job_id = j.id AND s.skill = ?)"
            params.append(skill)
        sql += " ORDER BY j.score DESC, j.id"
        jobs_df = query_db(sql, tuple(params))
        st.caption(f"共 {len(jobs_df)} 条岗位")
        st.dataframe(jobs_df, use_container_width=True, hide_index=True)

        if not jobs_df.empty:
            st.subheader("岗位详情")
            for _, row in jobs_df.iterrows():
                with st.expander(f"{row['id']} · {row['岗位']}（{row['方向']} · {row['匹配分']} 分）"):
                    detail = query_db(
                        """SELECT j.title, j.direction, j.score, j.salary, j.attendance, j.education,
                                  j.duty, j.requirement, j.risk
                           FROM jobs j WHERE j.id = ?""",
                        (row["id"],),
                    ).to_dict(orient="records")
                    if detail:
                        info = detail[0]
                        skill_df = query_db(
                            "SELECT skill, domain FROM job_skills WHERE job_id = ? ORDER BY skill", (row["id"],)
                        )
                        st.write("**命中技能：** " + ("、".join(skill_df["skill"].tolist()) or "无"))
                        if info.get("risk"):
                            st.warning(info["risk"])
                        st.markdown("**岗位职责**\n\n" + (info.get("duty") or "（无）"))
                        st.markdown("**任职要求**\n\n" + (info.get("requirement") or "（无）"))


if __name__ == "__main__":
    main()
