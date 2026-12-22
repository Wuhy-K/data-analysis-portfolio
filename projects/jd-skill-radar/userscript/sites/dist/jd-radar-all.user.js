// ==UserScript==
// @name         JD 技能雷达（多站合一）
// @namespace    local.jd-skill-radar.all
// @version      2.0.0
// @description  一个脚本覆盖智联/前程无忧/实习僧/牛客/应届生/58/赶集/长沙人才网/湖南人才网及任意企业官网：技能评分、禁投筛选、批量采集、跨站点保存详情页 HTML 与记录到工作区
// @match        *://*/*
// @run-at       document-idle
// @noframes
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @connect      127.0.0.1
// @connect      localhost
// ==/UserScript==

(function () {
  'use strict';

  // 站点适配器列表（由 build.js 从 adapters/*.js 注入）
  const ADAPTER_LIST = [
  {
    detailUrlRe: /(?:jobs\.51job\.com\/.+?\.html?|we\.51job\.com\/(?:pc\/|m\/)?jobdetail|51job\.com\/.*jobdetail)/i,
    listUrlRe: /51job\.com\/(?:(?:pc|m)\/)?search\b|search\.51job\.com/i,
    detailSelectors: {
      title: [ '.cn h1', 'h1[title]', '.job-title', '[class*="job-title"]', '[class*="jobTitle"]', 'h1' ],
      salary: [ '.cn strong', '[class*="job-salary"]', '[class*="salary"]' ],
      company: [ '.cname a', '.com_msg a', '.cname', '[class*="company-name"]', '[class*="companyName"]' ],
      text: [
        '.bmsg.job_msg',
        '.job_msg',
        '.bmsg',
        '[class*="job-desc"]',
        '[class*="jobDesc"]',
        '[class*="job-description"]',
        '[class*="job-detail"]'
      ],
      tags: [ '.t1 span', '.t2 span', '[class*="tag"] span' ]
    },
    cardSelectors: [
      '.joblist .joblist-item',
      '.joblist-item',
      '.j_joblist .e',
      '[class*="job-item"]',
      '[class*="job-card"]',
      'li[class*="job"]'
    ],
    cardTitleSelectors: [
      '.jname',
      '.joblist-item-jobname .jname',
      '.job-name',
      '[class*="job-name"]',
      '[class*="jobName"]',
      'h3',
      'a[class*="title"]'
    ],
    cardDataSelectors: [ '[sensorsname="JobShortExposure"]', '[sensorsdata*="jobId"]' ],
    jobUrlTemplate: 'https://jobs.51job.com/all/{jobId}.html',
    id: '51job',
    name: '前程无忧',
    hostRe: /^(?:www\.51job\.com|we\.51job\.com|jobs\.51job\.com|m\.51job\.com|search\.51job\.com)$/i
  },
  {
    detailUrlRe: /:\/\/[^/]*58\.com\/(?:zhaopin|job)\/[^/?#]+\.s?html?/i,
    listUrlRe: /58\.com\/(?:job|zhaopin)\/?(?:\?|#|$)/i,
    detailSelectors: {
      title: [ '.pos-title', '[class*="pos-title"]', '[class*="job-title"]', '[class*="jobTitle"]', 'h1' ],
      salary: [ '.pos-salary', '[class*="pos-salary"]', '[class*="salary"]' ],
      company: [ '.comp-name', '[class*="comp-name"]', '[class*="company-name"]', '[class*="companyName"]' ],
      text: [
        '.pos-desc',
        '.job-description',
        '[class*="job-desc"]',
        '[class*="jobDesc"]',
        '[class*="position-desc"]',
        '[class*="job-intro"]',
        '.des'
      ],
      tags: [ '.pos-tag', '.job-tags span', '[class*="tag"] span' ]
    },
    cardSelectors: [
      '.job_item',
      '[class*="job-item"]',
      '[class*="jobItem"]',
      '.list-item',
      '[class*="job-card"]',
      'li[class*="job"]',
      '[class*="job-list"] li'
    ],
    cardTitleSelectors: [ '.job_name', '.job-name', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]' ],
    id: '58',
    name: '58同城',
    hostRe: /^(?:(?:[^.]+\.)*58\.com)$/i
  },
  {
    detailUrlRe: /changsharcw\.com\/job\d+\.shtml/i,
    listUrlRe: /changsharcw\.com\/(?:job\.shtml|company|sydwzp|zph|news|article)\b/i,
    detailSelectors: {
      title: [ '[class*="job-title"]', '[class*="jobTitle"]', '[class*="job-name"]', '[class*="jobName"]', 'h1' ],
      salary: [ '.job-salary', '[class*="salary"]' ],
      company: [ '.company-name', '[class*="company-name"]', '.comp-name' ],
      text: [
        '.job-desc',
        '.job-detail',
        '.job-intro',
        '.job-requirement',
        '.content-detail',
        '[class*="job-desc"]',
        '[class*="jobDesc"]',
        '[class*="job-content"]',
        '[class*="detail-content"]'
      ],
      tags: [ '.job-tags span', '[class*="tag"] span', '[class*="tag"] a' ]
    },
    cardSelectors: [
      '.job-list li',
      '[class*="job-list"] [class*="item"]',
      '[class*="job-item"]',
      '[class*="job-card"]',
      '.joblist li',
      'li[class*="job"]'
    ],
    cardTitleSelectors: [ '.job-name', '.job-title', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]' ],
    id: 'changsharcw',
    name: '长沙人才网',
    hostRe: /^(?:(?:[^.]+\.)*changsharcw\.com)$/i
  },
  {
    detailUrlRe: /ganji\.com\/zhaopin\/[^/?#]+\.s?html?/i,
    listUrlRe: /ganji\.com\/zhaopin\/?(?:\?|#|$)/i,
    detailSelectors: {
      title: [ '.card-title', '.pos-title', '[class*="job-title"]', '[class*="jobTitle"]', 'h1' ],
      salary: [ '.salary', '[class*="salary"]' ],
      company: [ '.comp-name', '[class*="company-name"]', '[class*="companyName"]' ],
      text: [ '.job-description', '.pos-desc', '.describe', '[class*="job-desc"]', '[class*="jobDesc"]', '[class*="detail"] .content' ],
      tags: [ '.job-tags span', '[class*="tag"] span' ]
    },
    cardSelectors: [ '.job_item', '[class*="job-item"]', '[class*="job-card"]', '[class*="job-list"] li', 'li[class*="job"]' ],
    cardTitleSelectors: [ '.job-name', '.card-title', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]' ],
    id: 'ganji',
    name: '赶集直招',
    hostRe: /^(?:(?:[^.]+\.)*ganji\.com)$/i
  },
  {
    detailSelectors: {
      title: [
        '[class*="job-name"]',
        '[class*="jobName"]',
        '[class*="job-title"]',
        '[class*="jobTitle"]',
        '[class*="position-name"]',
        'h1'
      ],
      salary: [ '.job-salary', '[class*="salary"]' ],
      company: [ '.company-name', '[class*="company-name"]', '.com-name' ],
      text: [
        '.job-desc',
        '.job-detail',
        '.job-intro',
        '.job-requirement',
        '.describe',
        '[class*="job-desc"]',
        '[class*="jobDesc"]',
        '[class*="job-detail"]',
        '[class*="jobDetail"]',
        '[class*="job-content"]'
      ],
      tags: [ '.job-tags span', '[class*="tag"] span', '[class*="tag"] a' ]
    },
    cardSelectors: [
      '.job-list li',
      '[class*="job-list"] li',
      '[class*="job-list"] [class*="item"]',
      '[class*="job-item"]',
      '[class*="job-card"]',
      '[class*="position-item"]',
      '.joblist li',
      'li[class*="job"]'
    ],
    cardTitleSelectors: [ '.job-name', '.job-title', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]' ],
    id: 'hnrcsc',
    name: '湖南人才网',
    hostRe: /^(?:(?:[^.]+\.)*hnrcsc\.com|(?:[^.]+\.)*hnhyrcw\.com)$/i
  },
  {
    detailUrlRe: /nowcoder\.com\/(?:jobs?\/detail|jobs?\/[A-Za-z0-9_-]+\/\d+|job\/\d+|discuss\/\d+|careers\/[^/]+\/\d+|article\/detail\/\d+)/i,
    listUrlRe: /nowcoder\.com\/(?:jobs?\/?(?:\?|#|$)|school(?:\/|\?|#|$)|campus(?:\/|\?|#|$)|discuss\/?(?:\?|#|$))/i,
    detailSelectors: {
      title: [ 'h1.title', '[class*="job-name"]', '[class*="jobName"]', '[class*="job-title"]', '[class*="jobTitle"]', 'h1' ],
      salary: [ '.salary', '[class*="salary"]' ],
      company: [ '.company-card .fs-20', '.company-card .mt-3.mb-1.fs-20', '[class*="company-name"]', '[class*="companyName"]' ],
      text: [
        '.job-detail-word',
        '.job-detail-word .job-detail-infos',
        '[class*="job-detail"]',
        '[class*="jobDetail"]',
        '.nc-post-content',
        '.article-content',
        '[class*="post-content"]',
        '[class*="postContent"]',
        'article'
      ],
      tags: [ '.job-detail-wrap .extra span', '.job-detail-wrap .extra a', '.job-detail-wrap .info span', '[class*="tag"] span' ]
    },
    cardSelectors: [
      '[class*="job-item"]',
      '[class*="jobItem"]',
      '[class*="job-card"]',
      '[class*="jobCard"]',
      '[class*="job-list"] li',
      '[class*="intern"] [class*="item"]',
      '[class*="position"] [class*="item"]'
    ],
    cardTitleSelectors: [ '[class*="job-name"]', '[class*="jobName"]', '[class*="job-title"]', '[class*="title"]', 'h3' ],
    id: 'nowcoder',
    name: '牛客网',
    hostRe: /^(?:www\.nowcoder\.com|m\.nowcoder\.com)$/i
  },
  {
    detailUrlRe: /shixiseng\.com\/intern\/[A-Za-z0-9_-]+/i,
    listUrlRe: /shixiseng\.com\/interns\b/i,
    detailSelectors: {
      title: [ '.new_job_name', '.job-name', '.job_title', '[class*="job_name"]', '[class*="job-name"]', 'h1' ],
      salary: [ '.job_money', '.job-money', '[class*="salary"]' ],
      company: [ '.com-name', '.com_name', '[class*="company-name"]', '[class*="com-name"]' ],
      text: [
        '.job_detail',
        '.job-detail',
        '[class*="job_detail"]',
        '[class*="job-detail"]',
        '[class*="job-content"]',
        '[class*="jobContent"]',
        '.intern-detail'
      ],
      tags: [ '.job_tag', '.tags span', '[class*="tag"] span' ]
    },
    cardSelectors: [
      '.intern-wrap',
      '.intern-item',
      '.job-list .item',
      '.interns .item',
      '[class*="intern"] [class*="item"]',
      '[class*="job-card"]'
    ],
    cardTitleSelectors: [ '.title', '.job-title', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]' ],
    id: 'shixiseng',
    name: '实习僧',
    hostRe: /^(?:www\.shixiseng\.com)$/i
  },
  {
    detailUrlRe: /(?:www|q)\.yingjiesheng\.com\/(?:job|jobs)\/(?!search)[A-Za-z0-9_-]+|yingjiesheng\.com\/job-\d+/i,
    listUrlRe: /(?:q|s)\.yingjiesheng\.com\/jobs?\/search|yingjiesheng\.com\/.*(?:search|list)\b/i,
    detailSelectors: {
      title: [ '.job-name', '.job-title', '.jobTitle', '.jobtitle', '[class*="jobName"]', 'h1' ],
      salary: [ '.job-salary', '.salary', '[class*="salary"]' ],
      company: [ '.company-name', '.companyName', '.job-company', '[class*="company-name"]' ],
      text: [
        '.jobDetail',
        '#jobDetail',
        '.job-detail',
        '[class*="job-detail"]',
        '[class*="jobDetail"]',
        '.job-content',
        '[class*="job-content"]',
        '.article-content',
        '.content-detail',
        'article'
      ],
      tags: [ '.job-tags span', '[class*="tag"] span', '[class*="tag"] a' ]
    },
    cardSelectors: [
      '.job-list li',
      '[class*="job-list"] [class*="item"]',
      '[class*="job-item"]',
      '[class*="jobItem"]',
      '[class*="job-card"]',
      'li[class*="job"]'
    ],
    cardTitleSelectors: [ '.job-name', '.job-title', '[class*="jobName"]', 'h3', 'a[class*="title"]' ],
    id: 'yingjiesheng',
    name: '应届生求职网',
    hostRe: /^(?:www\.yingjiesheng\.com|q\.yingjiesheng\.com|s\.yingjiesheng\.com)$/i
  },
  {
    detailUrlRe: /zhaopin\.com\/(?:jobdetail\/|jobs?\/[A-Za-z0-9_-]+\.htm)/i,
    listUrlRe: /sou\.zhaopin\.com|\/jobs\/?(?:\?|#|$)|\/search\b|\/sou\b/i,
    inlineBatch: true,
    inlineDetailSelectors: [ '.job-detail-modules .job-description__content', '.job-detail-modules .job-description__content-wrap' ],
    jobUrlSelectors: [ '.job-detail-view-more', '.job-detail-modules a[href*="jobdetail"]' ],
    detailSelectors: {
      title: [
        'h1.summary-planes__title',
        '.job-card--active .job-card__title-main',
        '.job-card--active .job-card__title-clamp',
        '[class*="job-title"]',
        '[class*="job-name"]',
        'h1'
      ],
      salary: [ '.summary-planes [class*="salary"]', '.job-summary [class*="salary"]', '.job-card--active .job-card__salary' ],
      company: [ '.company-info__name', '.job-card--active .job-card__company-name', '[class*="company-name"]', '[class*="companyName"]' ],
      text: [
        '.describtion-card__detail-content',
        '.describtion-card__content-wrap',
        '.job-detail-modules .job-description__content',
        '.job-detail-modules .describtion-card__detail-content',
        '.job-description__content',
        '.describtion-card'
      ],
      tags: [ 'ul.summary-planes__info li', '.job-description__tags span', '.job-detail-card__body .job-description__tag' ]
    },
    cardSelectors: [
      '.job-list-panel .job-card',
      '.job-card',
      '.joblist-box__item',
      '[class*="joblist"] [class*="item"]',
      '[class*="job-card"]',
      '[class*="job-item"]',
      '[class*="position-item"]'
    ],
    cardTitleSelectors: [
      '.job-card__title-main',
      '.job-card__title-clamp',
      '.iteminfo__line1__jobname',
      '[class*="job-name"]',
      '[class*="jobName"]',
      'h3',
      'a[class*="title"]'
    ],
    id: 'zhaopin',
    name: '智联招聘',
    hostRe: /^(?:(?:[^.]+\.)*zhaopin\.com|zhaopin\.com)$/i
  },
  { deferBoot: true, detailSelectors: {}, cardSelectors: [], cardTitleSelectors: [], id: 'generic', name: '万能采集', hostRe: null }
];
  const ADAPTER = ADAPTER_LIST.find((a) => a.hostRe && a.hostRe.test(location.hostname)) || ADAPTER_LIST.find((a) => a.id === 'generic');

  const RECORDS_KEY = 'jdr_records_v1_all';
  const HIGH_ONLY_KEY = 'jdr_high_only_v1_' + ADAPTER.id;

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
    new RegExp('(?:' + DOMAIN_NAME + ')[^，。；\\n]{0,10}(?:领域|方向|背景|基础|知识|理论|准则|法规|规范)'),
    new RegExp('(?:熟悉|掌握|了解|具备|有|要求|需要)[^，。；\\n]{0,10}(?:会计准则|会计知识|财务知识|法律知识|法律法规|法条|合同法|税法|药物分析|药物化学|药典|\\bGMP\\b|临床医学|医学知识|建筑规范|工程造价|机械制图|电气原理|化工原理)'),
  ];

  // 返回命中的领域片段，未命中返回空字符串
  function domainBanDetail(text, title) {
    const t = String(title || '');
    if (DOMAIN_TITLE_RE.test(t)) return '岗位名称：' + t;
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
    if (/数据分析|数据运营|数据支持|数据专员|数据统计|用户研究|数据实习|业务分析|运营分析|产品分析|用户分析/.test(t)) return '数据分析';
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

  const AI_SKILL_RE = /^(?:AI|Agent)/i;

  // 入选规则：未触发禁投，且（命中技能 >= 8 项 或 命中 AI 相关词条）
  function selectionOf(result) {
    if (!result) return { selected: false, reason: '未读取到JD' };
    if (result.banned) return { selected: false, reason: '触发禁投' };
    const hits = result.hits || [];
    const n = hits.length;
    const aiHits = hits.filter((h) => AI_SKILL_RE.test(h));
    if (n >= 8) return { selected: true, reason: '命中' + n + '项技能' };
    if (aiHits.length) return { selected: true, reason: '命中AI词条：' + aiHits.join('、') };
    return { selected: false, reason: '仅命中' + n + '项，无AI词条' };
  }

  // ===== 站点通用读取（适配器选择器不命中时自动回退到通用规则） =====
  const GENERIC_TITLE_SEL = ['h1', '[class*="job-name"]', '[class*="jobName"]', '[class*="job-title"]', '[class*="jobTitle"]', '[class*="position-name"]', '[class*="positionName"]', '[class*="post-name"]'];
  const GENERIC_SALARY_SEL = ['[class*="job-salary"]', '[class*="jobSalary"]', '[class*="salary"]', '[class*="Salary"]'];
  const GENERIC_COMPANY_SEL = ['[class*="company-name"]', '[class*="companyName"]', '[class*="com-name"]', '[class*="comName"]', '[class*="corp-name"]', '[class*="comp-name"]'];
  const GENERIC_TEXT_SEL = ['[class*="job-desc"]', '[class*="jobDesc"]', '[class*="job-detail"]', '[class*="jobDetail"]', '[class*="job-description"]', '[class*="jobDescription"]', '[class*="position-desc"]', '[class*="positionDesc"]', '[class*="job-content"]', '[class*="jobContent"]', '[class*="job-intro"]', '[class*="jobIntro"]', '[class*="duty"]', '[class*="requirement"]', 'article', 'main'];
  const GENERIC_TAG_SEL = ['[class*="job-tag"] li', '[class*="jobTag"] li', '[class*="tag-list"] li', '[class*="tagList"] li', '[class*="job-tags"] span', '.job-tag', '[class*="tag"] span'];
  const GENERIC_CARD_SEL = ['[class*="job-card"]', '[class*="jobCard"]', '[class*="job-list"] > li', '[class*="jobList"] > li', '[class*="job-item"]', '[class*="jobItem"]', '[class*="position-item"]', '[class*="positionItem"]', '[class*="intern-item"]', '[class*="internItem"]', '[class*="job-list"] [class*="item"]', 'li[class*="job"]'];

  const JD_START_RE = /职位描述|岗位描述|职位详情|岗位职责|工作职责|工作内容|职位介绍|岗位介绍|实习内容|职责描述|主要职责|岗位说明|任职要求|任职资格|职位要求|岗位要求|技能要求/;
  const JD_END_RE = /\n\s*(?:相似职位|相关职位|热门职位|推荐职位|更多职位|猜你喜欢|为你推荐|相关推荐|热门推荐|看了又看|更多相似|工作地址|上班地址|公司信息|工商信息|公司介绍|企业介绍|其他职位|热门城市|热门企业|附近城市|求职工具|去App|前往App|点击查看地图|投递简历|立即投递|申请职位|分享到|举报|职位发布者|竞争力分析|笔试题目|面试经验|面试短评|安全提示|职能类别|关键字[:：]|登录查看完整内容)/;

  function todayStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  // 跨网站记录存储：优先用油猴 GM 存储（所有站点共用一份），不可用时退回 localStorage
  function gmGet(key) {
    if (typeof GM_getValue === 'function') {
      try {
        const v = GM_getValue(key, null);
        if (v == null) return null;
        return typeof v === 'string' ? v : JSON.stringify(v);
      } catch (e) { /* 回退 localStorage */ }
    }
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }

  function gmSet(key, value) {
    if (typeof GM_setValue === 'function') {
      try {
        GM_setValue(key, value);
        return;
      } catch (e) { /* 回退 localStorage */ }
    }
    try {
      localStorage.setItem(key, value);
    } catch (e) {
      toast('本地存储失败：' + e.message);
    }
  }

  function loadRecords() {
    try {
      const list = JSON.parse(gmGet(RECORDS_KEY) || '[]');
      const records = Array.isArray(list) ? list : [];
      if (records.length) return records;
      // 首次使用合一脚本：把旧版各站点 localStorage 中的记录迁移进统一存储
      const migrated = [];
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k || k === RECORDS_KEY || !/^jdr_records_v1_[a-z0-9]+$/i.test(k)) continue;
          const old = JSON.parse(localStorage.getItem(k) || '[]');
          if (!Array.isArray(old)) continue;
          old.forEach((r) => {
            if (!r || typeof r !== 'object') return;
            if (!r.site) r.site = k.replace('jdr_records_v1_', '');
            migrated.push(r);
          });
        }
      } catch (e) { /* 忽略迁移异常 */ }
      if (migrated.length) {
        saveRecords(migrated);
        return migrated;
      }
      return [];
    } catch (e) {
      return [];
    }
  }

  function saveRecords(list) {
    gmSet(RECORDS_KEY, JSON.stringify(list));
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

  // 用「标题 + 公司 + 职责正文」生成岗位指纹：SPA 切换岗位时 URL 不变，也能区分不同岗位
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

  // ===== 本地保存服务（collector_server.py @ 127.0.0.1:8765） =====
  const BRIDGE_BASE = 'http://127.0.0.1:8765';
  const bridgeState = { checked: false, online: null, lastCheck: 0 };

  function bridgeRequest(method, path, data, cb) {
    const url = BRIDGE_BASE + path;
    const body = data ? JSON.stringify(data) : null;
    if (typeof GM_xmlhttpRequest === 'function') {
      try {
        GM_xmlhttpRequest({
          method: method,
          url: url,
          headers: { 'Content-Type': 'application/json' },
          data: body || undefined,
          timeout: 20000,
          onload: (res) => {
            let parsed = null;
            try { parsed = JSON.parse(res.responseText || '{}'); } catch (e) { parsed = null; }
            if (res.status >= 200 && res.status < 300 && parsed) cb(null, parsed);
            else cb(new Error((parsed && parsed.error) || ('服务返回 ' + res.status)));
          },
          onerror: () => cb(new Error('连接失败：本地保存服务未启动')),
          ontimeout: () => cb(new Error('本地保存服务超时')),
        });
        return;
      } catch (e) { /* 回退到 fetch */ }
    }
    fetch(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: body || undefined })
      .then((r) => r.json().then((j) => ({ ok: r.ok, status: r.status, j: j })))
      .then((x) => {
        if (x.ok && x.j) cb(null, x.j);
        else cb(new Error((x.j && x.j.error) || ('服务返回 ' + x.status)));
      })
      .catch(() => cb(new Error('连接失败：本地保存服务未启动')));
  }

  function updateBridgeLine() {
    const el = document.querySelector('#jdr-panel .jdr-bridge');
    if (!el) return;
    if (bridgeState.online) {
      el.dataset.on = '1';
      el.textContent = '本地保存服务：已连接（127.0.0.1:8765）';
    } else if (bridgeState.checked) {
      el.dataset.on = '0';
      el.textContent = '本地保存服务：未连接（请先运行 collector_server.py）';
    } else {
      el.textContent = '本地保存服务：检测中…';
    }
  }

  function checkBridge(force) {
    const now = Date.now();
    if (!force && bridgeState.checked && now - bridgeState.lastCheck < 15000) {
      updateBridgeLine();
      return;
    }
    bridgeState.lastCheck = now;
    bridgeRequest('GET', '/health', null, (err, res) => {
      bridgeState.checked = true;
      bridgeState.online = !err && !!(res && res.ok);
      updateBridgeLine();
    });
  }

  function csvCell(value) {
    const s = String(value == null ? '' : value).replace(/\r?\n/g, ' ').trim();
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadCsv(records) {
    if (!records.length) {
      toast('还没有采集记录');
      return;
    }
    const header = ['id', '方向', '岗位名称', '公司类型', '薪资', '出勤要求', '学历要求', '岗位职责', '任职要求', '来源', '数据状态', '匹配分', '命中技能', '风险提示', '站点'];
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
      r.siteName || r.site || '',
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'jd_real_all_' + todayStamp() + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
    toast('已导出 ' + records.length + ' 条（' + ADAPTER.name + '），可交给 analyze_jd.py');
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
      #jdr-panel .jdr-bridge{font-size:12px;color:#52525b;margin-bottom:6px;}
      #jdr-panel .jdr-bridge[data-on="1"]{color:#004d26;}
      #jdr-panel .jdr-selection{font-size:12px;margin:4px 0 2px;color:#52525b;}
      #jdr-panel .jdr-selection[data-on="1"]{color:#004d26;font-weight:600;}
      #jdr-panel .jdr-batchline{font-size:12px;color:#8a5a00;margin-top:6px;}
      #jdr-panel .jdr-actions{display:flex;gap:8px;padding:10px 12px;border-top:1px solid rgba(23,23,23,.08);}
      #jdr-panel .jdr-actions--sub{padding-top:0;border-top:none;}
      #jdr-panel button{flex:1;padding:6px 8px;border-radius:8px;border:1px solid rgba(23,23,23,.14);background:#f7f7f8;color:#171717;font-size:12px;cursor:pointer;}
      #jdr-panel button:hover{border-color:#0fdc78;}
      #jdr-panel button:disabled{opacity:.5;cursor:not-allowed;}
      #jdr-panel button#jdr-save,#jdr-panel button#jdr-save-ws,#jdr-panel button#jdr-batch{background:#0fdc78;color:#004d26;border-color:#0fdc78;font-weight:600;}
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
    for (const sel of selectors || []) {
      let el;
      try {
        el = root.querySelector(sel);
      } catch (e) {
        continue;
      }
      if (el && !el.closest('#jdr-panel') && el.innerText && el.innerText.trim()) return el.innerText.trim();
    }
    return '';
  }

  function cleanDocTitle() {
    const raw = String(document.title || '');
    const first = raw.split(/\s*[-_|｜]\s*/)[0] || '';
    const cleaned = first.replace(/(?:招聘|职位|岗位)$/, '').trim();
    return cleaned || first.trim();
  }

  function getDetailInfo() {
    const sel = ADAPTER.detailSelectors || {};
    const title = firstText(sel.title || []) || firstText(GENERIC_TITLE_SEL) || cleanDocTitle();
    let company = firstText(sel.company || []) || firstText(GENERIC_COMPANY_SEL);
    if (!company) {
      const m = String(document.title || '').match(/招聘_([^_\-|｜]+?)(?:招聘|$)/);
      if (m) company = m[1].trim();
    }
    const salary = firstText(sel.salary || []) || firstText(GENERIC_SALARY_SEL);
    return { title, salary, company };
  }

  // 清洗正文：只保留“职位描述/岗位职责”之后到推荐位/工作地址之前的 JD
  function cleanJdText(raw, requireHeading) {
    let t = String(raw || '').replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n');
    const start = t.search(JD_START_RE);
    if (start >= 0) {
      t = t.slice(start);
    } else if (requireHeading) {
      return '';
    } else if (t.length > 5000) {
      return '';
    }
    const offset = Math.min(60, t.length);
    const end = t.slice(offset).search(JD_END_RE);
    if (end > 0) t = t.slice(0, offset + end);
    t = t.split('\n')
      .filter((line) => !/^[^。；，]{0,16}(?:招聘|直聘|求职)$/.test(line.trim()))
      .join('\n');
    return t.trim();
  }

  function getDetailText() {
    const sel = ADAPTER.detailSelectors || {};
    const chunks = [];
    for (const s of sel.text || []) {
      let nodes = [];
      try {
        nodes = [...document.querySelectorAll(s)];
      } catch (e) {
        continue;
      }
      nodes.forEach((el) => {
        if (el.closest('#jdr-panel')) return;
        const t = (el.innerText || '').trim();
        if (t.length >= 20) chunks.push(t);
      });
      if (chunks.length) break;
    }
    if (chunks.length) {
      const joined = cleanJdText([...new Set(chunks)].join('\n'));
      if (joined.length >= 30) return joined;
    }
    let best = '';
    for (const s of GENERIC_TEXT_SEL) {
      let nodes = [];
      try {
        nodes = [...document.querySelectorAll(s)];
      } catch (e) {
        continue;
      }
      for (const el of nodes) {
        if (el.closest('#jdr-panel')) continue;
        const t = (el.innerText || '').trim();
        if (t.length > best.length && t.length <= 30000 && /负责|熟悉|掌握|任职|要求|岗位职责|职位描述|工作内容|优先/.test(t)) best = t;
      }
      if (best.length >= 150) break;
    }
    if (best) {
      const cleaned = cleanJdText(best);
      if (cleaned.length >= 40) return cleaned;
    }
    if (!document.body) return '';
    const panelText = (document.getElementById('jdr-panel') || {}).innerText || '';
    let whole = document.body.innerText || '';
    if (panelText) whole = whole.replace(panelText, ' ');
    return cleanJdText(whole, true);
  }

  function getDetailTags() {
    const sel = ADAPTER.detailSelectors || {};
    const sels = [...(sel.tags || []), ...GENERIC_TAG_SEL];
    const out = [];
    for (const s of sels) {
      let nodes = [];
      try {
        nodes = [...document.querySelectorAll(s)];
      } catch (e) {
        continue;
      }
      nodes.forEach((el) => {
        if (el.closest('#jdr-panel')) return;
        const t = (el.innerText || '').trim();
        if (t && t.length <= 30 && !out.includes(t)) out.push(t);
      });
      if (out.length) break;
    }
    return out.slice(0, 40);
  }

  function findCards() {
    const sels = [...((ADAPTER.cardSelectors) || []), ...GENERIC_CARD_SEL];
    for (const s of sels) {
      let list = [];
      try {
        list = [...document.querySelectorAll(s)];
      } catch (e) {
        continue;
      }
      list = list.filter((el) => {
        if (el.closest('#jdr-panel')) return false;
        if (el.classList && el.classList.contains('jdr-badge')) return false;
        const t = (el.innerText || '').trim();
        return t.length >= 25 && t.length <= 4000;
      });
      list = list.filter((el) => !list.some((other) => other !== el && el.contains(other)));
      if (list.length) return list.slice(0, 80);
    }
    return [];
  }

  // 列表页右侧内嵌详情（如智联左右分栏）：有详情正文时也允许按详情采集
  function hasInlineDetail() {
    const sels = ADAPTER.inlineDetailSelectors || [];
    if (!sels.length) return false;
    return firstText(sels).length >= 30;
  }

  function isDetailPage() {
    const href = location.href;
    if (hasInlineDetail()) return true;
    if (isBatchTarget()) return true;
    if (ADAPTER.detailUrlRe && ADAPTER.detailUrlRe.test(href)) return true;
    if (ADAPTER.listUrlRe && ADAPTER.listUrlRe.test(href)) return false;
    if (findCards().length >= 3) return false;
    const text = getDetailText();
    return text.length >= 100 && JD_START_RE.test(text);
  }

  function resolveJobUrl() {
    if (typeof ADAPTER.resolveJobUrl === 'function') {
      try {
        const u = ADAPTER.resolveJobUrl(location.href);
        if (u) return u;
      } catch (e) { /* 忽略适配器异常 */ }
    }
    for (const sel of ADAPTER.jobUrlSelectors || []) {
      let a;
      try {
        a = document.querySelector(sel);
      } catch (e) {
        continue;
      }
      if (!a) continue;
      const href = a.getAttribute('href') || a.href;
      if (!href) continue;
      try {
        return new URL(href, location.href).href.split('#')[0];
      } catch (e) { /* 忽略非法链接 */ }
    }
    const canon = document.querySelector('link[rel="canonical"]');
    if (canon && canon.href && /^https?:/i.test(canon.href)) return canon.href.split('#')[0];
    return location.href.split('#')[0];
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
    const saveWsBtn = panel.querySelector('#jdr-save-ws');
    const batchBtn = panel.querySelector('#jdr-batch');
    const toggle = panel.querySelector('.jdr-toggle');

    if (state.isDetail) {
      toggle.style.display = 'none';
      saveBtn.style.display = '';
      if (saveWsBtn) saveWsBtn.style.display = '';
      if (batchBtn) {
        const canBatch = hasInlineDetail() && state.cardCount > 0;
        batchBtn.style.display = canBatch ? '' : 'none';
        batchBtn.disabled = !state.cardCount;
        batchBtn.textContent = state.cardCount ? '一键采集本页 (' + state.cardCount + ')' : '一键采集本页';
      }
      status.textContent = '详情页 · ' + (state.title ? state.title + ' · ' : '') + '采集后自动评分';
      if (state.result) {
        const r = state.result;
        const sel = selectionOf(r);
        const chips = r.hits.length
          ? r.hits.map((h) => '<span class="jdr-chip">' + h + '</span>').join('')
          : '<span class="jdr-hint">未命中核心技能词</span>';
        const warns = r.warnings.map((w) => '<div class="jdr-warn">注意：' + w + '</div>').join('');
        resultBox.innerHTML =
          '<div class="jdr-status">识别方向：' + r.direction + '</div>' +
          '<div class="jdr-scoreline"><span class="jdr-score">' + r.score + '</span>' +
          '<span class="jdr-tier" data-tier="' + r.tier + '">' + (r.tier === '禁' ? '禁投' : r.tier + '匹配') + '</span></div>' +
          '<div class="jdr-selection" data-on="' + (sel.selected ? '1' : '0') + '">筛选：' + (sel.selected ? '可选' : '未选') + '（' + escapeHtml(sel.reason) + '）</div>' +
          '<div class="jdr-sub">命中技能（' + r.hits.length + '）</div><div class="jdr-chips">' + chips + '</div>' + warns;
      } else {
        resultBox.innerHTML = '<div class="jdr-hint">未读取到 JD 正文，等待页面加载完成或手动刷新页面后重试。</div>';
      }
    } else {
      toggle.style.display = 'flex';
      saveBtn.style.display = 'none';
      if (saveWsBtn) saveWsBtn.style.display = 'none';
      if (batchBtn) {
        batchBtn.style.display = '';
        batchBtn.disabled = !state.cardCount;
        batchBtn.textContent = state.cardCount ? '一键采集本页 (' + state.cardCount + ')' : '一键采集本页';
      }
      status.textContent = state.cardCount
        ? '列表页 · 已扫描 ' + state.cardCount + ' 个岗位卡片（分数为列表页粗评）'
        : '列表页 · 未识别到岗位卡片，可直接点开岗位详情页采集';
      resultBox.innerHTML = '<div class="jdr-hint">打开岗位详情页可看精确评分并采集 JD；列表页可点「一键采集本页」自动逐个取详情。</div>';
    }

    updateBridgeLine();
    renderBatchLine();

    const exportBtn = panel.querySelector('#jdr-export');
    if (exportBtn) exportBtn.textContent = '导出 CSV (' + records.length + ')';
    const savedBox = panel.querySelector('#jdr-saved');
    if (savedBox) {
      if (records.length) {
        const items = records.map((r, i) => {
          const meta = [(r.siteName || r.site || ''), (r.direction || '其他'), (r.banned ? '禁投' : (r.score == null ? '' : r.score + '分')), (r.selected ? '可选' : ''), (r.company || '')].filter(Boolean).join(' · ');
          return '<div class="jdr-item"><div class="jdr-itemMain">' +
            '<div class="jdr-itemTitle" title="' + escapeHtml(r.title) + '">' + escapeHtml(r.title || '未命名岗位') + '</div>' +
            '<div class="jdr-itemMeta" title="' + escapeHtml(meta) + '">' + escapeHtml(meta) + '</div>' +
            '</div><button type="button" class="jdr-del" data-idx="' + i + '" title="删除这条记录">×</button></div>';
        }).join('');
        savedBox.innerHTML = '<div class="jdr-sub">已存记录（' + records.length + ' 条，保存在本机浏览器，重启不丢）</div><div class="jdr-list">' + items + '</div>';
      } else {
        savedBox.innerHTML = '<div class="jdr-hint jdr-empty">暂无记录：在详情页点「采集当前 JD」；或点「保存到工作区」把原始 HTML 存到本地目录。</div>';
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

  function buildCurrentDetail() {
    const raw = getDetailText();
    if (!raw || raw.length < 30) return null;
    const info = getDetailInfo();
    const title = info.title || state.title || cleanDocTitle();
    const result = evaluate(title, raw);
    const { duty, requirement } = splitJD(raw);
    const tags = getDetailTags();
    const sel = selectionOf(result);
    const record = {
      site: ADAPTER.id,
      siteName: ADAPTER.name,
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
      selected: sel.selected,
      selectedReason: sel.reason,
      dataStatus: '真实采集 ' + todayStamp(),
    };
    return { record: record, result: result, sel: sel, raw: raw };
  }

  function saveCurrent() {
    if (!state.isDetail) {
      toast('请打开岗位详情页再采集');
      return;
    }
    const built = buildCurrentDetail();
    if (!built) {
      toast('未识别到 JD 文本，等页面加载完再试');
      return;
    }
    const record = built.record;
    const existing = loadRecords();
    const dup = existing.findIndex((r) => {
      const sameSite = (r.site || '') === (record.site || '');
      if (!sameSite) return false;
      if (r.jobKey) return r.jobKey === record.jobKey;
      return normalizeText(r.title) === normalizeText(record.title) &&
        normalizeText(r.company) === normalizeText(record.company) &&
        normalizeText(r.duty) === normalizeText(record.duty);
    });
    if (dup >= 0) existing[dup] = record;
    else existing.push(record);
    saveRecords(existing);
    renderPanel();
    toast((dup >= 0 ? '已更新：' : '已采集：') + (record.banned ? '【禁投】' : (built.sel.selected ? '【可选】' : '')) + record.title);
  }

  function snapshotHtml(title) {
    if (ADAPTER.inlineBatch && hasInlineDetail()) {
      const box = document.querySelector('.job-detail-modules') || document.querySelector('.job-detail-modules__detail');
      const inner = box ? box.outerHTML : (document.body ? document.body.innerHTML : '');
      return '<!DOCTYPE html>\n<html lang="zh-CN"><head><meta charset="utf-8"><title>' + escapeHtml(title || '') + ' - ' + escapeHtml(ADAPTER.name) + '</title></head><body>\n' + inner + '\n</body></html>';
    }
    return '<!DOCTYPE html>\n' + (document.documentElement ? document.documentElement.outerHTML : '');
  }

  function postToWorkspace(built, html, cb) {
    const payload = {
      site: ADAPTER.id,
      siteName: ADAPTER.name,
      url: built.record.url,
      jobKey: built.record.jobKey,
      selected: built.sel.selected,
      selectedReason: built.sel.reason,
      record: built.record,
      html: html,
    };
    bridgeRequest('POST', '/save', payload, (err, res) => {
      if (!err) {
        bridgeState.checked = true;
        bridgeState.online = true;
        bridgeState.lastCheck = Date.now();
        updateBridgeLine();
      }
      cb(err, res);
    });
  }

  function postToWorkspaceP(built, html) {
    return new Promise((resolve) => {
      postToWorkspace(built, html, (err, res) => resolve(err ? { error: err } : { res: res }));
    });
  }

  function saveToWorkspace() {
    if (!state.isDetail) {
      toast('请打开岗位详情页再保存');
      return;
    }
    const built = buildCurrentDetail();
    if (!built) {
      toast('未识别到 JD 文本，等页面加载完再试');
      return;
    }
    toast('正在保存到工作区…');
    postToWorkspace(built, snapshotHtml(built.record.title), (err, res) => {
      if (err) {
        bridgeState.checked = true;
        bridgeState.online = false;
        bridgeState.lastCheck = Date.now();
        updateBridgeLine();
        toast('保存失败：' + err.message);
        return;
      }
      toast((built.sel.selected ? '【可选】' : '【未选】') + '已存工作区：' + res.htmlPath + '（累计 ' + res.total + ' 条，可选 ' + res.selectedTotal + '）');
    });
  }

  // ===== 批量采集 =====
  const BATCH_KEY = 'jdr_batch_v1_' + ADAPTER.id;
  let batchInlineRunning = false;
  let batchProcessing = false;
  let batchTimer = null;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function loadBatch() {
    try {
      const raw = gmGet(BATCH_KEY);
      if (!raw) return null;
      const q = JSON.parse(raw);
      return q && Array.isArray(q.items) ? q : null;
    } catch (e) {
      return null;
    }
  }

  function saveBatch(q) {
    // 用 GM 共享存储：父页与批量标签页即使在不同子域（如 we.51job.com -> jobs.51job.com）也能读到同一队列
    const raw = JSON.stringify(q);
    gmSet(BATCH_KEY, raw);
    // 额外镜像一份到当前页 localStorage，方便出问题时在控制台诊断
    try {
      localStorage.setItem(BATCH_KEY, raw);
    } catch (e) { /* 忽略 */ }
  }

  function normUrl(u) {
    try {
      const x = new URL(u, location.href);
      x.hash = '';
      ['srccode', 'data_identity', 'pcm', 'from', 'source', 'refcode', 'preactionid'].forEach((k) => x.searchParams.delete(k));
      return x.href.replace(/\/+$/, '');
    } catch (e) {
      return String(u || '');
    }
  }

  function extractJobIds(u) {
    const ids = [];
    try {
      const x = new URL(u, location.href);
      ['jobId', 'jobid', 'job_id', 'positionId', 'positionid', 'id'].forEach((k) => {
        const v = x.searchParams.get(k);
        if (v && /^\d{5,}$/.test(v)) ids.push(v);
      });
      x.pathname.split('/').filter(Boolean).forEach((seg) => {
        const clean = seg.replace(/\.[a-z0-9]+$/i, '');
        if (/^\d{5,}$/.test(clean)) ids.push(clean);
        else if (/^[A-Za-z0-9_-]{12,}$/.test(clean) && /\d/.test(clean)) ids.push(clean);
      });
    } catch (e) { /* 忽略 */ }
    return ids;
  }

  function sameJobUrl(a, b) {
    if (normUrl(a) === normUrl(b)) return true;
    // 列表页与详情页可能在不同子域，或被重定向成另一种 URL 形式：用岗位 ID 兜底匹配
    const ia = extractJobIds(a);
    const ib = extractJobIds(b);
    if (ia.length && ib.length) {
      if (ia.some((id) => ib.indexOf(id) >= 0)) return true;
      if (/^\d+$/.test(ia[0]) && /^\d+$/.test(ib[0])) return false;
    }
    try {
      const ua = new URL(a, location.href);
      const ub = new URL(b, location.href);
      if (ua.host !== ub.host) return false;
      if (ua.pathname.replace(/\/+$/, '') !== ub.pathname.replace(/\/+$/, '')) return false;
      const seg = ua.pathname.split('/').filter(Boolean).pop() || '';
      const uniqueSeg = /\d{5,}|[A-Za-z0-9_-]{12,}/.test(seg) && !/^(detail|details|jobs?|search)$/i.test(seg);
      if (uniqueSeg) return true;
      const pj = (u) => u.searchParams.get('jobId') || u.searchParams.get('jobid') || u.searchParams.get('job_id') || u.searchParams.get('id') || '';
      if (pj(ua) || pj(ub)) return pj(ua) === pj(ub);
      return normUrl(a) === normUrl(b);
    } catch (e) {
      return false;
    }
  }

  function getCardLinks() {
    const cards = findCards();
    const out = [];
    const seen = new Set();
    const detailRe = /jobdetail|\/job\/|\/jobs\/|\/intern\/|\/zhaopin\/|\/detail|\/position|\/job-|career|\/\d{6,}\.(?:html?|shtml)|campus\/[A-Za-z0-9_-]+/i;
    const companyRe = /companydetail|\/company\/|\/all\/co[A-Za-z0-9]{8,}\.html|co[A-Za-z0-9]{10,}\.html/i;
    for (const card of cards) {
      const title = cardTitleOf(card);
      const links = [...card.querySelectorAll('a[href]')];
      let href = '';
      for (const a of links) {
        const raw = a.getAttribute('href') || '';
        if (!raw || /^(javascript:|#|mailto:|tel:)/i.test(raw)) continue;
        if (companyRe.test(raw)) continue;
        let abs = '';
        try {
          abs = new URL(raw, location.href).href.split('#')[0];
        } catch (e) {
          continue;
        }
        if (abs === location.href.split('#')[0]) continue;
        if (!href || detailRe.test(abs)) href = abs;
        if (detailRe.test(abs)) break;
      }
      // 有些站点（如前程无忧新版列表）卡片没有岗位详情 <a>，只在 sensorsdata 等属性里带 jobId
      if (!href && ADAPTER.cardDataSelectors && ADAPTER.jobUrlTemplate) {
        for (const sel of ADAPTER.cardDataSelectors) {
          let el = null;
          try {
            el = card.matches(sel) ? card : card.querySelector(sel);
          } catch (e) {
            el = null;
          }
          if (!el) continue;
          const rawData = el.getAttribute('sensorsdata') || el.getAttribute('data-sensorsdata') || el.getAttribute('data-json') || '';
          let jobId = '';
          if (rawData) {
            try {
              const data = JSON.parse(rawData);
              jobId = data.jobId || data.jobid || data.positionId || data.positionid || data.id || '';
            } catch (e) {
              const mm = rawData.match(/jobId["']?\s*[:=]\s*["']?(\d+)/i);
              if (mm) jobId = mm[1];
            }
          }
          if (!jobId) jobId = el.getAttribute('data-jobid') || el.getAttribute('data-job-id') || '';
          if (jobId) {
            href = ADAPTER.jobUrlTemplate.replace('{jobId}', encodeURIComponent(String(jobId)));
            break;
          }
        }
      }
      if (!href) continue;
      const key = normUrl(href);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ url: href, title: title });
    }
    return out;
  }

  function renderBatchLine() {
    const el = document.querySelector('#jdr-panel .jdr-batchline');
    if (!el) return;
    const q = loadBatch();
    if (!q) {
      el.style.display = 'none';
      el.textContent = '';
      return;
    }
    el.style.display = '';
    const total = q.items.length;
    const done = q.items.filter((it) => it.status === 'done').length;
    const failed = q.items.filter((it) => it.status === 'failed').length;
    const selected = q.items.filter((it) => it.status === 'done' && it.selected).length;
    const prefix = q.active ? '批量采集中：' : '上次批量：';
    el.textContent = prefix + done + '/' + total + '，可选 ' + selected + '，失败 ' + failed + (q.note ? '（' + q.note + '）' : '');
  }

  function startBatch() {
    const existing = loadBatch();
    if (existing && existing.active) {
      toast('已有批量采集在进行中');
      return;
    }
    const cards = findCards();
    if (!cards.length) {
      toast('当前页未识别到岗位卡片');
      return;
    }
    if (ADAPTER.inlineBatch) {
      startInlineBatch(cards);
      return;
    }
    const links = getCardLinks();
    if (!links.length) {
      toast('卡片里没找到岗位链接，请点开详情页后用「保存到工作区」');
      return;
    }
    const items = links.map((l) => ({ url: l.url, title: l.title, status: 'pending', selected: false }));
    items[0].status = 'doing';
    const q = { active: true, mode: 'tabs', startedAt: Date.now(), updatedAt: Date.now(), note: '', items: items };
    saveBatch(q);
    const win = window.open(items[0].url, 'jdr_batch_tab');
    if (!win) {
      q.active = false;
      q.note = '弹窗被拦截';
      saveBatch(q);
      renderBatchLine();
      toast('新标签页被浏览器拦截：请允许本站弹窗后重试');
      return;
    }
    renderBatchLine();
    toast('已打开批量采集标签页，共 ' + items.length + ' 个岗位；请保持该标签页不要关闭');
  }

  function maybeStartBatchForPage() {
    const q = loadBatch();
    if (!q || !q.active || q.mode !== 'tabs') return;
    const idx = q.items.findIndex((it) => it.status === 'doing' && sameJobUrl(it.url, location.href));
    if (idx < 0) return;
    clearTimeout(batchTimer);
    batchTimer = setTimeout(() => {
      const q2 = loadBatch();
      if (!q2 || !q2.active) return;
      const i2 = q2.items.findIndex((it) => it.status === 'doing' && sameJobUrl(it.url, location.href));
      if (i2 < 0) return;
      q2.items[i2].status = 'failed';
      advanceBatch(q2, i2, '');
    }, 15000);
  }

  function tryBatchSave() {
    const q = loadBatch();
    if (!q || !q.active || q.mode !== 'tabs') return;
    const idx = q.items.findIndex((it) => it.status === 'doing' && sameJobUrl(it.url, location.href));
    if (idx < 0 || batchProcessing) return;
    const built = buildCurrentDetail();
    if (!built || !built.raw || built.raw.length < 30) return;
    batchProcessing = true;
    clearTimeout(batchTimer);
    postToWorkspace(built, snapshotHtml(built.record.title), (err, res) => {
      batchProcessing = false;
      const q2 = loadBatch() || q;
      const i2 = q2.items.findIndex((it) => it.status === 'doing' && sameJobUrl(it.url, location.href));
      const target = i2 >= 0 ? i2 : idx;
      if (err) {
        q2.items[target].status = 'failed';
        q2.active = false;
        q2.note = '保存失败：' + err.message;
        q2.updatedAt = Date.now();
        saveBatch(q2);
        renderBatchLine();
        toast(q2.note);
        return;
      }
      q2.items[target].status = 'done';
      q2.items[target].selected = built.sel.selected;
      q2.items[target].score = built.record.score;
      q2.items[target].title = built.record.title;
      q2.items[target].url = built.record.url;
      advanceBatch(q2, target, '');
    });
  }

  function advanceBatch(q, idx, note) {
    const next = q.items.findIndex((it) => it.status === 'pending');
    q.updatedAt = Date.now();
    if (note) q.note = note;
    if (next >= 0) {
      q.items[next].status = 'doing';
      saveBatch(q);
      renderBatchLine();
      setTimeout(() => {
        location.href = q.items[next].url;
      }, 1200);
    } else {
      q.active = false;
      const done = q.items.filter((it) => it.status === 'done').length;
      const selected = q.items.filter((it) => it.status === 'done' && it.selected).length;
      const failed = q.items.filter((it) => it.status === 'failed').length;
      q.note = '完成 ' + done + '/' + q.items.length + '，可选 ' + selected + '，失败 ' + failed;
      saveBatch(q);
      renderBatchLine();
      toast('批量采集结束：' + q.note);
      setTimeout(() => {
        try { window.close(); } catch (e) { /* 忽略 */ }
      }, 1500);
    }
  }

  async function waitFor(fn, timeout) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        if (fn()) return true;
      } catch (e) { /* 忽略 */ }
      await sleep(350);
    }
    return false;
  }

  async function startInlineBatch(cards) {
    if (batchInlineRunning) return;
    batchInlineRunning = true;
    const items = cards.map((c) => ({ url: '', title: cardTitleOf(c), status: 'pending', selected: false }));
    const q = { active: true, mode: 'inline', startedAt: Date.now(), updatedAt: Date.now(), note: '', items: items };
    saveBatch(q);
    renderBatchLine();
    toast('开始逐个点开本页 ' + items.length + ' 个岗位采集，请保持本页不要切换');
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      item.status = 'doing';
      q.updatedAt = Date.now();
      saveBatch(q);
      renderBatchLine();
      const curCards = findCards();
      const card = curCards[i];
      if (!card) {
        item.status = 'failed';
        saveBatch(q);
        continue;
      }
      const wantTitle = item.title;
      card.click();
      const ready = await waitFor(() => {
        const built = buildCurrentDetail();
        if (!built) return false;
        const t = built.record.title || '';
        const a = normalizeText(t);
        const b = normalizeText(wantTitle);
        return !!a && !!b && (a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0);
      }, 9000);
      await sleep(400);
      const built = buildCurrentDetail();
      if (!ready || !built) {
        item.status = 'failed';
        q.updatedAt = Date.now();
        saveBatch(q);
        renderBatchLine();
        continue;
      }
      item.title = built.record.title || item.title;
      item.url = built.record.url;
      const res = await postToWorkspaceP(built, snapshotHtml(built.record.title));
      if (res.error) {
        item.status = 'failed';
        q.active = false;
        q.note = '保存失败：' + res.error.message;
        q.updatedAt = Date.now();
        saveBatch(q);
        renderBatchLine();
        toast(q.note);
        break;
      }
      item.status = 'done';
      item.selected = built.sel.selected;
      state.isDetail = true;
      state.title = built.record.title;
      state.raw = built.raw;
      state.result = built.result;
      if (hasInlineDetail()) scanList();
      renderPanel();
      q.updatedAt = Date.now();
      saveBatch(q);
      renderBatchLine();
    }
    q.active = false;
    if (!q.note) {
      const done = q.items.filter((it) => it.status === 'done').length;
      const selected = q.items.filter((it) => it.status === 'done' && it.selected).length;
      q.note = '完成 ' + done + '/' + q.items.length + '，可选 ' + selected;
    }
    q.updatedAt = Date.now();
    saveBatch(q);
    renderBatchLine();
    batchInlineRunning = false;
    toast('本页批量结束：' + q.note);
  }

  function createPanel() {
    if (document.getElementById('jdr-panel')) return;
    const panel = document.createElement('div');
    panel.id = 'jdr-panel';
    panel.innerHTML = [
      '<div class="jdr-head"><span>' + escapeHtml(ADAPTER.name) + ' JD雷达</span><span class="jdr-count">已采 0 条</span></div>',
      '<div class="jdr-body">',
      '  <div class="jdr-bridge">本地保存服务：检测中…</div>',
      '  <div class="jdr-status">加载中…</div>',
      '  <div class="jdr-result"></div>',
      '  <div class="jdr-batchline" style="display:none"></div>',
      '  <label class="jdr-toggle"><input type="checkbox" id="jdr-high-only">仅显示中/高匹配岗位</label>',
      '  <div class="jdr-saved" id="jdr-saved"></div>',
      '</div>',
      '<div class="jdr-actions">',
      '  <button id="jdr-save" type="button">采集当前 JD</button>',
      '  <button id="jdr-save-ws" type="button">保存到工作区</button>',
      '</div>',
      '<div class="jdr-actions jdr-actions--sub">',
      '  <button id="jdr-batch" type="button" style="display:none">一键采集本页</button>',
      '  <button id="jdr-export" type="button">导出 CSV (0)</button>',
      '  <button id="jdr-clear" type="button">清空</button>',
      '</div>',
    ].join('');
    document.body.appendChild(panel);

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
    panel.querySelector('#jdr-save-ws').addEventListener('click', saveToWorkspace);
    panel.querySelector('#jdr-batch').addEventListener('click', startBatch);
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

  function cardTitleOf(card) {
    const sels = [...((ADAPTER.cardTitleSelectors) || []), '[class*="job-name"]', '[class*="jobName"]', '[class*="job-title"]', '[class*="jobTitle"]', 'h3', 'a[class*="title"]'];
    const t = firstText(sels, card);
    if (t) return t.split('\n')[0].trim();
    return (card.innerText || '').split('\n')[0].trim();
  }

  function scanList() {
    const cards = findCards();
    state.cardCount = cards.length;
    cards.forEach((card) => {
      if (!card.classList.contains('jdr-card')) card.classList.add('jdr-card');
      if (getComputedStyle(card).position === 'static') card.style.position = 'relative';
      const title = cardTitleOf(card);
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
      state.title = info.title || cleanDocTitle();
      state.raw = raw;
      state.result = raw && raw.length > 20 ? evaluate(state.title, raw) : null;
      if (hasInlineDetail()) {
        scanList();
      } else {
        state.cardCount = 0;
      }
    } else {
      state.isDetail = false;
      state.result = null;
      state.raw = '';
      state.title = '';
      scanList();
    }
    renderPanel();
    if (state.isDetail && state.result) tryBatchSave();
  }

  let scanTimer = null;
  let lastHref = location.href;

  function scheduleScan() {
    clearTimeout(scanTimer);
    scanTimer = setTimeout(refresh, 450);
  }

  function isBatchTarget() {
    const q = loadBatch();
    if (!q || !q.active || q.mode !== 'tabs') return false;
    return q.items.some((it) => it.status === 'doing' && sameJobUrl(it.url, location.href));
  }

  function watchBatch() {
    const q = loadBatch();
    if (!q || !q.active) return;
    if (Date.now() - (q.updatedAt || q.startedAt || 0) > 45000) {
      q.active = false;
      q.note = '批量超时或采集标签页已关闭';
      q.updatedAt = Date.now();
      saveBatch(q);
      renderBatchLine();
    }
  }

  function shouldBoot() {
    if (isBatchTarget()) return true;
    if (!ADAPTER.deferBoot) return true;
    const href = location.href;
    if (ADAPTER.detailUrlRe && ADAPTER.detailUrlRe.test(href)) return true;
    const text = document.body ? (document.body.innerText || '') : '';
    if (text.length < 40) return false;
    if (JD_START_RE.test(text) && /负责|熟悉|掌握|具备|要求|优先|经验|学历/.test(text)) return true;
    if (/招聘|实习|校招|求职|career|recruit|jobs?/i.test((document.title || '') + ' ' + href) && text.length > 300) return true;
    return false;
  }

  function boot() {
    if (window.top !== window.self) return;
    if (document.getElementById('jdr-panel')) return;
    injectStyle();
    createPanel();
    scheduleScan();
    checkBridge(true);
    maybeStartBatchForPage();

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
      checkBridge(false);
      watchBatch();
      renderBatchLine();
    }, 1200);
    window.addEventListener('popstate', scheduleScan);
    try {
      ['pushState', 'replaceState'].forEach((fn) => {
        const orig = history[fn];
        history[fn] = function () {
          const ret = orig.apply(this, arguments);
          setTimeout(scheduleScan, 300);
          return ret;
        };
      });
    } catch (e) { /* 沙箱下无法改写 history 时依赖地址轮询 */ }
  }

  function start() {
    if (window.top !== window.self) return;
    if (shouldBoot()) {
      boot();
      return;
    }
    if (!ADAPTER.deferBoot) return;
    let tries = 0;
    const timer = setInterval(() => {
      if (shouldBoot()) {
        clearInterval(timer);
        boot();
      } else if (++tries >= 15) {
        clearInterval(timer);
      }
    }, 800);
  }

  if (document.body) start();
  else window.addEventListener('DOMContentLoaded', start);

})();
