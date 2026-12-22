# -*- coding: utf-8 -*-
"""RAG + 轻量 Agent 核心：文档切片、TF-IDF 检索、技能差距分析、岗位对比与意图路由。

不依赖向量数据库与外部 API 即可离线运行；配置 DEEPSEEK_API_KEY / OPENAI_API_KEY 后自动启用大模型生成。
"""

import csv
import os
import re
import sys
from pathlib import Path

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

BASE_DIR = Path(__file__).resolve().parent
DOCS_DIR = BASE_DIR / "docs"
JOBS_CSV = BASE_DIR / "data" / "jobs.csv"

# 复用 jd-skill-radar 的技能规则，避免两处维护
_RADAR_DIR = BASE_DIR.parent / "jd-skill-radar"
if str(_RADAR_DIR) not in sys.path:
    sys.path.append(str(_RADAR_DIR))
try:
    from analyze_jd import SKILL_RULES
except Exception:  # pragma: no cover
    SKILL_RULES = []

DEFAULT_PROFILE = [
    "Python（含 Pandas）",
    "SQL",
    "Excel",
    "MySQL / 关系型数据库",
    "数据清洗",
    "AI 工具使用（AIGC / Prompt）",
    "Agent / Vibe Coding",
]

FOOTER_RE = re.compile(r"(工作地址|热门职位|热门城市|热门企业|附近城市|求职工具|去App|前往App|查看更多信息|竞争力分析)")
SKILL_PATTERNS = [(name, domain, re.compile(pattern, re.IGNORECASE)) for name, domain, pattern in SKILL_RULES]


def clean_text(value):
    text = str(value or "").replace("\u00a0", " ")
    text = re.sub(r"[\ue000-\uf8ff]", "", text).replace("\r", "")
    idx = text.find("职位描述")
    if idx >= 0:
        text = text[idx + len("职位描述"):]
    cut = FOOTER_RE.search(text)
    if cut and cut.start() > 40:
        text = text[:cut.start()]
    lines = [ln.strip() for ln in text.split("\n") if ln.strip()]
    return "\n".join(lines).strip()


def load_jobs(csv_path=JOBS_CSV):
    path = Path(csv_path)
    if not path.exists():
        return []
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        return [row for row in csv.DictReader(f) if (row.get("id") or "").strip()]


def chunk_text(text, size=280, overlap=40):
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    if not text:
        return []
    if len(text) <= size:
        return [text]
    chunks, start = [], 0
    while start < len(text):
        chunks.append(text[start:start + size])
        if start + size >= len(text):
            break
        start += size - overlap
    return chunks


def load_documents():
    """读取 docs/ 下的 md/txt 与 data/jobs.csv，切成带来源的片段。"""
    docs = []
    if DOCS_DIR.exists():
        for path in sorted(DOCS_DIR.glob("*")):
            if path.suffix.lower() not in (".md", ".txt"):
                continue
            for i, chunk in enumerate(chunk_text(path.read_text(encoding="utf-8")), start=1):
                docs.append({"source": f"{path.name}#{i}", "text": chunk})
    for job in load_jobs():
        body = " ".join([
            f"岗位：{job.get('岗位名称', '')}（{job.get('id', '')}，{job.get('方向', '')}，匹配分 {job.get('匹配分', '')}）",
            clean_text(job.get("岗位职责")),
            clean_text(job.get("任职要求")),
        ])
        for i, chunk in enumerate(chunk_text(body), start=1):
            docs.append({"source": f"JD-{job.get('id', '')} · {job.get('岗位名称', '')}#{i}", "text": chunk})
    return docs


class Retriever:
    def __init__(self, docs=None):
        self.docs = docs if docs is not None else load_documents()
        self.vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 3), sublinear_tf=True)
        if self.docs:
            self.matrix = self.vectorizer.fit_transform([d["text"] for d in self.docs])
        else:
            self.matrix = None

    def search(self, query, top_k=4):
        if not self.docs or self.matrix is None:
            return []
        qvec = self.vectorizer.transform([str(query or "")])
        scores = cosine_similarity(qvec, self.matrix)[0]
        order = np.argsort(-scores)[:top_k]
        return [
            {"source": self.docs[i]["source"], "text": self.docs[i]["text"], "score": round(float(scores[i]), 4)}
            for i in order if scores[i] > 0
        ]


def skills_in_text(text):
    """返回文本命中的技能列表（顺序遵循 SKILL_RULES）。"""
    body = str(text or "")
    return [name for name, _, regex in SKILL_PATTERNS if regex.search(body)]


def gap_analysis(jd_text, profile=None):
    """工具 1：JD 技能 vs 个人技能，输出匹配/缺失与覆盖率。"""
    profile = list(profile or DEFAULT_PROFILE)
    required = skills_in_text(jd_text)
    matched = [s for s in required if s in profile]
    missing = [s for s in required if s not in profile]
    coverage = round(100.0 * len(matched) / len(required), 1) if required else 0.0
    return {"required": required, "matched": matched, "missing": missing, "coverage_pct": coverage}


def compare_jobs(title_a, text_a, title_b, text_b):
    """工具 2：对比两个岗位共同要求与差异要求。"""
    set_a, set_b = set(skills_in_text(text_a)), set(skills_in_text(text_b))
    return {
        "only_a": [s for s in skills_in_text(text_a) if s in (set_a - set_b)],
        "only_b": [s for s in skills_in_text(text_b) if s in (set_b - set_a)],
        "common": [s for s in skills_in_text(text_a) if s in (set_a & set_b)],
    }


def job_full_text(job):
    return f"{job.get('岗位名称', '')}\n{clean_text(job.get('岗位职责'))}\n{clean_text(job.get('任职要求'))}"


def find_jobs_by_question(question):
    """从问题中提取 Rxx 岗位编号，或按岗位名称模糊匹配，最多返回 2 个岗位。"""
    jobs = load_jobs()
    ids = re.findall(r"\bR\d{2}\b", str(question or ""), flags=re.IGNORECASE)
    found = []
    for job in jobs:
        if job.get("id", "").upper() in [i.upper() for i in ids] and job not in found:
            found.append(job)
    if len(found) < 2:
        for job in jobs:
            title = job.get("岗位名称", "")
            core = re.sub(r"[（(].*?[）)]", "", title).strip()
            if core and len(core) >= 3 and core in str(question or "") and job not in found:
                found.append(job)
            if len(found) >= 2:
                break
    return found[:2]


def greeting_for_job(job, profile=None):
    """工具 3：根据岗位与个人技能生成打招呼话术（离线模板，可被 LLM 替换）。"""
    profile = list(profile or DEFAULT_PROFILE)
    matched = [s for s in skills_in_text(job_full_text(job)) if s in profile][:4]
    skills = "、".join(matched) if matched else "Python、SQL、Excel"
    return (
        f"您好，我是 2028 届大数据专业本科在读，看到贵司 {job.get('岗位名称', '')} 岗位。"
        f"我掌握 {skills}，做过 JD 技能分析平台与 RAG/Agent 小项目；长沙本地人，寒假可全职到岗，"
        "开学后可远程或每周到岗延续。请问这个岗位 2028 届可以投递吗？期待沟通，谢谢！"
    )


def call_llm(system_prompt, user_prompt):
    """可选的大模型调用：配置 DEEPSEEK_API_KEY 或 OPENAI_API_KEY 后生效，未配置返回 None。"""
    deepseek_key = os.getenv("DEEPSEEK_API_KEY")
    openai_key = os.getenv("OPENAI_API_KEY")
    api_key = deepseek_key or openai_key
    if not api_key:
        return None
    try:
        from openai import OpenAI
        base_url = os.getenv("LLM_BASE_URL") or ("https://api.deepseek.com" if deepseek_key else None)
        model = os.getenv("LLM_MODEL") or ("deepseek-chat" if deepseek_key else "gpt-4o-mini")
        client = OpenAI(api_key=api_key, base_url=base_url)
        resp = client.chat.completions.create(
            model=model,
            temperature=0.2,
            messages=[{"role": "system", "content": system_prompt}, {"role": "user", "content": user_prompt}],
        )
        return resp.choices[0].message.content.strip()
    except Exception as exc:  # 网络/额度问题回退到离线回答
        return f"[LLM 调用失败，已回退离线模式：{type(exc).__name__}]"


def route_intent(question):
    q = str(question or "")
    if re.search(r"差距|匹配度|还差|缺什么|能不能投|适不适合", q):
        return "gap"
    if re.search(r"打招呼|开场白|话术|联系HR|私信", q):
        return "greeting"
    if re.search(r"对比|比较|区别|选哪个", q):
        return "compare"
    return "rag"


class Agent:
    def __init__(self, docs=None):
        self.retriever = Retriever(docs)
        self.jobs = load_jobs()

    def run(self, question, context_text="", profile=None):
        """轻量 Agent：意图路由 → 调用对应工具/检索 → 可选 LLM 生成。"""
        intent = route_intent(question)
        if intent == "gap":
            target = context_text or ""
            if not target:
                found = find_jobs_by_question(question)
                target = job_full_text(found[0]) if found else "\n".join(d["text"] for d in self.retriever.search(question, 1))
            g = gap_analysis(target, profile)
            answer = (
                f"**匹配度：{g['coverage_pct']}%**\n\n"
                f"- 已具备：{'、'.join(g['matched']) or '暂无'}\n"
                f"- 待补齐：{'、'.join(g['missing']) or '无'}\n"
                f"- 岗位要求技能（{len(g['required'])} 项）：{'、'.join(g['required']) or '未识别到关键词'}"
            )
            return {"intent": intent, "answer": answer, "sources": [], "data": g}

        if intent == "greeting":
            found = find_jobs_by_question(question)
            job = found[0] if found else (self.jobs[0] if self.jobs else {"岗位名称": "目标岗位", "岗位职责": "", "任职要求": ""})
            text = greeting_for_job(job, profile)
            llm = call_llm("你是求职助手，用简洁中文写一段不超过 120 字的打招呼话术。", f"岗位：{job_full_text(job)}\n个人技能：{profile}\n参考：{text}")
            return {"intent": intent, "answer": llm or text, "sources": [f"JD-{job.get('id', '')}"], "data": None}

        if intent == "compare":
            found = find_jobs_by_question(question)
            if len(found) < 2:
                top = self.retriever.search(question, 2)
                answer = "请同时在问题中写出两个岗位编号（如“对比 R23 和 R18”）或完整岗位名。"
                return {"intent": intent, "answer": answer, "sources": [d["source"] for d in top], "data": None}
            a, b = found
            c = compare_jobs(a.get("岗位名称"), job_full_text(a), b.get("岗位名称"), job_full_text(b))
            answer = (
                f"**{a.get('id')} {a.get('岗位名称')} vs {b.get('id')} {b.get('岗位名称')}**\n\n"
                f"- 共同要求：{'、'.join(c['common']) or '无'}\n"
                f"- 仅 {a.get('id')} 要求：{'、'.join(c['only_a']) or '无'}\n"
                f"- 仅 {b.get('id')} 要求：{'、'.join(c['only_b']) or '无'}"
            )
            return {"intent": intent, "answer": answer, "sources": [f"JD-{a.get('id')}", f"JD-{b.get('id')}"], "data": c}

        hits = self.retriever.search(question, top_k=4)
        if not hits:
            return {"intent": "rag", "answer": "知识库里没有检索到相关内容，可以先补充文档或换个问法。", "sources": [], "data": hits}
        context = "\n\n".join(f"[{h['source']}] {h['text']}" for h in hits)
        llm = call_llm(
            "你是求职助手。只根据给定资料回答，用中文，简洁列点，并在结论后标注来源编号，不要编造资料没有的数字。",
            f"问题：{question}\n资料：\n{context}",
        )
        if llm:
            answer = llm
        else:
            answer = "未配置大模型 API，返回检索到的资料片段（Top 3）：\n\n" + "\n\n".join(
                f"**[{h['source']}]**（相似度 {h['score']}）\n{h['text'][:180]}…" for h in hits[:3]
            )
        return {"intent": "rag", "answer": answer, "sources": [h["source"] for h in hits], "data": hits}
