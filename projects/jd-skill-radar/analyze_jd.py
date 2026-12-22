# -*- coding: utf-8 -*-
"""JD 技能关键词词频分析：读取岗位表格，输出技能排名与 Markdown 报告。

用法：
    python analyze_jd.py
    python analyze_jd.py --input data/jd_real.csv --outdir output_real --top 10

零第三方依赖，Python 3.8+ 可直接运行。
"""

import argparse
import csv
import re
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

# (技能名称, 能力域, 正则)；同义词合并到同一技能下，规则可按需增删
SKILL_RULES = [
    ("SQL", "数据工具", r"\bSQL\b|结构化查询"),
    ("Excel", "数据工具", r"\bExcel\b|数据透视表|VLOOKUP"),
    ("MySQL / 关系型数据库", "数据工具", r"MySQL|PostgreSQL|Oracle|关系型数据库|数据库基础|数据库基本概念"),
    ("Python（含 Pandas）", "编程语言", r"Python|Pandas|NumPy"),
    ("报表 / 看板 / 可视化", "可视化表达", r"可视化|看板|仪表盘|报表|大屏|图表"),
    ("Power BI / Tableau / 帆软", "可视化表达", r"Power\s*BI|Tableau|帆软|FineBI|FineReport|Superset|Quick\s*BI|BI\s*工具"),
    ("数据清洗", "数据处理", r"数据清洗|清洗|预处理"),
    ("指标体系 / 经营分析", "分析能力", r"指标体系|指标定义|指标口径|口径|核心指标|经营指标|指标监控|指标拆解|指标分析|监控体系|经营分析"),
    ("分析报告 / 业务分析", "分析能力", r"分析报告|专项分析|业务分析|专题分析|专题报告|分析结论|归因分析|撰写.{0,8}报告"),
    ("留存 / 漏斗 / 转化", "分析能力", r"留存|漏斗|转化|用户增长|拉新|GMV|ROI|复购"),
    ("统计学基础", "分析能力", r"统计学|概率论|假设检验|显著性|实验设计|回归分析|统计方法|统计基础"),
    ("数据仓库 / ETL", "数仓与工程", r"数据仓库|数仓|ETL|数据集成|数据加工|数据链路|宽表|ODS|DWD|ADS"),
    ("Hive / Spark / Hadoop", "数仓与工程", r"Hive|Spark|Hadoop|HDFS|MapReduce"),
    ("Airflow / 调度", "数仓与工程", r"Airflow|DolphinScheduler|Azkaban|调度"),
    ("Linux / Shell", "工程基础", r"Linux|Shell|Bash|命令行"),
    ("用户画像 / 标签", "分析能力", r"用户画像|标签|分层|RFM|人群"),
    ("A/B 测试", "分析能力", r"A/B|AB\s*测试|AB\s*实验"),
    ("数据治理 / 数据质量", "数仓与工程", r"数据治理|数据质量|元数据|数据标准|数据资产|质量稽核|资产编目"),
    ("数据建模（维度建模）", "数仓与工程", r"维度建模|星型模型|数仓建模|数据建模|ER\s*模型"),
    ("Kafka / Flink 实时", "数仓与工程", r"Kafka|Flink|实时计算|实时数仓|时序数据"),
    ("Docker / Git", "工程基础", r"Docker|Git|Kubernetes|K8s"),
    ("Java / Scala", "编程语言", r"\bJava\b|\bScala\b"),
    ("埋点 / 数据采集", "数据处理", r"埋点|数据采集|日志采集|日志数据|爬虫"),
    ("竞品分析", "分析能力", r"竞品|行业研究|市场分析"),
    ("机器学习 / 算法", "进阶技能", r"机器学习|深度学习|算法模型|特征工程|推荐算法|NLP"),
    # AI 相关命中词条（与油猴脚本保持一致）
    ("AI 项目经验（RAG / Agent）", "AI 能力", r"AI\s*项目|人工智能项目|大模型项目|AIGC\s*项目|AI\s*应用开发|智能体开发|\bRAG\b|检索增强|Agent|智能体|LangChain|向量数据库|微调|Fine-?tun"),
    ("AI 工具使用（AIGC / Prompt）", "AI 能力", r"AI\s*工具|AIGC|AI\s*辅助|Prompt|提示词|Cursor|Copilot|ChatGPT|DeepSeek|Kimi|豆包|通义|文心|Midjourney"),
    ("AI 平台 / 竞赛学习", "AI 能力", r"AI\s*平台|大模型平台|机器学习平台|AI\s*开放平台|ModelArts|\bPAI\b|百炼|千帆|Hugging\s*Face|ModelScope|魔搭|Kaggle|天池"),
    ("Agent / Vibe Coding", "AI 能力", r"\bAgent\b|智能体|Vibe\s*Coding|VibeCoding|AI\s*编程|AI\s*Coding|氛围编程|Claude\s*Code|Codex"),
]

TEXT_FIELDS = ("岗位职责", "任职要求")


def load_jobs(csv_path: Path):
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        rows = [row for row in csv.DictReader(f) if (row.get("id") or "").strip()]
    return rows


def count_skills(jobs):
    """返回 {技能: 命中岗位数}，同一条 JD 同一技能只计一次。"""
    compiled = [(skill, domain, re.compile(pattern, re.IGNORECASE)) for skill, domain, pattern in SKILL_RULES]
    skill_domain = {skill: domain for skill, domain, _ in SKILL_RULES}
    total = Counter()

    for job in jobs:
        text = " ".join((job.get(field) or "") for field in TEXT_FIELDS)
        for skill, _, regex in compiled:
            if regex.search(text):
                total[skill] += 1

    ranking = sorted(
        total.items(),
        key=lambda item: (-item[1], item[0]),
    )
    ranked = [
        {"rank": i, "skill": skill, "domain": skill_domain[skill], "count": count, "coverage": count / len(jobs) if jobs else 0}
        for i, (skill, count) in enumerate(ranking, start=1)
    ]
    return ranked


def by_direction(jobs, ranking, top_n: int = 5):
    directions = sorted({(job.get("方向") or "").strip() for job in jobs if (job.get("方向") or "").strip()})
    result = defaultdict(list)
    counters = {d: Counter() for d in directions}
    for job in jobs:
        direction = (job.get("方向") or "").strip()
        text = " ".join((job.get(field) or "") for field in TEXT_FIELDS)
        for skill, domain, pattern in SKILL_RULES:
            if direction in counters and re.search(pattern, text, re.IGNORECASE):
                counters[direction][skill] += 1
    for direction in directions:
        total = sum(1 for job in jobs if (job.get("方向") or "").strip() == direction)
        pairs = sorted(counters[direction].items(), key=lambda item: (-item[1], item[0]))[:top_n]
        result[direction] = {"total": total, "items": [(skill, count, count / total) for skill, count in pairs]}
    return result


def write_rank_csv(ranking, path: Path):
    with path.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["排名", "技能", "能力域", "提及岗位数", "覆盖率"])
        for item in ranking:
            writer.writerow([item["rank"], item["skill"], item["domain"], item["count"], f"{item['coverage']:.0%}"])


def write_report(jobs, ranking, direction_stats, top_n: int, path: Path, source_name: str):
    statuses = Counter((job.get("数据状态") or "").strip() for job in jobs)
    has_sample = any("样本" in status for status in statuses)
    direction_summary = Counter((job.get("方向") or "").strip() for job in jobs)

    lines = []
    lines.append("# 长沙数据分析 / 数据开发 / BI 实习 JD 技能词频报告")
    lines.append("")
    if has_sample:
        lines.append("> **数据状态提示**：当前输入包含样本 JD（`数据状态` 列为「样本待替换」），本报告用于跑通方法、校准项目方向。")
        lines.append("> 正式投递前，请在 BOSS 上采集 30 条真实 JD 替换 `data/jd_raw.csv` 后重新运行 `python analyze_jd.py`。")
        lines.append("")
    lines.append(f"- 生成日期：{date.today().isoformat()}")
    lines.append(f"- 输入文件：`{source_name}`，有效岗位数：{len(jobs)} 条")
    lines.append("- 方向分布：" + " / ".join(f"{k} {v} 条" for k, v in direction_summary.items()))
    lines.append("- 数据状态：" + " / ".join(f"{k} {v} 条" for k, v in statuses.items()))
    lines.append("")
    lines.append(f"## 一、技能关键词 Top {top_n}")
    lines.append("")
    lines.append("| 排名 | 技能 | 能力域 | 提及岗位数 | 覆盖率 |")
    lines.append("| --- | --- | --- | --- | --- |")
    for item in ranking[:top_n]:
        lines.append(f"| {item['rank']} | {item['skill']} | {item['domain']} | {item['count']} / {len(jobs)} | {item['coverage']:.0%} |")
    lines.append("")
    lines.append("## 二、分方向 Top 5")
    lines.append("")
    for direction, stats in direction_stats.items():
        lines.append(f"### {direction}（{stats['total']} 条）")
        lines.append("")
        lines.append("| 技能 | 提及岗位数 | 覆盖率 |")
        lines.append("| --- | --- | --- |")
        for skill, count, coverage in stats["items"]:
            lines.append(f"| {skill} | {count} / {stats['total']} | {coverage:.0%} |")
        lines.append("")
    lines.append("## 三、口径说明")
    lines.append("")
    lines.append("- 匹配范围：`岗位职责` + `任职要求`，不含岗位名称。")
    lines.append("- 一条 JD 可命中多个技能，因此各技能覆盖率之和大于 100%。")
    lines.append("- 同义词已合并：Pandas/NumPy 计入 Python；帆软/FineReport/FineBI/Superset 计入 BI 工具；数据仓库、数仓、ETL、ODS/DWD/ADS 计入同一项。")
    lines.append("- 规则集中在 `analyze_jd.py` 的 `SKILL_RULES`，可按自己的目标岗位增删；更换数据后重跑脚本即可刷新本报告。")
    lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")


def print_console(ranking, jobs, top_n: int):
    print(f"有效岗位数：{len(jobs)}")
    print(f"技能关键词 Top {top_n}：")
    for item in ranking[:top_n]:
        bar = "#" * max(1, round(item["coverage"] * 20))
        print(f"{item['rank']:>2}. {item['skill']:<22} {item['count']:>2}/{len(jobs)}  {item['coverage']:>4.0%}  {bar}")


def main():
    base = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description="统计 JD 技能关键词词频并生成报告")
    parser.add_argument("--input", default=str(base / "data" / "jd_raw.csv"), help="JD 表格路径（UTF-8 CSV）")
    parser.add_argument("--outdir", default=str(base / "output"), help="输出目录")
    parser.add_argument("--top", type=int, default=10, help="Top N 技能数量")
    args = parser.parse_args()

    input_path = Path(args.input)
    outdir = Path(args.outdir)
    outdir.mkdir(parents=True, exist_ok=True)

    jobs = load_jobs(input_path)
    if not jobs:
        raise SystemExit("输入表格为空，请检查 CSV 是否包含岗位记录")

    ranking = count_skills(jobs)
    direction_stats = by_direction(jobs, ranking, top_n=5)

    write_rank_csv(ranking, outdir / "skill_rank.csv")
    write_report(jobs, ranking, direction_stats, args.top, outdir / "report.md", input_path.name)
    print_console(ranking, jobs, args.top)
    print(f"\n已输出：{outdir / 'skill_rank.csv'}")
    print(f"已输出：{outdir / 'report.md'}")


if __name__ == "__main__":
    main()
