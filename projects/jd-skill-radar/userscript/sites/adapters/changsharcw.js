module.exports = {
  id: 'changsharcw',
  name: '长沙人才网',
  matches: ['*://*.changsharcw.com/*'],
  adapter: {
    detailUrlRe: /changsharcw\.com\/job\d+\.shtml/i,
    listUrlRe: /changsharcw\.com\/(?:job\.shtml|company|sydwzp|zph|news|article)\b/i,
    detailSelectors: {
      title: ['[class*="job-title"]', '[class*="jobTitle"]', '[class*="job-name"]', '[class*="jobName"]', 'h1'],
      salary: ['.job-salary', '[class*="salary"]'],
      company: ['.company-name', '[class*="company-name"]', '.comp-name'],
      text: ['.job-desc', '.job-detail', '.job-intro', '.job-requirement', '.content-detail', '[class*="job-desc"]', '[class*="jobDesc"]', '[class*="job-content"]', '[class*="detail-content"]'],
      tags: ['.job-tags span', '[class*="tag"] span', '[class*="tag"] a'],
    },
    cardSelectors: ['.job-list li', '[class*="job-list"] [class*="item"]', '[class*="job-item"]', '[class*="job-card"]', '.joblist li', 'li[class*="job"]'],
    cardTitleSelectors: ['.job-name', '.job-title', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]'],
  },
};
