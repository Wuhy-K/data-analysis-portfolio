module.exports = {
  id: 'ganji',
  name: '赶集直招',
  matches: ['*://*.ganji.com/*'],
  adapter: {
    detailUrlRe: /ganji\.com\/zhaopin\/[^/?#]+\.s?html?/i,
    listUrlRe: /ganji\.com\/zhaopin\/?(?:\?|#|$)/i,
    detailSelectors: {
      title: ['.card-title', '.pos-title', '[class*="job-title"]', '[class*="jobTitle"]', 'h1'],
      salary: ['.salary', '[class*="salary"]'],
      company: ['.comp-name', '[class*="company-name"]', '[class*="companyName"]'],
      text: ['.job-description', '.pos-desc', '.describe', '[class*="job-desc"]', '[class*="jobDesc"]', '[class*="detail"] .content'],
      tags: ['.job-tags span', '[class*="tag"] span'],
    },
    cardSelectors: ['.job_item', '[class*="job-item"]', '[class*="job-card"]', '[class*="job-list"] li', 'li[class*="job"]'],
    cardTitleSelectors: ['.job-name', '.card-title', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]'],
  },
};
