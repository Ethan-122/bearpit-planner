export default definePageConfig({
  navigationBarTitleText: '熊坑规划工具',
  // 沉浸式：画布延伸到状态栏下方，顶部导航由 TopBar 自绘（需避让微信胶囊）
  navigationStyle: 'custom',
  disableScroll: true,
  // 开启「转发给朋友」「分享到朋友圈」入口（默认关闭，否则右上角菜单看不到）
  enableShareAppMessage: true,
  enableShareTimeline: true,
})
