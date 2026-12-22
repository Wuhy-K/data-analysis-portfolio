module.exports = {
  id: 'nowcoder',
  name: '牛客网',
  matches: ['https://www.nowcoder.com/*', 'https://m.nowcoder.com/*'],
  adapter: {
    detailUrlRe: /nowcoder\.com\/(?:jobs?\/detail|jobs?\/[A-Za-z0-9_-]+\/\d+|job\/\d+|discuss\/\d+|careers\/[^/]+\/\d+|article\/detail\/\d+)/i,
    listUrlRe: /nowcoder\.com\/(?:jobs?\/?(?:\?|#|$)|school(?:\/|\?|#|$)|campus(?:\/|\?|#|$)|discuss\/?(?:\?|#|$))/i,
    detailSelectors: {
      title: ['h1.title', '[class*="job-name"]', '[class*="jobName"]', '[class*="job-title"]', '[class*="jobTitle"]', 'h1'],
      salary: ['.salary', '[class*="salary"]'],
      company: ['.company-card .fs-20', '.company-card .mt-3.mb-1.fs-20', '[class*="company-name"]', '[class*="companyName"]'],
      text: ['.job-detail-word', '.job-detail-word .job-detail-infos', '[class*="job-detail"]', '[class*="jobDetail"]', '.nc-post-content', '.article-content', '[class*="post-content"]', '[class*="postContent"]', 'article'],
      tags: ['.job-detail-wrap .extra span', '.job-detail-wrap .extra a', '.job-detail-wrap .info span', '[class*="tag"] span'],
    },
    cardSelectors: ['[class*="job-item"]', '[class*="jobItem"]', '[class*="job-card"]', '[class*="jobCard"]', '[class*="job-list"] li', '[class*="intern"] [class*="item"]', '[class*="position"] [class*="item"]'],
    cardTitleSelectors: ['[class*="job-name"]', '[class*="jobName"]', '[class*="job-title"]', '[class*="title"]', 'h3'],
  },
};
