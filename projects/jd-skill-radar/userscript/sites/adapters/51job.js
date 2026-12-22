module.exports = {
  id: '51job',
  name: '前程无忧',
  matches: ['https://www.51job.com/*', 'https://we.51job.com/*', 'https://jobs.51job.com/*', 'https://m.51job.com/*', 'https://search.51job.com/*'],
  adapter: {
    detailUrlRe: /(?:jobs\.51job\.com\/.+?\.html?|we\.51job\.com\/(?:pc\/|m\/)?jobdetail|51job\.com\/.*jobdetail)/i,
    listUrlRe: /51job\.com\/(?:(?:pc|m)\/)?search\b|search\.51job\.com/i,
    detailSelectors: {
      title: ['.cn h1', 'h1[title]', '.job-title', '[class*="job-title"]', '[class*="jobTitle"]', 'h1'],
      salary: ['.cn strong', '[class*="job-salary"]', '[class*="salary"]'],
      company: ['.cname a', '.com_msg a', '.cname', '[class*="company-name"]', '[class*="companyName"]'],
      text: ['.bmsg.job_msg', '.job_msg', '.bmsg', '[class*="job-desc"]', '[class*="jobDesc"]', '[class*="job-description"]', '[class*="job-detail"]'],
      tags: ['.t1 span', '.t2 span', '[class*="tag"] span'],
    },
    cardSelectors: ['.joblist .joblist-item', '.joblist-item', '.j_joblist .e', '[class*="job-item"]', '[class*="job-card"]', 'li[class*="job"]'],
    cardTitleSelectors: ['.jname', '.joblist-item-jobname .jname', '.job-name', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]'],
    // 新版前程无忧列表卡片没有岗位链接，只带 sensorsdata={"jobId":...}
    cardDataSelectors: ['[sensorsname="JobShortExposure"]', '[sensorsdata*="jobId"]'],
    jobUrlTemplate: 'https://jobs.51job.com/all/{jobId}.html',
  },
};
