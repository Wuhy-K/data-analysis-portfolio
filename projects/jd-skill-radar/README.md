# 长沙数据类实习 JD 分析与可视化平台

把「长沙数据类实习要什么」做成一条可复现的数据链路：采集 JD → Python 清洗 → 入库 → SQL 指标 → Streamlit 看板 → 分析报告 → 倒推项目与简历关键词。

## 目录结构

```text
jd-skill-radar/
├── etl.py                    # 清洗真实 JD CSV 并写入 SQLite（jobs / job_skills）
├── app.py                    # Streamlit 三页看板：技能排行 / 分方向对比 / 岗位明细
├── analyze_jd.py             # 零依赖词频分析：输出 skill_rank.csv 与 report.md
├── sql/
│   ├── metrics.sql           # 8 个核心指标 SQL（SQLite / MySQL 8 通用）
│   └── schema_mysql.sql      # MySQL 8 建表脚本（与 SQLite 表结构一致）
├── data/
│   ├── jd_real_2026-12-20.csv    # 原始采集 23 条
│   ├── jd_real_curated.csv       # 筛出的 13 条目标岗位（已按 v1.1.5 规则重算）
│   ├── jd_raw.csv                # 30 条样本 JD（仅用于跑通方法）
│   └── jd_radar.db               # etl.py 生成的 SQLite 数据库
├── output/                   # 样本数据词频报告
├── output_real/              # 真实数据词频报告（13 条目标岗位）
├── userscript/boss-jd-radar.user.js  # BOSS 直聘油猴脚本：评分/禁投/采集/导出（v1.1.5）
├── docs/                     # 油猴脚本说明、项目映射与简历写法
└── README.md
```

## 快速开始

```bash
# 1. 清洗 CSV 并入库
python etl.py

# 2. 启动看板（浏览器打开 http://localhost:8501）
python -m streamlit run app.py

# 3. 生成真实数据词频报告
python analyze_jd.py --input data/jd_real_curated.csv --outdir output_real

# 4. 跑通样本方法（可选）
python analyze_jd.py --input data/jd_raw.csv --outdir output
```

依赖：Python 3.10+、pandas、streamlit（本机已安装）。`analyze_jd.py` 与 `etl.py` 不依赖 pandas。

## 8 个核心指标（sql/metrics.sql）

1. `overview`：岗位总数、平均匹配分、AI 方向岗位数、可投/禁投岗位数
2. `skill_top`：技能覆盖率排行（按命中岗位数降序）
3. `direction_summary`：各方向岗位数、平均分、可投数、含 AI 能力要求的岗位数
4. `direction_skill_top`：各方向 Top 5 技能（窗口函数 ROW_NUMBER 实现）
5. `duration_distribution`：实习时长分桶与平均每周天数
6. `ai_skill_top`：AI 能力词条覆盖率
7. `applyable_job_list`：可投岗位清单（按匹配分排序）
8. `skill_matrix`：方向 × 技能明细矩阵

口径：匹配范围是清洗后的 `岗位职责 + 任职要求`；同一条 JD 同一技能只计 1 次。

## 数据说明

- 原始采集 23 条，剔除其他方向/重复/旧版误判后保留 13 条目标岗位：数据分析 5、AI 5、数据开发 2、BI 1。
- 真实数据 Top 10：Python 77%、Agent / Vibe Coding 46%、SQL 46%、AI 工具使用 38%、AI 项目经验 38%、Excel 38%、MySQL 38%、分析报告 38%、数据清洗 38%、Java / Scala 31%。
- `jd_real_curated.csv` 已按油猴脚本 v1.1.5 规则重算方向、匹配分、风险提示；R20、R04、R08 仍为禁投（届别/驾照要求），可人工与 HR 沟通。
- `jd_raw.csv` 的 30 条是样本，仅用于验证流程，统计结论以 `output_real/report.md` 为准。

## 简历可写要点

- 使用 Python 清洗 N 条真实招聘 JD（噪声剔除、去重、职责/要求切分、方向识别）并入库 SQLite/MySQL，设计 jobs、job_skills 两张表；
- 基于 SQL 实现 8 个指标（含窗口函数求分方向 Top 技能），统计出 Python 覆盖率 77%、Agent / Vibe Coding 46% 等结论；
- 基于 Streamlit 搭建三页看板，支持方向、技能、关键词筛选与岗位详情；配套 Tampermonkey 脚本实现技能评分与禁投规则，本地存储并导出 CSV。
