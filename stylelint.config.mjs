/**
 * 样式检查配置。
 * 在 stylelint-config-standard 基础上关掉几条与小程序环境冲突的规则，
 * 每条都写清原因，避免以后有人以为是漏配。
 *
 * @type {import('stylelint').Config}
 */
export default {
  extends: 'stylelint-config-standard',
  overrides: [
    {
      files: ['**/*.scss'],
      customSyntax: 'postcss-scss',
    },
  ],
  rules: {
    // 小程序用 rpx 作单位，标准 CSS 语法校验不认，会把 20rpx 一律报成「未知值」
    'declaration-property-value-no-unknown': null,
    // #ffffff 与 #fff 等价，不强制缩写，避免为风格偏好制造大量无意义 diff
    'color-hex-length': null,
    // 下面三条都要求现代颜色语法 rgb(0 0 0 / 50%)，
    // 而小程序的 WXSS 在低版本 WebView 上对现代语法支持不稳，项目统一用 rgba() 传统写法
    'color-function-notation': null,
    'color-function-alias-notation': null,
    'alpha-value-notation': null,
    // 未引入 postcss-scss 自定义语法，@use / @forward 会被误判为未知 at-rule
    'at-rule-no-unknown': null,
    // 项目统一用 BEM（block__element--modifier），默认的 kebab-case 规则会误报
    'selector-class-pattern': [
      '^[a-z][a-z0-9-]*(__[a-z0-9-]+)?(--[a-z0-9-]+)?$',
      { message: '类名需使用 BEM 命名，如 block__element--modifier' },
    ],
    // 嵌套 + BEM 场景下该规则大量误报（修饰符块先于基础块声明时必然触发），
    // 实际层叠正确性由「修饰符块内只改颜色等非冲突属性」保证
    'no-descending-specificity': null,
  },
}
