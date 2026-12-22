# 吴涵彧 · 数据分析 / 数据运营作品集

> 长沙 · 数据分析 / 数据运营 / BI 实习生（2028 届）  
> 西南林业大学 · 大数据专业（本科）· 2024.09 – 2028.06  
> 邮箱：3880819982@qq.com ｜ GitHub：[Wuhy-K](https://github.com/Wuhy-K)

三个可本地复现的项目，覆盖 **数据清洗 → SQL 指标与数仓 → 自动化报告与看板 → AI 应用** 的完整链路。  
所有数字均为代码在真实数据上的运行结果，不含杜撰指标。

---

## 能力速览

| 能力 | 可验证的证明 |
| --- | --- |
| 数据清洗与质量治理 | 9 类清洗规则 + 规则日志入库；1,338 行原始保单清洗为 1,337 行有效记录；IQR 异常值仅标记不删除 |
| SQL 与数仓建模 | SQLite 三表（事实 / 维表 / 质量日志）+ 索引；8 个指标 SQL，覆盖 JOIN、RANK、ROW_NUMBER、PARTITION BY、跨行窗口汇总 |
| 自动化报告与 BI | Jinja2 自动生成中文 HTML 报告；导出 9 Sheet Excel 与指标 JSON；Streamlit 5 Tab 自助看板，筛选后实时重算并一键生成同范围报告 |
| 业务分析与结论 | 吸烟客户户均保费为不吸烟的 3.80 倍；高风险客户（吸烟且 BMI≥30）145 人占 10.85%，户均保费为其他客户 4.22 倍；区域户均保费最大差 19.34% |
| 招聘数据分析 | 清洗 23 条真实 JD 得到 13 条目标岗位；Python 覆盖率 77%、Agent / Vibe Coding 46%、SQL 46%；Tampermonkey 脚本实现评分、禁投提醒与 CSV 导出 |
| AI 应用开发 | 字符 n-gram TF-IDF 检索（71 个片段），8 条人工评测 Top-3 召回 8/8、MRR 0.917；4 类轻量 Agent 意图路由；可选 DeepSeek / OpenAI 兼容生成，未配置 Key 自动回退离线模式 |
| 工程与工具 | Python / Pandas / NumPy、SQL、SQLite、MySQL、Streamlit、Excel、Git；pytest 21 项通过（DORA） |

---

## 项目一：业务数据分析与自动报告平台（DORA 二次开发）

**定位**：面向数据分析 / 数据运营岗位，把开源 EDA 工具 DORA（MIT，Asif Sayyed）改造成“清洗 → 数仓 → 指标 → 自动报告 → 自助看板”的业务分析平台。  
**仓库**：[projects/dora-eda-report-automator](https://github.com/Wuhy-K/data-analysis-portfolio/tree/main/projects/dora-eda-report-automator)  
**技术栈**：Python、Pandas、SQL、SQLite、Jinja2、openpyxl、matplotlib / seaborn、Streamlit、pytest

### 业务问题与数据

原始 EDA 工具只有描述统计和相关性图，缺少业务清洗、指标口径、数据落地与自助筛选能力。示例数据为公开保险业务数据 `data/raw/insurance.csv`（1,338 行 × 7 列：age / sex / bmi / children / smoker / region / charges）。

### 解决方案

1. **清洗与质量日志**（`src/dora/cleaning.py`）：列名规范化、文本清洗、去重、数值转换、枚举校验、业务区间校验、缺失剔除、IQR 异常值标记、派生维度；每条规则的影响行数写入质量报告与数据库。
2. **SQLite 数仓**（`sql/schema.sql`、`src/dora/warehouse.py`）：`policies` 事实表、`dim_region` 区域维表、`data_quality_log` 质量日志表，4 个索引。
3. **SQL 指标层**（`sql/metrics.sql`、`src/dora/metrics.py`）：8 个指标，口径以 `@metric / @label / @formula` 元数据自动沉淀为指标字典。
4. **自动结论与报告**：规则模板只拼接指标结果生成 6 条中文结论；Jinja2 渲染 HTML 报告，导出 9 Sheet Excel、metrics.json、SQLite 与 4 张图表。
5. **Streamlit 看板**（`app.py`）：5 个 Tab（业务概览 / SQL 指标与口径 / 数据质量 / 明细与导出 / 自动报告）；支持区域、吸烟情况、性别、年龄筛选，筛选后 KPI / 图表 / 结论实时重算，并可一键重建同范围全套报告并打包 ZIP。

### 真实结果

数据质量：`1,338 → 1,337` 行（删除重复 1 行，缺失剔除 0 行）；IQR 异常值 BMI 9 条、保费 139 条（仅标记不删除）。

| 指标 | 真实值 | 口径 |
| --- | --- | --- |
| 有效保单数 | 1,337 | `COUNT(*)` |
| 总保费 | 17,754,185.43 元 | `SUM(charges)` |
| 户均保费 | 13,279.12 元 | `AVG(charges)` |
| 吸烟客户占比 | 20.49% | `AVG(is_smoker) * 100` |
| 吸烟 / 不吸烟户均保费 | 32,050.23 / 8,440.66 元，3.80 倍 | 窗口函数取非吸烟组均值作分母 |
| 吸烟客户总保费贡献 | 49.46% | 吸烟组 `SUM(charges)` / 总保费 |
| 区域户均保费 | 东南最高 14,735.41 元（总保费占比 30.21%），西南最低 12,346.94 元 | `RANK() OVER` + `SUM(SUM()) OVER()` |
| 区域最大差距 | 19.34% | （最高 − 最低）/ 最低 |
| 年龄结构 | 50岁及以上户均最高 17,902.55 元；30-39岁吸烟率最高 22.57% | 分组聚合 + `RANK() OVER` |
| 高风险客户 | 145 人，占 10.85%，户均 41,557.99 元（其他客户 9,839.16 元的 4.22 倍） | 口径：吸烟且 BMI≥30 |

### 工程亮点

- **口径同源**：报告 / Excel / metrics.json 走 SQL；看板筛选走 Pandas 同口径聚合；测试逐字段校验两边一致。
- **可追溯**：每个指标表上方展示口径公式；`metrics.json` 保存原始结果、结论与质量报告。
- **测试**：21 项 pytest 全部通过，覆盖清洗规则、三表入库、8 个指标、Pandas/SQL 一致性、结论数字、端到端产物、筛选范围报告与旧 EDA 回归；另用 Streamlit AppTest 验证看板与一键报告。
- **保留原能力**：`scenario: eda` 的旧 EDA 流水线保留，未被破坏。

### 本地复现

```powershell
cd projects/dora-eda-report-automator
python -m pytest tests -q          # 21 passed
$env:PYTHONPATH = "src"
python -m dora --config config.yaml
python -m streamlit run app.py     # 若 8501 被占用：加 --server.port 8502
```

演示产物：[output/business_report/business_report.html](https://github.com/Wuhy-K/data-analysis-portfolio/blob/main/projects/dora-eda-report-automator/output/business_report/business_report.html)（克隆后双击打开，图表在同目录 `charts/`）、`business_metrics.xlsx`、`metrics.json`、`business.db`。

### 边界与诚实说明

- 原版 DORA 是上游开源基础；本人完成的是 `scenario: business` 的清洗、数仓、指标 SQL、自动结论、报告导出、看板与测试改造。
- 示例数据没有日期字段，因此没有虚构周环比 / 月环比；同一配置可重复运行并带生成时间与筛选范围标记。
- SQL 指标绑定示例保险 schema；仅在 SQLite 验证，未接 MySQL 执行。
- 看板筛选使用 Pandas 同口径聚合，数据量增大后应把过滤下推到 SQL。

---

## 项目二：长沙数据类实习 JD 分析与可视化平台

**定位**：把“长沙数据类实习要什么”做成一条可复现的数据链路：采集 JD → 清洗 → 入库 → SQL 指标 → Streamlit 看板 → 词频报告 → 反推学习与投递策略。  
**仓库**：[projects/jd-skill-radar](https://github.com/Wuhy-K/data-analysis-portfolio/tree/main/projects/jd-skill-radar)  
**技术栈**：Python、Pandas、SQL、SQLite、MySQL 8 建表脚本、Streamlit、Tampermonkey

### 真实结果

- 原始采集 **23 条**真实招聘 JD，剔除其他方向 / 重复 / 旧版误判后保留 **13 条目标岗位**：数据分析 5、AI 5、数据开发 2、BI 1。
- 13 条目标岗位技能覆盖率 Top 10：**Python 77%、Agent / Vibe Coding 46%、SQL 46%、AI 工具使用 38%、AI 项目经验 38%、Excel 38%、MySQL 38%、分析报告 38%、数据清洗 38%、Java / Scala 31%**。
- 明确识别 R20、R04、R08 为“禁投”（届别 / 驾照要求），可人工与 HR 沟通。

### 方案要点

- `etl.py`：页面噪声剔除、去重、岗位职责 / 任职要求切分与方向识别，写入 SQLite 的 `jobs`、`job_skills` 两张表；`sql/schema_mysql.sql` 提供对应 MySQL 8 建表脚本。
- `sql/metrics.sql`：8 个指标 SQL（总览、技能覆盖率排行、方向汇总、分方向 Top 5 技能（`ROW_NUMBER`）、实习时长分布、AI 能力词条、可投清单、方向×技能矩阵）。
- `app.py`：Streamlit 三页看板（技能排行 / 分方向对比 / 岗位筛选明细）。
- `userscript/boss-jd-radar.user.js`：Tampermonkey 脚本 v1.1.5，实现技能匹配评分、禁投规则、本地存储与一键导出 CSV。
- `analyze_jd.py`：零依赖词频分析，输出 `skill_rank.csv` 与 `report.md`。

### 边界说明

样本仅 13 条目标岗位，结论用于个人投递决策和能力补齐，不代表长沙整体市场统计；`jd_raw.csv` 的 30 条样本仅用于验证流程。

### 本地复现

```powershell
cd projects/jd-skill-radar
python etl.py
python analyze_jd.py --input data/jd_real_curated.csv --outdir output_real
python -m streamlit run app.py
```

---

## 项目三：求职 RAG + 轻量 Agent 助手

**定位**：基于个人求职知识库与真实长沙 JD 的问答 / 分析工具，离线可跑，配置大模型 API 后自动切换为生成式回答。  
**仓库**：[projects/ai-job-assistant](https://github.com/Wuhy-K/data-analysis-portfolio/tree/main/projects/ai-job-assistant)  
**技术栈**：Python、scikit-learn、TF-IDF、Streamlit、OpenAI 兼容接口

### 方案要点

- **RAG 检索**：文档切片（每片 280 字、重叠 40 字）构建 **71 个片段** 的知识库（3 份文档 + 13 条真实 JD）；`TfidfVectorizer(analyzer="char_wb", ngram_range=(2,3), sublinear_tf=True)` 实现中文检索与引用来源展示。
- **轻量 Agent**：关键词路由识别 4 类意图——`gap` 差距分析、`compare` 岗位对比、`greeting` 打招呼话术、`rag` 知识问答；复用 `jd-skill-radar/analyze_jd.py` 的 **28 项技能规则**，两处不重复维护。
- **可选大模型**：支持 DeepSeek / OpenAI 兼容接口生成带来源的回答；未配置 Key 或调用失败时自动回退离线抽取式回答。
- **Streamlit 界面**：问题输入、可选 JD 正文粘贴、个人技能画像多选、引用来源与岗位速览。

### 评测结果

- 8 条人工构造评测问题（`eval/eval_set.json`）：**Top-3 召回命中 8/8（100%），MRR 0.917**。
- 说明：评测集规模较小，仅用于验证检索可用性，不代表线上真实效果。

### 边界说明

离线回答是检索片段拼接，不是自然语言总结；差距分析依赖关键词规则，同义表述识别有限；话术离线为模板生成；JD 为 2026-12-20 采集快照。

### 本地复现

```powershell
cd projects/ai-job-assistant
python eval_retrieval.py
python -m streamlit run app.py
```

---

## 简历对应关系

简历（数据分析 / 数据运营方向）收录项目一、项目二，均聚焦数据清洗、SQL 指标与看板交付；项目三作为作品集补充，展示检索、评测与 AI 应用能力。  
简历项目描述中的所有数字均可在对应项目的 README、SQL 与产物中复核。

### 面试速记数字（DORA）

- 清洗：`1,338 → 1,337`（去重 1 行）；IQR 异常值 BMI 9 / 保费 139（仅标记）
- 总保费 `17,754,185.43` 元；户均 `13,279.12` 元；吸烟率 `20.49%`
- 吸烟户均 `32,050.23` 元 vs 不吸烟 `8,440.66` 元 = `3.80` 倍；贡献总保费 `49.46%`
- 东南户均最高 `14,735.41` 元（占比 `30.21%`），西南最低 `12,346.94` 元，差 `19.34%`
- 50岁及以上户均最高 `17,902.55` 元；30-39岁吸烟率最高 `22.57%`
- 高风险（吸烟且 BMI≥30）`145` 人 / `10.85%`，户均 `41,557.99` 元，是其他客户 `4.22` 倍
- 交付：8 个 SQL 指标、9 个 Excel Sheet、6 条自动结论、5 个看板 Tab、21 项测试通过

---

## 仓库结构

```text
data-analysis-portfolio/
├── README.md                       # 本作品集
├── portfolio.md                    # 同内容 Markdown 副本（便于单独发送）
└── projects/
    ├── dora-eda-report-automator/  # 业务数据分析与自动报告平台
    ├── jd-skill-radar/             # 长沙数据类实习 JD 分析与可视化平台
    └── ai-job-assistant/           # 求职 RAG + 轻量 Agent 助手
```

## 说明

- 三个项目均可完全离线本地运行，不依赖付费 API。
- 本仓库不包含个人手机号等敏感信息；完整简历可通过邮箱联系获取。
- 开源致谢：DORA 二次开发基于 Asif Sayyed 的 [DORA](https://github.com/Asifdotexe/DORA)（MIT License），原许可证保留在对应项目目录。
