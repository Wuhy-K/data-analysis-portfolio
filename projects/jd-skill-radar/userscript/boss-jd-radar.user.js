// ==UserScript==
// @name         BOSS直聘 JD 技能雷达
// @namespace    local.jd-skill-radar
// @version      1.1.5
// @description  在 BOSS 直聘页面按技能词频给岗位打分，采集 JD 一键导出 CSV，交给 analyze_jd.py 统计
// @match        https://www.zhipin.com/*
// @match        https://m.zhipin.com/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.top !== window.self) return;

  const STORAGE_KEY = 'jdr_records_v1';
  const HIGH_ONLY_KEY = 'jdr_high_only_v1';

  // 技能权重：与 analyze_jd.py 的 SKILL_RULES 对齐，Top10 权重最高
  const SKILLS = [
    { name: 'SQL', weight: 12, re: /\bSQL\b|结构化查询/i },
    { name: '报表 / 看板 / 可视化', weight: 8, re: /可视化|看板|仪表盘|报表|大屏|图表/ },
    { name: 'Python', weight: 8, re: /Python|Pandas|NumPy/i },
    { name: 'Excel', weight: 6, re: /\bExcel\b|数据透视表|VLOOKUP/i },
    { name: '指标体系 / 经营分析', weight: 8, re: /指标体系|指标定义|指标口径|口径|核心指标|经营指标|指标监控|指标拆解|指标分析|经营分析/ },
    { name: '数据清洗', weight: 6, re: /数据清洗|清洗|预处理/ },
    { name: 'BI 工具', weight: 6, re: /Power\s*BI|Tableau|帆软|FineBI|FineReport|Superset|Quick\s*BI/i },
    { name: 'MySQL / 关系型数据库', weight: 5, re: /MySQL|PostgreSQL|Oracle|关系型数据库|数据库基础|数据库基本概念/i },
    { name: '分析报告 / 业务分析', weight: 5, re: /分析报告|专项分析|业务分析|专题分析|专题报告|分析结论|归因分析/ },
    { name: '数据仓库 / ETL', weight: 8, re: /数据仓库|数仓|ETL|数据集成|数据加工|宽表|ODS|DWD|ADS/i },
    { name: 'Hive / Spark / Hadoop', weight: 6, re: /Hive|Spark|Hadoop|HDFS|MapReduce/i },
    { name: 'Linux / Shell', weight: 4, re: /Linux|Shell|Bash/i },
    { name: 'Airflow / 调度', weight: 3, re: /Airflow|DolphinScheduler|Azkaban|调度/ },
    { name: '数据建模', weight: 3, re: /维度建模|星型模型|数仓建模|数据建模|数据仓库建模|ER\s*模型/i },
    { name: '用户画像 / 分层', weight: 3, re: /用户画像|标签|分层|RFM|人群/ },
    { name: 'A/B 测试', weight: 3, re: /A\/B|AB\s*测试|AB\s*实验/i },
    { name: '统计学基础', weight: 3, re: /统计学|概率论|假设检验|显著性|实验设计|回归分析/ },
    { name: '数据治理 / 质量', weight: 2, re: /数据治理|数据质量|元数据|数据标准|数据资产|质量稽核/ },
    { name: '埋点 / 采集', weight: 2, re: /埋点|数据采集|日志采集|爬虫/ },
    { name: 'Kafka / Flink', weight: 2, re: /Kafka|Flink|实时计算|实时数仓/i },
    // AI 相关命中词条
    { name: 'AI 项目经验（RAG / Agent）', weight: 5, re: /AI\s*项目|人工智能项目|大模型项目|AIGC\s*项目|AI\s*应用开发|智能体开发|\bRAG\b|检索增强|Agent|智能体|LangChain|向量数据库|微调|Fine-?tun/i },
    { name: 'AI 工具使用（AIGC / Prompt）', weight: 4, re: /AI\s*工具|AIGC|AI\s*辅助|Prompt|提示词|Cursor|Copilot|ChatGPT|DeepSeek|Kimi|豆包|通义|文心|Midjourney/i },
    { name: 'AI 平台 / 竞赛学习', weight: 3, re: /AI\s*平台|大模型平台|机器学习平台|AI\s*开放平台|ModelArts|\bPAI\b|百炼|千帆|Hugging\s*Face|ModelScope|魔搭|Kaggle|天池/i },
    { name: 'Agent / Vibe Coding', weight: 5, re: /\bAgent\b|智能体|Vibe\s*Coding|VibeCoding|AI\s*编程|AI\s*Coding|氛围编程|Claude\s*Code|Codex/i },
  ];

  // 扣分项 + 风险提示
  const PENALTIES = [
    { label: '经验要求：社招 3-5 年，警惕非实习岗', penalty: 25, re: /3-5年|5-10年|三年以上|五年以上/ },
    { label: '经验要求：1-3 年，本科实习慎投', penalty: 12, re: /1-3年|一年以上/ },
    { label: '学历门槛可能偏高（提及硕士/博士）', penalty: 10, re: /硕士|博士|研究生及以上/ },
    { label: '出现收费/培训/押金表述，谨防招聘陷阱', penalty: 20, re: /培训费|押金|贷款|岗前培训|先培训后上岗/ },
  ];

  // 只提示、不扣分
  const NOTES = [
    { label: '实习时长较长（3 个月以上），需谈「寒假全职 + 开学远程延续」', re: /3个月以上|6个月|半年以上|三个月以上|长期实习/ },
  ];

  // ===== 遇到即禁投（ban）的规则 =====
  const BAN_LABELS = {
    cert: '证书要求（除四六级/计算机二级外的其他证书）',
    year: '面向非 2028 届',
    domain: '要求其他专业领域知识（财会/法律/医药等）',
  };

  // 允许保留的证书/非资质类证件：先剔除再检测，避免误伤（允许名称后带括号说明和“证书”字样）
  const ALLOWED_CERT_RE = /(全国)?计算机(等级考试|等级)?\s*[（(]?\s*二级\s*[）)]?(?:\s*[（(][^）)]{0,24}[）)])?\s*(证书|证)?|(大学)?英语?\s*(?:四、?六级|四级|六级)\s*(?:[（(][^）)]{0,24}[）)])?\s*(证书|证)?|CET[-\s]?[46](?:\s*[/、,，]\s*[46])?\s*(?:[（(][^）)]{0,24}[）)])?\s*(证书|证)?|(毕业|学位|学历|学生|身份)\s*证?书?|(获奖|荣誉|竞赛|比赛)\s*证书?|(保证|验证|证明|论证|见证|举证|证实)/g;

  const CERT_BAN_RE = /(资格证|执业证|从业资格|从业证|上岗证|操作证|等级证|持证上岗|证书|驾照|驾驶证|注册会计师|\bCPA\b|CFA|FRM|ACCA|PMP|会计证|法律职业资格|法考|教师资格|教师证|证券从业|基金从业|银行从业|期货从业|执业药师|护士执业|人力资源管理师|心理咨询师|普通话|计算机[三四]级|软考|雅思|托福)|(持有?|具有|具备|取得|拥有|考取|通过|需要|要求)[^，。；\n]{0,10}证(?!明|券|据|实)/;

  function snippetAround(str, index, length) {
    return str.slice(Math.max(0, index - 8), index + length + 8).replace(/\s+/g, ' ').trim();
  }

  // 返回命中的证书片段，未命中返回空字符串
  function certBanDetail(text) {
    const cleaned = String(text || '').replace(ALLOWED_CERT_RE, ' ');
    const m = cleaned.match(CERT_BAN_RE);
    if (!m) return '';
    return snippetAround(cleaned, m.index || 0, m[0].length);
  }

  function certBan(text) {
    return !!certBanDetail(text);
  }

  // 出现“xxxx届”或“xxxx年毕业/应届”：接受 2028 届（含“27届或28届”“2027届及以上/及以后”）就不禁投；只面向非 2028 届才禁投
  function classYearBanDetail(text) {
    const s = String(text || '');
    // 识别届别/毕业年份，并判断后面是否带“及以上/及以后/之后”这类开放区间后缀
    const re = /(\d{2,4})\s*届(?:\s*(及(?:以上|以后|之后)|以后|之后))?|(20\d{2})\s*年\s*(?:(及(?:以后|之后)|以后|之后)|(毕业|应届))/g;
    let m;
    const items = [];
    while ((m = re.exec(s)) !== null) {
      const raw = m[1] || m[3];
      const openEnded = !!(m[2] || m[4]);
      items.push({
        year: raw.length === 2 ? 2000 + Number(raw) : Number(raw),
        text: m[0].replace(/\s+/g, ''),
        openEnded,
      });
    }
    if (!items.length) return '';
    if (items.some((it) => it.year === 2028)) return '';
    // “2027届及以上/及以后”“2026年及以后毕业”这类开放区间包含 2028，不禁投；“2029届及以上”不包含 2028，仍禁投
    if (items.some((it) => it.openEnded && it.year < 2028)) return '';
    return items.map((it) => it.text).join('、');
  }

  function classYearBan(text) {
    return !!classYearBanDetail(text);
  }

  const DOMAIN_NAME = '会计|财会|财务|审计|税务|法律|法学|律师|司法|药物分析|药学|制药|药典|医学|临床|护理|建筑|土木|工程造价|工程管理|机械设计|电气工程|化工|材料化学|食品科学|农学|林学';

  const DOMAIN_TITLE_RE = /审计|会计|财会|财务|税务|法务|律师|法律|药物|药学|制药|药典|医学|临床|护理|建筑|土木|造价|机械设计|电气|化工|材料化学|食品科学|农学|林学/;

  const DOMAIN_BAN_RES = [
    new RegExp('(?:' + DOMAIN_NAME + ')[^，。；\\n]{0,6}专业'),
    // 例如“具备财务、会计或审计相关领域的理论基础”“熟悉药物分析方法与药典”
    new RegExp('(?:' + DOMAIN_NAME + ')[^，。；\\n]{0,10}(?:领域|方向|背景|基础|知识|理论|准则|法规|规范)'),
    new RegExp('(?:熟悉|掌握|了解|具备|有|要求|需要)[^，。；\\n]{0,10}(?:会计准则|会计知识|财务知识|法律知识|法律法规|法条|合同法|税法|药物分析|药物化学|药典|\\bGMP\\b|临床医学|医学知识|建筑规范|工程造价|机械制图|电气原理|化工原理)'),
  ];

  // 返回命中的领域片段，未命中返回空字符串
  function domainBanDetail(text, title) {
    const t = String(title || '');
    if (DOMAIN_TITLE_RE.test(t)) return '岗位名称：' + t;
    // “自动化工作流/工作台”里包含“化工”二字，先替换掉避免误判为化工领域
    const s = String(text || '').replace(/自动化工作[流台具]?/g, '自动化任务');
    for (const re of DOMAIN_BAN_RES) {
      const m = s.match(re);
      if (m) return m[0].replace(/\s+/g, ' ').trim().slice(0, 30);
    }
    return '';
  }

  function domainBan(text, title) {
    return !!domainBanDetail(text, title);
  }

  // 方向只按岗位名称判断，避免正文里出现“数据分析/数据开发”等字样把课程编辑、产品经理误分类
  function detectDirection(title, body) {
    const t = String(title || '');
    if (/数据开发|ETL|数据仓库|数仓|大数据|数据工程|数据管道|数据研发|数据架构/i.test(t)) return '数据开发';
    if (/\bBI\b|商业分析|商业智能|商业数据分析|经营分析/i.test(t)) return 'BI';
    if (/数据分析|数据运营|数据支持|数据专员|数据统计|用户研究|数据实习/.test(t)) return '数据分析';
    if (/数据/.test(t)) return '数据分析';
    if (/AI|人工智能|大模型|智能体|算法|机器学习/i.test(t)) return 'AI';
    return '其他';
  }

  function evaluate(title, body) {
    const text = String(title || '') + '\n' + String(body || '');
    const hits = [];
    let raw = 0;
    for (const s of SKILLS) {
      if (s.re.test(text)) {
        hits.push(s.name);
        raw += s.weight;
      }
    }
    const direction = detectDirection(title, body);
    if (direction !== '其他') raw += 8;

    const warnings = [];
    for (const p of PENALTIES) {
      if (p.re.test(text)) {
        raw -= p.penalty;
        warnings.push(p.label);
      }
    }
    // 非目标岗位只看岗位名称，避免正文“数据标注/客服”等字样误伤后端、算法岗
    if (/数据标注|AI训练师|外呼|电销|电话销售|销售顾问|销售代表|客服专员|电话客服|客服|销售/.test(String(title || ''))) {
      raw -= 30;
      warnings.push('疑似非目标岗位（销售/客服/数据标注等）');
    }
    for (const n of NOTES) {
      if (n.re.test(text)) warnings.push(n.label);
    }

    const banReasons = [];
    const certHit = certBanDetail(text);
    if (certHit) banReasons.push(BAN_LABELS.cert + '（命中：' + certHit + '）');
    const yearHit = classYearBanDetail(text);
    if (yearHit) banReasons.push(BAN_LABELS.year + '（命中：' + yearHit + '）');
    const domainHit = domainBanDetail(text, title);
    if (domainHit) banReasons.push(BAN_LABELS.domain + '（命中：' + domainHit + '）');
    for (const b of banReasons) warnings.unshift('禁投：' + b);

    const banned = banReasons.length > 0;
    const score = banned ? 0 : Math.max(0, Math.min(100, Math.round(raw)));
    const tier = banned ? '禁' : score >= 70 ? '高' : score >= 50 ? '中' : '低';
    return { score, tier, hits, warnings, direction, banned, banReasons };
  }

  function loadRecords() {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  function saveRecords(list) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
      toast('本地存储失败：' + e.message);
    }
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function normalizeText(value) {
    return String(value == null ? '' : value).replace(/\s+/g, '').toLowerCase();
  }

  function hashText(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  // 用「标题 + 公司 + 职责正文」生成岗位指纹：列表页右侧内嵌详情时 URL 不变，也能区分不同岗位
  function makeJobKey(title, company, duty) {
    return 'k:' + hashText([normalizeText(title), normalizeText(company), normalizeText(duty)].join('|'));
  }

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'jdr-toast';
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2400);
  }

  function csvCell(value) {
    const s = String(value == null ? '' : value).replace(/\r?\n/g, ' ').trim();
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function todayStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function downloadCsv(records) {
    if (!records.length) {
      toast('还没有采集记录');
      return;
    }
    const header = ['id', '方向', '岗位名称', '公司类型', '薪资', '出勤要求', '学历要求', '岗位职责', '任职要求', '来源', '数据状态', '匹配分', '命中技能', '风险提示'];
    const rows = records.map((r, i) => [
      'R' + String(i + 1).padStart(2, '0'),
      r.direction || '其他',
      r.title || '',
      r.company || '',
      r.salary || '',
      r.attendance || '',
      r.education || '',
      r.duty || '',
      r.requirement || '',
      r.url || '',
      r.dataStatus || ('真实采集 ' + todayStamp()),
      r.score == null ? '' : r.score,
      (r.hits || []).join('、'),
      (r.warnings || []).join('；'),
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'jd_real_' + todayStamp() + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
    toast('已导出 ' + records.length + ' 条，可直接交给 analyze_jd.py');
  }

  function injectStyle() {
    if (document.getElementById('jdr-style')) return;
    const style = document.createElement('style');
    style.id = 'jdr-style';
    style.textContent = `
      #jdr-panel{position:fixed;right:16px;bottom:16px;width:292px;z-index:2147483000;background:#fff;color:#171717;border:1px solid rgba(23,23,23,.14);border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.14);font:13px/1.5 "PingFang SC","Microsoft YaHei",system-ui,sans-serif;}
      #jdr-panel .jdr-head{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid rgba(23,23,23,.08);font-weight:600;font-size:13px;}
      #jdr-panel .jdr-count{color:#52525b;font-weight:400;font-size:12px;}
      #jdr-panel .jdr-body{padding:10px 12px;max-height:340px;overflow:auto;}
      #jdr-panel .jdr-saved{margin-top:10px;border-top:1px dashed rgba(23,23,23,.12);}
      #jdr-panel .jdr-list{display:flex;flex-direction:column;gap:4px;}
      #jdr-panel .jdr-item{display:flex;align-items:center;gap:6px;padding:5px 6px;border:1px solid rgba(23,23,23,.08);border-radius:8px;background:#fafafa;}
      #jdr-panel .jdr-itemMain{flex:1;min-width:0;}
      #jdr-panel .jdr-itemTitle{font-size:12px;font-weight:600;color:#171717;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      #jdr-panel .jdr-itemMeta{font-size:12px;color:#52525b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      #jdr-panel button.jdr-del{flex:0 0 auto;width:22px;height:22px;padding:0;line-height:18px;border-radius:6px;color:#8c1d14;background:#fff;}
      #jdr-panel .jdr-empty{margin-top:8px;}
      #jdr-panel .jdr-status{color:#52525b;font-size:12px;margin-bottom:6px;}
      #jdr-panel .jdr-scoreline{display:flex;align-items:center;gap:8px;margin:4px 0 8px;}
      #jdr-panel .jdr-score{font-size:24px;font-weight:700;line-height:1;}
      #jdr-panel .jdr-tier{font-size:12px;padding:1px 8px;border-radius:999px;border:1px solid rgba(23,23,23,.14);color:#52525b;}
      #jdr-panel .jdr-tier[data-tier="高"]{color:#004d26;border-color:#0fdc78;background:#e5fff2;}
      #jdr-panel .jdr-tier[data-tier="中"]{color:#8a5a00;border-color:#efaa17;background:#fff7e0;}
      #jdr-panel .jdr-tier[data-tier="低"]{color:#8c1d14;border-color:#e8463a;background:#ffecea;}
      #jdr-panel .jdr-tier[data-tier="禁"]{color:#fff;border-color:#c92a1d;background:#c92a1d;font-weight:600;}
      #jdr-panel .jdr-sub{color:#52525b;font-size:12px;margin:8px 0 4px;}
      #jdr-panel .jdr-chips{display:flex;flex-wrap:wrap;gap:4px;}
      #jdr-panel .jdr-chip{font-size:12px;padding:1px 6px;border-radius:6px;background:#eff0f2;color:#171717;}
      #jdr-panel .jdr-warn{font-size:12px;color:#8c1d14;margin-top:4px;}
      #jdr-panel .jdr-actions{display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(23,23,23,.08);}
      #jdr-panel button{flex:1;padding:6px 8px;border-radius:8px;border:1px solid rgba(23,23,23,.14);background:#f7f7f8;color:#171717;font-size:12px;cursor:pointer;}
      #jdr-panel button:hover{border-color:#0fdc78;}
      #jdr-panel button#jdr-save{background:#0fdc78;color:#004d26;border-color:#0fdc78;font-weight:600;}
      #jdr-panel button#jdr-export{flex:1.4;}
      #jdr-panel button#jdr-clear{flex:0.7;}
      #jdr-panel label.jdr-toggle{display:flex;align-items:center;gap:6px;font-size:12px;color:#52525b;margin-top:8px;cursor:pointer;}
      #jdr-panel .jdr-hint{font-size:12px;color:#52525b;}
      .jdr-badge{position:absolute;top:8px;right:8px;z-index:20;padding:1px 7px;border-radius:999px;font:600 12px/18px "PingFang SC",system-ui,sans-serif;border:1px solid rgba(23,23,23,.14);background:#fff;color:#52525b;pointer-events:none;}
      .jdr-badge[data-tier="高"]{color:#004d26;border-color:#0fdc78;background:#e5fff2;}
      .jdr-badge[data-tier="中"]{color:#8a5a00;border-color:#efaa17;background:#fff7e0;}
      .jdr-badge[data-tier="低"]{color:#8c1d14;border-color:#e8463a;background:#ffecea;}
      .jdr-badge[data-tier="禁"]{color:#fff;border-color:#c92a1d;background:#c92a1d;}
      .jdr-hide{display:none !important;}
      .jdr-toast{position:fixed;left:50%;bottom:80px;transform:translateX(-50%);z-index:2147483001;background:#171717;color:#fff;padding:8px 14px;border-radius:8px;font:13px/1.4 "PingFang SC",system-ui,sans-serif;max-width:70vw;}
    `;
    document.head.appendChild(style);
  }

  function firstText(selectors, root) {
    root = root || document;
    for (const sel of selectors) {
      const el = root.querySelector(sel);
      if (el && el.innerText && el.innerText.trim()) return el.innerText.trim();
    }
    return '';
  }

  function isDetailPage() {
    if (/\/job_detail\//.test(location.pathname) || /\/job_detail/.test(location.href)) return true;
    // 兼容列表页右侧内嵌详情面板
    return !!(document.querySelector('.job-detail-header, .job-detail-box .job-sec-text, #main .job-sec-text'));
  }

  // 找到包含详情正文的最小容器，把标题/公司/薪资限定在详情区域内，避免取到列表第一张卡片的标题
  function findDetailScope() {
    const anchor = document.querySelector('.job-detail-header, .job-detail-box, .job-detail-container, .job-detail-section, .job-sec-text');
    if (!anchor) return document;
    let el = anchor;
    for (let i = 0; i < 6 && el && el !== document.body && el !== document.documentElement; i++) {
      if (el.querySelector && el.querySelector('.job-name, .job-title, h1, [class*="job-name"], [class*="job-title"]')) return el;
      el = el.parentElement;
    }
    return document;
  }

  function getDetailInfo() {
    const scope = findDetailScope();
    return {
      title: firstText(['.job-name', '.job-title', 'h1', '[class*="job-name"]', '[class*="job-title"]'], scope),
      salary: firstText(['.salary', '.job-salary', '[class*="salary"]'], scope),
      company: firstText(['.company-name', '.company-info .name', '.job-detail-company .company-name', '.sider-company .company-name', '.brand-name', '[class*="company-name"]'], scope),
    };
  }

  function resolveJobUrl() {
    const m = location.pathname.match(/\/job_detail\/([A-Za-z0-9_-]+)\.html/);
    if (m) return location.origin + '/job_detail/' + m[1] + '.html';
    const selectors = [
      'li.job-card-wrapper.active a[href*="/job_detail/"]',
      '.job-card-wrapper.active a[href*="/job_detail/"]',
      '.job-card-wrapper.selected a[href*="/job_detail/"]',
      '.job-card-wrapper.cur a[href*="/job_detail/"]',
      '.job-card-wrapper[class*="active"] a[href*="/job_detail/"]',
      '.job-card-wrapper[class*="select"] a[href*="/job_detail/"]',
    ];
    for (const sel of selectors) {
      const a = document.querySelector(sel);
      if (a && a.getAttribute('href')) {
        try {
          return new URL(a.getAttribute('href'), location.origin).href.split('?')[0];
        } catch (e) { /* 忽略非法链接 */ }
      }
    }
    return location.href.split('?')[0];
  }

  // 清洗正文：只保留“职位描述/岗位职责”之后到推荐位/工作地址之前的 JD，去掉页面推荐位的“XX招聘”链接行
  function cleanJdText(raw) {
    let t = String(raw || '').replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n');
    const start = t.search(/职位描述|岗位描述|职位详情|岗位职责|工作职责/);
    if (start > 0) t = t.slice(start);
    const end = t.search(/\n\s*(?:相似职位|相关职位|热门职位|推荐职位|更多职位|猜你喜欢|工作地址|公司信息|工商信息|竞争力分析|公司介绍|其他职位|热门城市|热门企业|附近城市|求职工具|去App|前往App|点击查看地图)/);
    if (end > 20) t = t.slice(0, end);
    t = t.split('\n')
      .filter((line) => !/^[^。；，]{0,16}(?:招聘|直聘|求职)$/.test(line.trim()))
      .join('\n');
    return t.trim();
  }

  function getDetailText() {
    const secs = [...document.querySelectorAll('.job-sec-text, .job-sec .text, .job-detail-section .job-sec-text')]
      .map((el) => (el.innerText || '').trim())
      .filter((t) => t.length > 10);
    if (secs.length) return cleanJdText([...new Set(secs)].join('\n'));
    const candidates = ['#main', '.job-detail-detail', '.job-detail', '.job-detail-container', 'main', 'body'];
    for (const sel of candidates) {
      const el = document.querySelector(sel);
      if (!el || !el.innerText) continue;
      let text = el.innerText.trim();
      // 兜底读取 body 时剔除插件面板，避免把命中标签当成 JD 文本
      const panel = document.getElementById('jdr-panel');
      if (sel === 'body' && panel && panel.innerText) text = text.replace(panel.innerText, '').trim();
      if (text.length > 120) return cleanJdText(text);
    }
    return '';
  }

  function getDetailTags() {
    const nodes = document.querySelectorAll('.job-detail-box .tag-list li, .job-tag-list li, .job-info .text-desc, .text-desc');
    return [...new Set([...nodes].map((el) => (el.innerText || '').trim()).filter(Boolean))];
  }

  function splitJD(raw) {
    const clean = String(raw || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
    const idx = clean.search(/(任职要求|任职资格|职位要求|岗位要求|技能要求|任职条件)/);
    if (idx > 20) {
      return { duty: clean.slice(0, idx).trim(), requirement: clean.slice(idx).trim() };
    }
    return { duty: clean, requirement: '' };
  }

  const state = { isDetail: false, result: null, title: '', raw: '', cardCount: 0 };

  function renderPanel() {
    const panel = document.getElementById('jdr-panel');
    if (!panel) return;
    const records = loadRecords();
    panel.querySelector('.jdr-count').textContent = '已采 ' + records.length + ' 条';
    const status = panel.querySelector('.jdr-status');
    const resultBox = panel.querySelector('.jdr-result');
    const saveBtn = panel.querySelector('#jdr-save');
    const toggle = panel.querySelector('.jdr-toggle');

    if (state.isDetail) {
      toggle.style.display = 'none';
      saveBtn.style.display = '';
      status.textContent = '详情页 · ' + (state.title ? state.title + ' · ' : '') + '采集后自动评分';
      if (state.result) {
        const r = state.result;
        const chips = r.hits.length
          ? r.hits.map((h) => '<span class="jdr-chip">' + h + '</span>').join('')
          : '<span class="jdr-hint">未命中核心技能词</span>';
        const warns = r.warnings.map((w) => '<div class="jdr-warn">注意：' + w + '</div>').join('');
        resultBox.innerHTML =
          '<div class="jdr-status">识别方向：' + r.direction + '</div>' +
          '<div class="jdr-scoreline"><span class="jdr-score">' + r.score + '</span>' +
          '<span class="jdr-tier" data-tier="' + r.tier + '">' + (r.tier === '禁' ? '禁投' : r.tier + '匹配') + '</span></div>' +
          '<div class="jdr-sub">命中技能（' + r.hits.length + '）</div><div class="jdr-chips">' + chips + '</div>' + warns;
      } else {
        resultBox.innerHTML = '<div class="jdr-hint">未读取到 JD 正文，等待页面加载完成或手动刷新页面后重试。</div>';
      }
    } else {
      toggle.style.display = 'flex';
      saveBtn.style.display = 'none';
      status.textContent = '列表页 · 已扫描 ' + state.cardCount + ' 个岗位卡片（分数为列表页粗评）';
      resultBox.innerHTML = '<div class="jdr-hint">打开岗位详情页可看精确评分并采集 JD；勾选下方开关可隐藏「低匹配」卡片。</div>';
    }

    const exportBtn = panel.querySelector('#jdr-export');
    if (exportBtn) exportBtn.textContent = '导出 CSV (' + records.length + ')';
    const savedBox = panel.querySelector('#jdr-saved');
    if (savedBox) {
      if (records.length) {
        const items = records.map((r, i) => {
          const meta = [(r.direction || '其他'), (r.banned ? '禁投' : (r.score == null ? '' : r.score + '分')), (r.company || '')].filter(Boolean).join(' · ');
          return '<div class="jdr-item"><div class="jdr-itemMain">' +
            '<div class="jdr-itemTitle" title="' + escapeHtml(r.title) + '">' + escapeHtml(r.title || '未命名岗位') + '</div>' +
            '<div class="jdr-itemMeta" title="' + escapeHtml(meta) + '">' + escapeHtml(meta) + '</div>' +
            '</div><button type="button" class="jdr-del" data-idx="' + i + '" title="删除这条记录">×</button></div>';
        }).join('');
        savedBox.innerHTML = '<div class="jdr-sub">已存记录（' + records.length + ' 条，保存在本机浏览器，重启不丢）</div><div class="jdr-list">' + items + '</div>';
      } else {
        savedBox.innerHTML = '<div class="jdr-hint jdr-empty">暂无记录：在详情页点「采集当前 JD」，可连续采集多条后一次性导出。</div>';
      }
    }
  }

  function applyHighOnly() {
    const on = localStorage.getItem(HIGH_ONLY_KEY) === '1';
    document.querySelectorAll('.jdr-badge').forEach((badge) => {
      const card = badge.closest('.jdr-card') || badge.parentElement;
      if (!card) return;
      card.classList.toggle('jdr-hide', on && (badge.dataset.tier === '低' || badge.dataset.tier === '禁'));
    });
  }

  function saveCurrent() {
    if (!state.isDetail) {
      toast('请打开岗位详情页再采集');
      return;
    }
    const raw = getDetailText();
    if (!raw || raw.length < 30) {
      toast('未识别到 JD 文本，等页面加载完再试');
      return;
    }
    const info = getDetailInfo();
    const title = info.title || state.title || document.title.replace(/[-_].*$/, '').trim();
    const result = evaluate(title, raw);
    const { duty, requirement } = splitJD(raw);
    const tags = getDetailTags();
    const record = {
      title,
      company: info.company,
      salary: info.salary,
      attendance: tags.filter((t) => /周|个月|天\/周|实习/.test(t)).join(' / '),
      education: tags.filter((t) => /本科|大专|硕士|博士|学历|在校|应届|经验|年/.test(t)).join(' / '),
      duty,
      requirement,
      url: resolveJobUrl(),
      jobKey: makeJobKey(title, info.company, duty),
      direction: result.direction,
      score: result.score,
      hits: result.hits,
      warnings: result.warnings,
      banned: result.banned,
      banReasons: result.banReasons,
      dataStatus: '真实采集 ' + todayStamp(),
    };
    const existing = loadRecords();
    // 按岗位指纹去重，不再用 URL：列表页右侧切换岗位时地址栏不变
    const dup = existing.findIndex((r) => {
      if (r.jobKey) return r.jobKey === record.jobKey;
      // 兼容旧版记录：标题、公司、职责正文完全一致才视为同一岗位
      return normalizeText(r.title) === normalizeText(record.title) &&
        normalizeText(r.company) === normalizeText(record.company) &&
        normalizeText(r.duty) === normalizeText(record.duty);
    });
    if (dup >= 0) existing[dup] = record;
    else existing.push(record);
    saveRecords(existing);
    renderPanel();
    toast((dup >= 0 ? '已更新：' : '已采集：') + (record.banned ? '【禁投】' : '') + record.title);
  }

  function createPanel() {
    if (document.getElementById('jdr-panel')) return;
    const panel = document.createElement('div');
    panel.id = 'jdr-panel';
    panel.innerHTML = [
      '<div class="jdr-head"><span>JD 技能雷达</span><span class="jdr-count">已采 0 条</span></div>',
      '<div class="jdr-body">',
      '  <div class="jdr-status">加载中…</div>',
      '  <div class="jdr-result"></div>',
      '  <label class="jdr-toggle"><input type="checkbox" id="jdr-high-only">仅显示中/高匹配岗位</label>',
      '  <div class="jdr-saved" id="jdr-saved"></div>',
      '</div>',
      '<div class="jdr-actions">',
      '  <button id="jdr-save" type="button">采集当前 JD</button>',
      '  <button id="jdr-export" type="button">导出 CSV (0)</button>',
      '  <button id="jdr-clear" type="button">清空</button>',
      '</div>',
    ].join('');
    document.body.appendChild(panel);

    // 记录列表：事件委托删除单条
    panel.addEventListener('click', (e) => {
      const del = e.target && e.target.closest ? e.target.closest('.jdr-del') : null;
      if (!del) return;
      const idx = Number(del.dataset.idx);
      const list = loadRecords();
      if (idx >= 0 && idx < list.length) {
        const removed = list.splice(idx, 1)[0];
        saveRecords(list);
        renderPanel();
        toast('已删除：' + (removed.title || '记录'));
      }
    });
    panel.querySelector('#jdr-save').addEventListener('click', saveCurrent);
    panel.querySelector('#jdr-export').addEventListener('click', () => downloadCsv(loadRecords()));
    panel.querySelector('#jdr-clear').addEventListener('click', () => {
      const total = loadRecords().length;
      if (!total || confirm('确定清空本地采集的 ' + total + ' 条记录？')) {
        saveRecords([]);
        renderPanel();
        toast('已清空');
      }
    });
    const toggle = panel.querySelector('#jdr-high-only');
    toggle.checked = localStorage.getItem(HIGH_ONLY_KEY) === '1';
    toggle.addEventListener('change', () => {
      localStorage.setItem(HIGH_ONLY_KEY, toggle.checked ? '1' : '0');
      applyHighOnly();
    });
  }

  function getCards() {
    const selectors = [
      'li.job-card-wrapper',
      '.job-card-wrapper',
      '.job-list-box > li',
      '.search-job-result > li',
      '.recommend-job-list > li',
      '.job-list-container li',
    ];
    for (const sel of selectors) {
      const list = [...document.querySelectorAll(sel)].filter((el) => el.innerText && el.innerText.trim().length > 20);
      if (list.length) return list;
    }
    return [];
  }

  function scanList() {
    const cards = getCards();
    state.cardCount = cards.length;
    cards.forEach((card) => {
      if (!card.classList.contains('jdr-card')) card.classList.add('jdr-card');
      if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
      const title = firstText(['.job-name', '.job-title', '.job-card-left .job-name', 'a .job-name', 'h3'], card) || (card.innerText.split('\n')[0] || '');
      const r = evaluate(title, card.innerText || '');
      let badge = card.querySelector('.jdr-badge');
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'jdr-badge';
        card.appendChild(badge);
      }
      const label = r.tier === '禁' ? '禁投' : r.score + ' ' + r.tier;
      const tip = (r.banned ? '禁投：' + r.banReasons.join('；') + '｜' : '') + '匹配分 ' + r.score + '（' + r.tier + '）｜命中：' + (r.hits.join('、') || '无');
      if (badge.textContent !== label) badge.textContent = label;
      if (badge.title !== tip) badge.title = tip;
      if (badge.dataset.tier !== r.tier) badge.dataset.tier = r.tier;
    });
    applyHighOnly();
  }

  function refresh() {
    if (isDetailPage()) {
      state.isDetail = true;
      const info = getDetailInfo();
      const raw = getDetailText();
      state.title = info.title || document.title.replace(/[-_].*$/, '').trim();
      state.raw = raw;
      state.result = raw && raw.length > 20 ? evaluate(state.title, raw) : null;
      state.cardCount = 0;
    } else {
      state.isDetail = false;
      state.result = null;
      state.raw = '';
      state.title = '';
      scanList();
    }
    renderPanel();
  }

  let scanTimer = null;
  let lastHref = location.href;

  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(refresh, 450);
  }

  function boot() {
    injectStyle();
    createPanel();
    scheduleScan();

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        const el = m.target.nodeType === 1 ? m.target : m.target.parentElement;
        if (el && el.closest && el.closest('#jdr-panel, .jdr-badge')) continue;
        scheduleScan();
        break;
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    setInterval(() => {
      if (location.href !== lastHref) {
        lastHref = location.href;
        scheduleScan();
      }
    }, 1200);
    window.addEventListener('popstate', scheduleScan);
    ['pushState', 'replaceState'].forEach((fn) => {
      const orig = history[fn];
      history[fn] = function () {
        const ret = orig.apply(this, arguments);
        setTimeout(scheduleScan, 300);
        return ret;
      };
    });
  }

  if (document.body) boot();
  else window.addEventListener('DOMContentLoaded', boot);
})();
