module.exports = {
  id: '58',
  name: '58同城',
  matches: ['*://*.58.com/*'],
  adapter: {
    detailUrlRe: /:\/\/[^/]*58\.com\/(?:zhaopin|job)\/[^/?#]+\.s?html?/i,
    listUrlRe: /58\.com\/(?:job|zhaopin)\/?(?:\?|#|$)/i,
    detailSelectors: {
      title: ['.pos-title', '[class*="pos-title"]', '[class*="job-title"]', '[class*="jobTitle"]', 'h1'],
      salary: ['.pos-salary', '[class*="pos-salary"]', '[class*="salary"]'],
      company: ['.comp-name', '[class*="comp-name"]', '[class*="company-name"]', '[class*="companyName"]'],
      text: ['.pos-desc', '.job-description', '[class*="job-desc"]', '[class*="jobDesc"]', '[class*="position-desc"]', '[class*="job-intro"]', '.des'],
      tags: ['.pos-tag', '.job-tags span', '[class*="tag"] span'],
    },
    cardSelectors: ['.job_item', '[class*="job-item"]', '[class*="jobItem"]', '.list-item', '[class*="job-card"]', 'li[class*="job"]', '[class*="job-list"] li'],
    cardTitleSelectors: ['.job_name', '.job-name', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]'],
  },
};
