module.exports = {
  id: 'generic',
  name: '万能采集',
  matches: ['*://*/*'],
  excludes: [
    '*://*.zhipin.com/*',
    '*://*.zhaopin.com/*',
    '*://*.51job.com/*',
    '*://*.shixiseng.com/*',
    '*://*.nowcoder.com/*',
    '*://*.yingjiesheng.com/*',
    '*://*.58.com/*',
    '*://*.ganji.com/*',
    '*://*.changsharcw.com/*',
    '*://*.hnrcsc.com/*',
    '*://*.hnhyrcw.com/*',
  ],
  adapter: {
    deferBoot: true,
    detailSelectors: {},
    cardSelectors: [],
    cardTitleSelectors: [],
  },
};
