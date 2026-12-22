module.exports = {
  id: 'zhaopin',
  name: '智联招聘',
  matches: ['*://*.zhaopin.com/*', '*://zhaopin.com/*'],
  adapter: {
    detailUrlRe: /zhaopin\.com\/(?:jobdetail\/|jobs?\/[A-Za-z0-9_-]+\.htm)/i,
    listUrlRe: /sou\.zhaopin\.com|\/jobs\/?(?:\?|#|$)|\/search\b|\/sou\b/i,
    inlineBatch: true,
    inlineDetailSelectors: ['.job-detail-modules .job-description__content', '.job-detail-modules .job-description__content-wrap'],
    jobUrlSelectors: ['.job-detail-view-more', '.job-detail-modules a[href*="jobdetail"]'],
    detailSelectors: {
      title: ['h1.summary-planes__title', '.job-card--active .job-card__title-main', '.job-card--active .job-card__title-clamp', '[class*="job-title"]', '[class*="job-name"]', 'h1'],
      salary: ['.summary-planes [class*="salary"]', '.job-summary [class*="salary"]', '.job-card--active .job-card__salary'],
      company: ['.company-info__name', '.job-card--active .job-card__company-name', '[class*="company-name"]', '[class*="companyName"]'],
      text: ['.describtion-card__detail-content', '.describtion-card__content-wrap', '.job-detail-modules .job-description__content', '.job-detail-modules .describtion-card__detail-content', '.job-description__content', '.describtion-card'],
      tags: ['ul.summary-planes__info li', '.job-description__tags span', '.job-detail-card__body .job-description__tag'],
    },
    cardSelectors: ['.job-list-panel .job-card', '.job-card', '.joblist-box__item', '[class*="joblist"] [class*="item"]', '[class*="job-card"]', '[class*="job-item"]', '[class*="position-item"]'],
    cardTitleSelectors: ['.job-card__title-main', '.job-card__title-clamp', '.iteminfo__line1__jobname', '[class*="job-name"]', '[class*="jobName"]', 'h3', 'a[class*="title"]'],
  },
};
