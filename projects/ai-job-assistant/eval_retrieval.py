# -*- coding: utf-8 -*-
"""检索评测：计算 Top-3 召回命中率（Hit@3）与 MRR。

运行：
    python eval_retrieval.py
"""

import json
from pathlib import Path

from core import Retriever

BASE_DIR = Path(__file__).resolve().parent


def main():
    retriever = Retriever()
    items = json.loads((BASE_DIR / "eval" / "eval_set.json").read_text(encoding="utf-8"))
    hits, mrr_total = 0, 0.0
    for item in items:
        results = retriever.search(item["question"], top_k=3)
        rank = None
        for i, res in enumerate(results, start=1):
            haystack = res["source"] + " " + res["text"]
            if any(keyword in haystack for keyword in item["expected"]):
                rank = i
                break
        if rank:
            hits += 1
            mrr_total += 1.0 / rank
        print(("HIT " if rank else "MISS"), item["question"], "rank=" + str(rank or "-"))
    print(f"\nTop-3 召回命中率：{hits}/{len(items)} = {hits / len(items):.1%}")
    print(f"MRR：{mrr_total / len(items):.3f}")
    print(f"知识库片段数：{len(retriever.docs)}")


if __name__ == "__main__":
    main()
