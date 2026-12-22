module.exports = {
  id: 'yingjiesheng',
  name: '应届生求职网',
  matches: ['https://www.yingjiesheng.com/*', 'https://q.yingjiesheng.com/*', 'https://s.yingjiesheng.com/*'],
  adapter: {
    detailUrlRe: /(?:www|q)\.yingjiesheng\.com\/(?:job|jobs)\/(?!search)[A-Za-z0-9_-]+|yingjiesheng\.com\/job-\d+/i,
    listUrlRe: /(?:q|s)\.yingjiesheng\.com\/jobs?\/search|yingjiesheng\.com\/.*(?:search|list)\b/i,
    detailSelectors: {
      title: ['.job-name', '.job-title', '.jobTitle', '.jobtitle', '[class*="jobName"]', 'h1'],
      salary: ['.job-salary', '.salary', '[class*="salary"]'],
      company: ['.company-name', '.companyName', '.job-company', '[class*="company-name"]'],
      text: ['.jobDetail', '#jobDetail', '.job-detail', '[class*="job-detail"]', '[class*="jobDetail"]', '.job-content', '[class*="job-content"]', '.article-content', '.content-detail', 'article'],
      tags: ['.job-tags span', '[class*="tag"] span', '[class*="tag"] a'],
    },
    cardSelectors: ['.job-list li', '[class*="job-list"] [class*="item"]', '[class*="job-item"]', '[class*="jobItem"]', '[class*="job-card"]', 'li[class*="job"]'],
    cardTitleSelectors: ['.job-name', '.job-title', '[class*="jobName"]', 'h3', 'a[class*="title"]'],
  },
};
