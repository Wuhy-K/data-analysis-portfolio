module.exports = {
  id: 'hnrcsc',
  name: '湖南人才网',
  matches: ['*://*.hnrcsc.com/*', '*://*.hnhyrcw.com/*'],
  adapter: {
    detailSelectors: {
      title: ['[class*="job-name"]', '[class*="jobName"]', '[class*="job-title"]', '[class*="jobTitle"]', '[class*="position-name"]', 'h1'],
      salary: ['.job-salary', '[class*="salary"]'],
      company: ['.company-name', '[class*="company-name"]', '.com-name'],
      text: ['.job-desc', '.job-detail', '.job-intro', '.job-requirement', '.describe', '[class*="job-desc"]', '[class*="jobDesc"]', '[class*="job-detail"]', '[class*="jobDetail"]', '[class*="job-content"]'],
      tags: ['.job-tags span', '[class*="tag"] span', '[class*="tag"] a'],
    },
    cardSelectors: ['.job-list li', '[class*="job-list"] li', '[class*="job-list"] [class*="item"]', '[class*="job-item"]', '[class*="job-card"]', '[class*="position-item"]', '.joblist li', 'li[class*="job"]'],
    cardTitleSelectors: ['.job-name', '.job-title', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]'],
  },
};
