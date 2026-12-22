# -*- coding: utf-8 -*-
"""本地保存服务：接收油猴脚本推送的岗位详情页 HTML 与解析记录，写入工作区。

用法：
    python collector_server.py
    python collector_server.py --port 8765

接口：
    GET  /health  -> {"ok": true, ...}
    POST /save    -> 保存原始 HTML + 追加 JSONL + 重写去重后的 CSV

产物（均在 jd-skill-radar 目录下）：
    raw_pages/<站点>/<岗位指纹>.html   详情页原始快照
    data/collected_<站点>.jsonl        每条采集记录（含 可选/入选原因/HTML路径）
    data/collected_<站点>.csv          去重后的表格（含分析脚本兼容列 + 可选/入选原因等）
"""

import argparse
import csv
import hashlib
import json
import re
import threading
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
RAW_DIR = ROOT / "raw_pages"
DATA_DIR = ROOT / "data"
LOCK = threading.Lock()

CSV_HEADER = [
    "id", "方向", "岗位名称", "公司类型", "薪资", "出勤要求", "学历要求",
    "岗位职责", "任职要求", "来源", "数据状态", "匹配分", "命中技能", "风险提示",
    "可选", "入选原因", "命中数", "HTML文件", "采集时间", "站点",
]


def safe_site(site):
    s = re.sub(r"[^A-Za-z0-9_-]+", "", str(site or ""))
    return s or "unknown"


def safe_file(text):
    s = re.sub(r"[^A-Za-z0-9_.-]+", "_", str(text or "")).strip("_")
    return s or "job"


def row_from_entry(entry, index):
    rec = entry.get("record") or {}
    hits = rec.get("hits") or []
    warnings = rec.get("warnings") or []
    selected = bool(entry.get("selected"))
    return [
        "R" + str(index).zfill(2),
        rec.get("direction") or "其他",
        rec.get("title") or "",
        rec.get("company") or "",
        rec.get("salary") or "",
        rec.get("attendance") or "",
        rec.get("education") or "",
        rec.get("duty") or "",
        rec.get("requirement") or "",
        rec.get("url") or entry.get("url") or "",
        rec.get("dataStatus") or ("真实采集 " + datetime.now().strftime("%Y-%m-%d")),
        rec.get("score") if rec.get("score") is not None else "",
        "、".join(hits),
        "；".join(warnings),
        "是" if selected else "否",
        entry.get("selectedReason") or "",
        len(hits),
        entry.get("htmlPath") or "",
        entry.get("savedAt") or "",
        entry.get("siteName") or entry.get("site") or "",
    ]


def collect_entries(jsonl_file, entries, order, key_prefix=""):
    if not jsonl_file.exists():
        return
    with jsonl_file.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                entry = json.loads(line)
            except json.JSONDecodeError:
                continue
            rec = entry.get("record") or {}
            key = entry.get("jobKey") or rec.get("jobKey") or entry.get("url") or rec.get("url")
            if not key:
                continue
            full_key = key_prefix + str(key)
            if full_key not in entries:
                order.append(full_key)
            entries[full_key] = entry


def write_csv(csv_file, entries, order):
    with csv_file.open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(CSV_HEADER)
        for i, key in enumerate(order, start=1):
            writer.writerow(row_from_entry(entries[key], i))


def rebuild_csv(site, jsonl_file):
    csv_file = DATA_DIR / f"collected_{site}.csv"
    entries = {}
    order = []
    collect_entries(jsonl_file, entries, order)
    write_csv(csv_file, entries, order)
    return entries, csv_file


def rebuild_all_csv():
    """把所有站点的 collected_<site>.jsonl 汇总成 data/collected_all.csv。"""
    all_csv = DATA_DIR / "collected_all.csv"
    entries = {}
    order = []
    for jsonl_file in sorted(DATA_DIR.glob("collected_*.jsonl")):
        if jsonl_file.name == "collected_all.jsonl":
            continue
        site = jsonl_file.stem[len("collected_"):]
        collect_entries(jsonl_file, entries, order, key_prefix=site + "::")
    write_csv(all_csv, entries, order)
    return len(entries), all_csv


def handle_save(payload):
    site = safe_site(payload.get("site"))
    record = payload.get("record") or {}
    html = payload.get("html") or ""
    url = payload.get("url") or record.get("url") or ""
    job_key = str(record.get("jobKey") or payload.get("jobKey") or "")
    if not job_key:
        job_key = "url_" + hashlib.sha1(url.encode("utf-8")).hexdigest()[:12]
    html_name = safe_file(job_key) + ".html"
    site_dir = RAW_DIR / site
    data_dir = DATA_DIR
    site_dir.mkdir(parents=True, exist_ok=True)
    data_dir.mkdir(parents=True, exist_ok=True)

    html_file = site_dir / html_name
    html_file.write_text(html, encoding="utf-8")

    selected = bool(payload.get("selected"))
    saved_at = datetime.now().astimezone().isoformat(timespec="seconds")
    entry = {
        "site": site,
        "siteName": payload.get("siteName") or site,
        "jobKey": job_key,
        "url": url,
        "selected": selected,
        "selectedReason": payload.get("selectedReason") or record.get("selectedReason") or "",
        "hitsCount": len(record.get("hits") or []),
        "htmlPath": str(html_file.relative_to(ROOT)).replace("\\", "/"),
        "savedAt": saved_at,
        "record": record,
    }
    jsonl_file = data_dir / f"collected_{site}.jsonl"
    with LOCK:
        with jsonl_file.open("a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        entries, csv_file = rebuild_csv(site, jsonl_file)
        all_total, all_csv = rebuild_all_csv()
    selected_total = sum(1 for e in entries.values() if e.get("selected"))
    return {
        "ok": True,
        "site": site,
        "selected": selected,
        "selectedReason": entry["selectedReason"],
        "htmlPath": entry["htmlPath"],
        "csvPath": str(csv_file.relative_to(ROOT)).replace("\\", "/"),
        "allCsvPath": str(all_csv.relative_to(ROOT)).replace("\\", "/"),
        "total": len(entries),
        "allTotal": all_total,
        "selectedTotal": selected_total,
    }


class Handler(BaseHTTPRequestHandler):
    server_version = "JDCollector/1.0"

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path.split("?")[0] == "/health":
            self._json(200, {
                "ok": True,
                "root": str(ROOT),
                "rawPages": str(RAW_DIR),
                "dataDir": str(DATA_DIR),
            })
            return
        self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self):
        if self.path.split("?")[0] != "/save":
            self._json(404, {"ok": False, "error": "not found"})
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            if length <= 0 or length > 30 * 1024 * 1024:
                self._json(400, {"ok": False, "error": "invalid content length"})
                return
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            result = handle_save(payload)
            print("[saved] %s %s selected=%s total=%s" % (result["site"], result["htmlPath"], result["selected"], result["total"]))
            self._json(200, result)
        except Exception as exc:  # noqa: BLE001
            print("[error]", exc)
            self._json(500, {"ok": False, "error": str(exc)})

    def log_message(self, fmt, *args):
        return


def main():
    parser = argparse.ArgumentParser(description="JD 详情页本地保存服务")
    parser.add_argument("--port", type=int, default=8765)
    args = parser.parse_args()
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print("JD collector listening on http://127.0.0.1:%d" % args.port)
    print("HTML ->", RAW_DIR)
    print("data ->", DATA_DIR)
    print("按 Ctrl+C 停止")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")


if __name__ == "__main__":
    main()
