# 求职 RAG + 轻量 Agent 助手

基于个人求职知识库与真实长沙 JD 的问答/分析工具：**离线可跑**（TF-IDF 检索 + 规则回答），配置大模型 API 后自动切换为大模型生成。

## 功能

- **RAG 知识库问答**：文档切片 → 字符 n-gram TF-IDF 检索 → Top-K 片段 + 引用来源；可选 DeepSeek / OpenAI 兼容接口生成带来源的回答。
- **轻量 Agent 意图路由**：按问题自动识别意图并调用工具：
  - `gap`：JD 技能 vs 个人技能差距分析（匹配度、已具备、待补齐）；
  - `compare`：两个岗位的技能要求对比（如“对比 R23 和 R18”）；
  - `greeting`：针对指定岗位生成打招呼话术；
  - `rag`：默认走知识库检索问答。
- **Streamlit 界面**：问题输入、可选 JD 正文粘贴、个人技能画像多选、引用来源展示与真实岗位速览。
- **复用规则**：直接复用 `../jd-skill-radar/analyze_jd.py` 的 `SKILL_RULES`（28 项技能），两处不重复维护。

## 目录结构

```text
ai-job-assistant/
├── core.py                 # 清洗、切片、TF-IDF 检索、工具函数、Agent 路由、可选 LLM 调用
├── app.py                  # Streamlit 界面
├── eval_retrieval.py       # 检索评测脚本（Hit@3 / MRR）
├── eval/eval_set.json      # 8 条评测问题与期望来源关键词
├── docs/                   # 知识库：项目规划、油猴脚本说明、真实 JD 词频报告
├── data/jobs.csv           # 13 条真实 JD（来自 jd-skill-radar）
└── README.md
```

## 快速开始

```bash
python -m streamlit run app.py
# 命令行冒烟测试
python -c "from core import Agent; a=Agent(); print(a.run('R23 我还差什么？')['answer'])"
# 检索评测
python eval_retrieval.py
```

依赖：Python 3.10+、scikit-learn、numpy、streamlit、openai（仅在线大模型模式需要）。

## 评测结果（离线模式）

- 知识库：3 份文档 + 13 条 JD，共 71 个片段（每片 280 字、重叠 40 字）
- 检索配置：`TfidfVectorizer(analyzer="char_wb", ngram_range=(2,3), sublinear_tf=True)`
- 8 条评测问题：**Top-3 召回命中率 8/8（100%），MRR 0.917**
- 说明：评测集为 8 条人工构造问题，规模较小，仅用于验证检索可用性，不代表真实线上效果。

## 可选：启用大模型

```bash
set DEEPSEEK_API_KEY=你的key          # 或 OPENAI_API_KEY
set LLM_MODEL=deepseek-chat           # 可选
set LLM_BASE_URL=https://api.deepseek.com  # 可选
```

未配置 key 或调用失败时自动回退离线模式，不会报错退出。

## 已知限制

- 离线回答是检索片段拼接，不是自然语言总结；配置大模型后才会生成完整回答。
- `gap` 分析依据技能关键词规则，同义表述识别有限（规则可扩展）。
- 打招呼话术离线为模板生成，接入大模型后可按个人经历改写；投递前请人工确认是否接受 2028 届、实习时长要求等。
- 知识库中的岗位为 2026-12-20 采集快照，可能存在过期。

## 简历可写要点

- 使用 Python + scikit-learn 实现中文文档切片与 TF-IDF 字符 n-gram 检索，构建个人求职知识库（71 个片段），Top-3 召回命中率 8/8、MRR 0.917；
- 设计轻量 Agent 意图路由（差距分析/岗位对比/话术生成/知识问答），复用 28 项技能规则完成 JD 与个人技能匹配度计算；
- 支持 DeepSeek/OpenAI 兼容大模型生成与引用溯源，未配置 API 时自动回退离线抽取式回答；Streamlit 实现交互界面。
