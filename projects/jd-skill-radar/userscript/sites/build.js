// 把 core.js 与全部站点适配器打包成单个 Tampermonkey 脚本（dist/jd-radar-all.user.js）
// 用法：node build.js
const fs = require('fs');
const path = require('path');
const util = require('util');

const root = __dirname;
const core = fs.readFileSync(path.join(root, 'core.js'), 'utf8');
const adapterDir = path.join(root, 'adapters');
const outDir = path.join(root, 'dist');
const outName = 'jd-radar-all.user.js';

fs.mkdirSync(outDir, { recursive: true });

// 把 @match 里的主机名转成正则，运行时按 location.hostname 选适配器
function hostReFromMatches(matches) {
  const parts = [];
  for (const m of matches || []) {
    const host = String(m).replace(/^[a-z*]+:\/\//i, '').split('/')[0];
    if (!host || host === '*') continue;
    let h;
    if (host.indexOf('*.') === 0) {
      h = '(?:[^.]+\\.)*' + host.slice(2).replace(/\./g, '\\.');
    } else {
      h = host.replace(/\./g, '\\.');
    }
    if (parts.indexOf(h) < 0) parts.push(h);
  }
  return parts.length ? new RegExp('^(?:' + parts.join('|') + ')$', 'i') : null;
}

const adapterList = fs.readdirSync(adapterDir)
  .filter((f) => f.endsWith('.js'))
  .sort()
  .map((file) => {
    const cfg = require(path.join(adapterDir, file));
    return Object.assign({}, cfg.adapter, {
      id: cfg.id,
      name: cfg.name,
      hostRe: hostReFromMatches(cfg.matches),
    });
  });

// generic 永远放最后作为兜底
adapterList.sort((a, b) => (a.id === 'generic' ? 1 : 0) - (b.id === 'generic' ? 1 : 0));

const listSrc = util.inspect(adapterList, { depth: null, maxArrayLength: null, breakLength: 140 });

const header = [
  '// ==UserScript==',
  '// @name         JD 技能雷达（多站合一）',
  '// @namespace    local.jd-skill-radar.all',
  '// @version      2.0.0',
  '// @description  一个脚本覆盖智联/前程无忧/实习僧/牛客/应届生/58/赶集/长沙人才网/湖南人才网及任意企业官网：技能评分、禁投筛选、批量采集、跨站点保存详情页 HTML 与记录到工作区',
  '// @match        *://*/*',
  '// @run-at       document-idle',
  '// @noframes',
  '// @grant        GM_xmlhttpRequest',
  '// @grant        GM_getValue',
  '// @grant        GM_setValue',
  '// @connect      127.0.0.1',
  '// @connect      localhost',
  '// ==/UserScript==',
  '',
];

const body = [
  '(function () {',
  "  'use strict';",
  '',
  '  // 站点适配器列表（由 build.js 从 adapters/*.js 注入）',
  '  const ADAPTER_LIST = ' + listSrc + ';',
  '  const ADAPTER = ADAPTER_LIST.find((a) => a.hostRe && a.hostRe.test(location.hostname)) || ADAPTER_LIST.find((a) => a.id === \'generic\');',
  '',
  core,
  '})();',
  '',
].join('\n');

const outFile = path.join(outDir, outName);
fs.writeFileSync(outFile, header.join('\n') + '\n' + body, 'utf8');
console.log('built ' + path.relative(root, outFile) + '  (' + adapterList.map((a) => a.name).join(' / ') + ')');

// 清理旧的单站脚本，避免和合一脚本重复注入
for (const f of fs.readdirSync(outDir)) {
  if (f.endsWith('.user.js') && f !== outName) {
    fs.unlinkSync(path.join(outDir, f));
    console.log('removed old ' + f);
  }
}
