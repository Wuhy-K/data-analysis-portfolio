module.exports = {
  id: 'shixiseng',
  name: '实习僧',
  matches: ['https://www.shixiseng.com/*'],
  adapter: {
    detailUrlRe: /shixiseng\.com\/intern\/[A-Za-z0-9_-]+/i,
    listUrlRe: /shixiseng\.com\/interns\b/i,
    detailSelectors: {
      title: ['.new_job_name', '.job-name', '.job_title', '[class*="job_name"]', '[class*="job-name"]', 'h1'],
      salary: ['.job_money', '.job-money', '[class*="salary"]'],
      company: ['.com-name', '.com_name', '[class*="company-name"]', '[class*="com-name"]'],
      text: ['.job_detail', '.job-detail', '[class*="job_detail"]', '[class*="job-detail"]', '[class*="job-content"]', '[class*="jobContent"]', '.intern-detail'],
      tags: ['.job_tag', '.tags span', '[class*="tag"] span'],
    },
    cardSelectors: ['.intern-wrap', '.intern-item', '.job-list .item', '.interns .item', '[class*="intern"] [class*="item"]', '[class*="job-card"]'],
    cardTitleSelectors: ['.title', '.job-title', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]'],
  },
};
