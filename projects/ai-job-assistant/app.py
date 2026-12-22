# -*- coding: utf-8 -*-
"""RAG + 轻量 Agent 求职助手（Streamlit UI）。

运行：
    streamlit run app.py
离线即可使用（TF-IDF 检索 + 规则回答）；设置 DEEPSEEK_API_KEY 或 OPENAI_API_KEY 后自动切换为大模型生成。
"""

import streamlit as st

from core import Agent, DEFAULT_PROFILE, SKILL_RULES, load_jobs

ALL_SKILLS = [name for name, _, _ in SKILL_RULES]


@st.cache_resource
def get_agent():
    return Agent()


def main():
    st.set_page_config(page_title="求职 RAG + Agent 助手", layout="wide")
    st.title("求职 RAG + 轻量 Agent 助手")
    st.caption("可问：长沙数据实习要什么技能 / R23 我还差什么 / 对比 R23 和 R18 / 给 R03 写打招呼话术")

    agent = get_agent()
    with st.sidebar:
        st.subheader("我的技能画像")
        profile = st.multiselect("勾选你已掌握的技能（用于差距分析）", ALL_SKILLS, default=[s for s in DEFAULT_PROFILE if s in ALL_SKILLS])
        jobs = load_jobs()
        st.caption(f"知识库：docs 文档 + {len(jobs)} 条真实 JD；技能规则 {len(ALL_SKILLS)} 项")

    question = st.text_input("你的问题", value="长沙数据类实习最看重哪些技能？")
    jd_text = st.text_area("可选：粘贴目标 JD 正文（用于差距分析）", height=140, placeholder="把岗位职责/任职要求贴在这里，不贴则从知识库匹配岗位")
    if st.button("提问", type="primary"):
        result = agent.run(question, context_text=jd_text, profile=profile)
        st.markdown(f"**识别意图：** `{result['intent']}`")
        st.markdown(result["answer"])
        if result["sources"]:
            with st.expander("引用来源"):
                for src in result["sources"]:
                    st.write("- " + src)

    st.divider()
    st.subheader("岗位速览（真实采集）")
    if jobs:
        rows = [
            {
                "编号": j.get("id"), "岗位": j.get("岗位名称"), "方向": j.get("方向"),
                "匹配分": j.get("匹配分"), "出勤": j.get("出勤要求"), "风险": j.get("风险提示"),
            }
            for j in jobs
        ]
        st.dataframe(rows, use_container_width=True, hide_index=True)


if __name__ == "__main__":
    main()
