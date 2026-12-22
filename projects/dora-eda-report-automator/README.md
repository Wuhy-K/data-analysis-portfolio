# DORA — 业务数据分析与自动报告工具

> 基于开源项目 [DORA (Data Oriented Report Automator)](https://github.com/Asifdotexe/DORA)（MIT License）二次改造。
> 原版是通用 EDA 工具：上传数据 → 统计画像 + 相关性图 → 英文 HTML 报告。
> 本次改造面向「数据分析 / 数据运营 / BI 实习」岗位，新增一条完整的业务分析链路：
> **Pandas 清洗 → SQLite 数仓 → SQL 指标（JOIN / 窗口函数）→ 规则化自动结论 → HTML + Excel 报告 → Streamlit 自助看板**。

示例数据为仓库自带的公开保险业务数据 `data/raw/insurance.csv`（1,338 行 × 7 列），下文数字均由代码在本地 CPU 真实运行计算得出，可在 `output/business_report/metrics.json` 中逐项复核。

## 改造前后对比

| 维度 | 原版 DORA | 本次改造（`scenario: business`） |
| --- | --- | --- |
| 分析对象 | 通用数据集 EDA | 业务指标分析（示例：保险客户保单） |
| 数据清洗 | 仅缺失值统计 | 9 类清洗规则 + 质量日志表，逐条记录影响行数 |
| 数据存储 | 无 | SQLite：`policies` / `dim_region` / `data_quality_log`，含索引 |
| 指标计算 | 描述统计 + 相关性图 | 8 个指标 SQL（JOIN、RANK、ROW_NUMBER、PARTITION BY、跨行汇总） |
| 结论输出 | 图表罗列 | 基于指标结果自动生成 6 条中文结论，数字可回溯到 SQL |
| 报告产物 | 英文 HTML + PNG | 中文 HTML + 9 Sheet Excel + metrics.json + SQLite + 4 张图表 |
| 交互方式 | 上传后固定 EDA 配置 | Streamlit 自助筛选（区域/吸烟/性别/年龄）+ 一键按筛选范围重算并生成报告 |
| 工程保障 | 旧测试缺少 benchmark 依赖报错 | 21 项 pytest 全部通过（清洗 / 入库 / 指标口径 / pandas-SQL 一致性 / 端到端） |

原版 EDA 流水线（`scenario: eda`）与原有绘图模块保留，未被删除。

## 核心链路

```text
CSV / Excel / JSON / Parquet
        │  data_loader.read_data
        ▼
cleaning.clean_data  ──►  clean_df  +  quality_report（规则日志）
        │
        ├──► warehouse.build_warehouse ──► SQLite
        │      policies / dim_region / data_quality_log
        │              │
        │              ▼
        │      metrics.run_metrics（解析 sql/metrics.sql 的 8 个指标）
        │              │
        │              ▼
        │      build_conclusions（规则结论）+ plots.business（4 张图）
        │              │
        │              ▼
        │      HTML 报告（Jinja2）+ Excel + metrics.json
        │
        └──► Streamlit 看板（筛选后 Pandas 同口径重算 → 一键生成同源报告）
```

## 目录结构

```text
dora-eda-report-automator/
├── app.py                              # Streamlit 自助看板（5 个 Tab）
├── config.yaml                         # business 场景配置
├── sql/
│   ├── schema.sql                      # policies / dim_region / data_quality_log 建表与索引
│   └── metrics.sql                     # 8 个指标 SQL + @metric/@label/@formula 口径元数据
├── src/dora/
│   ├── cleaning.py                     # 清洗规则、派生维度与质量报告
│   ├── warehouse.py                    # SQLite 入库与维表加载
│   ├── metrics.py                      # SQL 指标执行、指标字典、Pandas 同口径聚合、结论生成
│   ├── analyzer.py                     # EDA 与 business 两条流水线编排
│   ├── export.py                       # 多 Sheet Excel 导出
│   ├── plots/business.py               # 4 张业务图表（报告与看板共用）
│   ├── reporting/
│   │   ├── generator.py                # create_report（原版）+ create_business_report（新增）
│   │   └── templates/
│   │       ├── report_template.html            # 原版 EDA 模板
│   │       └── business_report_template.html   # 中文业务报告模板
│   ├── main.py                         # CLI：根据 scenario 分发流水线
│   └── ...                             # 原版 profiling / plots / schema 等模块保留
├── tests/
│   ├── test_cleaning.py                # 脏数据规则 + 真实样本回归
│   ├── test_warehouse_metrics.py       # 三表入库、8 个 SQL、Pandas/SQL 口径一致性、结论
│   ├── test_business_pipeline.py       # 端到端产物 + 配置解析 + 筛选范围
│   └── test_analyser.py 等             # 原版 EDA 测试
├── output/business_report/             # 已生成的示例产物（可直接打开查看）
└── data/raw/insurance.csv              # 公开示例业务数据（1,338 行）
```

## 快速开始

环境要求：Python 3.11+，依赖见 `pyproject.toml`（pandas、numpy、pydantic、pyyaml、jinja2、openpyxl、matplotlib、seaborn、streamlit、typer、rich）。

```powershell
# 1. 生成自动报告（在仓库根目录执行）
$env:PYTHONPATH = "src"
python -m dora --config config.yaml

# 2. 启动 Streamlit 自助看板（使用模块方式，避免本机旧 streamlit 启动脚本报错）
python -m streamlit run app.py

# 3. 运行测试
python -m pytest tests -q
```

也可以 `pip install -e ".[ui]"` 后直接执行 `dora --config config.yaml`。

### 输出产物（`output/business_report/`）

| 文件 | 说明 |
| --- | --- |
| `business_report.html` | 中文业务报告：KPI 卡片、自动结论、清洗日志、指标口径与明细、4 张图表 |
| `business_metrics.xlsx` | 9 个 Sheet：8 张指标结果表 + `指标口径` 字典 |
| `business.db` | SQLite 数仓：`policies`、`dim_region`、`data_quality_log` |
| `metrics.json` | 指标结果、口径、结论、质量报告的机器可读快照 |
| `charts/*.png` | 分区域 / 年龄段 / 吸烟对比 / BMI-保费散点图 |

## 示例数据真实结果

源数据 `insurance.csv`：1,338 行 × 7 列，字段 `age / sex / bmi / children / smoker / region / charges`。

### 清洗规则与命中情况

| 规则 | 作用字段 | 动作 | 本数据影响行数 |
| --- | --- | --- | --- |
| `standardize_columns` | 全部 | 列名去空格、转小写 | 0 |
| `schema_check` | 7 个必需字段 | 校验完整性 | 0 |
| `normalize_text` | sex / smoker / region | 去空格、统一小写 | 0 |
| `deduplicate` | 全部 | 删除完全重复记录 | **1** |
| `coerce_numeric` | age / bmi / children / charges | 非数值置空 | 0 |
| `validate_category` | sex / smoker / region | 非法枚举置空 | 0 |
| `range_check` | 4 个数值字段 | 超业务区间置空 | 0 |
| `handle_missing` | 7 个必需字段 | 关键字段缺失整行剔除 | 0 |
| `flag_outliers_iqr` | bmi / charges | IQR 异常值仅标记不删除 | **9 / 139** |
| `derive_dimensions` | age_group / bmi_level 等 | 派生维度 | 1,337 |

最终保留 **1,337** 条有效保单（1,338 − 1 条重复）。

### 核心指标（全部由 SQL 在 SQLite 上计算）

- 有效保单 **1,337** 条，总保费 **17,754,185.43 元**（约 1,775.42 万元），户均保费 **13,279.12 元**，吸烟客户占比 **20.49%**。
- 吸烟客户户均保费 **32,050.23 元**，不吸烟客户 **8,440.66 元**，吸烟为不吸烟的 **3.80 倍**；274 名吸烟客户贡献总保费的 **49.46%**。
- 户均保费最高区域为东南（**14,735.41 元**），最低为西南（**12,346.94 元**），相差 **19.34%**；东南总保费占比 **30.21%**。
- 50岁及以上客户户均保费最高（**17,902.55 元**）；30-39岁吸烟率最高（**22.57%**）。
- 高风险客户（口径：吸烟且 BMI≥30）**145 人，占 10.85%**，户均保费 **41,557.99 元**，是其他客户（9,839.16 元）的 **4.22 倍**。

### 指标口径（`sql/metrics.sql`）

| 指标名 | 业务含义 | 口径要点 | SQL 技术点 |
| --- | --- | --- | --- |
| `overview_kpi` | 核心指标总览 | 保单数 / 总保费 / 户均保费 / 吸烟率 / 高风险人数与占比 | 条件聚合 `CASE WHEN` |
| `region_ranking` | 分区域保费排名 | 关联维表取区域中文名；区域保费占比 = 区域总保费 / 全量总保费 | `JOIN`、`RANK() OVER`、`SUM(SUM()) OVER()` |
| `age_group_profile` | 分年龄段客户画像 | 按年龄段统计保单数、户均保费、吸烟率并排名 | `RANK() OVER` |
| `smoker_comparison` | 吸烟与不吸烟对比 | 相对非吸烟客户倍数 = 吸烟组户均保费 / 不吸烟组户均保费 | CTE、条件窗口 `MAX(CASE WHEN ...) OVER()` |
| `region_smoker_matrix` | 区域 × 吸烟交叉分析 | 每个区域内吸烟/不吸烟户均保费排名 | `JOIN`、`RANK() OVER (PARTITION BY ...)` |
| `age_group_top_region` | 各年龄段保费最高区域 | 每个年龄段取户均保费第 1 的区域 | `ROW_NUMBER() OVER (PARTITION BY ...)` + 外层过滤 |
| `bmi_level_profile` | BMI 分层画像 | 偏瘦 <18.5、正常 18.5-24.9、超重 25-29.9、肥胖 ≥30 | `RANK() OVER` |
| `quality_summary` | 清洗规则执行日志 | 从 `data_quality_log` 读取规则、动作与影响行数 | 审计表回查 |

## Streamlit 自助看板

`streamlit run app.py` 后默认加载示例数据并自动完成清洗，包含 5 个 Tab：

1. **业务概览**：5 个 KPI 卡片、自动结论、4 张实时图表、分区域明细；左侧可按区域 / 吸烟情况 / 性别 / 年龄筛选，筛选后指标、图表、结论立即重算。
2. **SQL 指标与口径**：在临时 SQLite 数仓上执行 `sql/metrics.sql` 的 8 个指标，展示口径公式与结果表（与自动报告、Excel、metrics.json 同源）。
3. **数据质量**：原始/清洗后行数、去重与缺失剔除、非法单元格、IQR 异常值及完整规则日志。
4. **明细与导出**：筛选后的明细表与 CSV 下载（UTF-8 BOM，Excel 直接打开不乱码）。
5. **自动报告**：按当前筛选范围一键重建 SQLite → SQL 指标 → 图表 → HTML + Excel + metrics.json，并打包 ZIP 下载。

设计说明：交互筛选使用 `metrics.py` 中的 Pandas 聚合函数保证响应速度，SQL 指标层用于报告与数仓落地；两者输出列与口径一致，由 `tests/test_warehouse_metrics.py::test_pandas_helpers_match_sql_results` 做一致性校验。

## 测试

```text
21 passed
```

覆盖内容：

- 清洗规则逐条命中、派生维度、必需字段校验、真实样本 1,338 → 1,337 回归；
- SQLite 三表建表与行数、8 个指标 SQL 解析与结果、Pandas 与 SQL 指标一致性、结论数字来源；
- business 流水线端到端产物（HTML / 4 张图表 / Excel 9 Sheet / SQLite / metrics.json）、筛选范围报告、`config.yaml` 路径解析；
- 原版 EDA 流水线回归。

## 限制与后续计划

- 当前业务指标层按示例保险数据 schema（`age/sex/bmi/children/smoker/region/charges`）编写，换业务域需要扩展字段映射与对应 SQL。
- 数据没有日期字段，因此没有虚构周环比/月环比；接入订单日期后可在 `metrics.sql` 增加周期对比与同比/环比指标。
- 交互筛选走 Pandas 同口径聚合，数据量增大后可把过滤条件下推到 SQL 或接入 DuckDB / MySQL。
- 仅实现 SQLite 落地并验证，尚未接入 MySQL 执行；SQL 使用了 SQLite 支持的窗口函数写法，迁移 MySQL 8 时需要逐条回归。
- 可继续补充：定时任务（每周自动重跑并发邮件）、Power BI 数据源对接、异常值业务确认工作流。

## 许可

MIT License，基于 Asif Sayyed 的开源项目 DORA 改造，保留原项目版权与许可声明。
