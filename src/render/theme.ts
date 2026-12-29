/** 冰雪扁平视觉常量（画布与导出一致性的唯一色值来源） */
export const COLORS = {
  canvasBg: '#eef3f8',
  plate: '#ffffff',
  gridLine: 'rgba(100, 116, 139, 0.20)',
  plateBorder: 'rgba(100, 116, 139, 0.35)',
  centerCell: 'rgba(14, 165, 233, 0.14)',
  centerStroke: 'rgba(14, 165, 233, 0.65)',
  maskFill: '#3b82f6',
  maskFillAlpha: 0.18,
  maskStroke: 'rgba(59, 130, 246, 0.55)',
  selection: '#0ea5e9',
  previewOk: 'rgba(16, 185, 129, 0.55)',
  previewBad: 'rgba(239, 68, 68, 0.55)',
  text: '#0f172a',
  textOnDark: '#ffffff',
  footerBg: '#f8fafc',
  footerText: '#64748b',
  /** 导出「色块城镇」样式：围绕熊坑的圈层配色（一环黄 / 二环青 / 三环蓝 / 环外灰） */
  ring1: '#f0be3d',
  ring2: '#3fb3ad',
  ring3: '#4a8fd0',
  ringOuter: '#a6b4bd',
  /** 联盟矿场固定用浅红色块，与圈层色区分 */
  ringMine: '#efa3a3',
} as const

/** 地球加成范围：一至六阶各一色，色相拉开便于区分 */
export const EARTH_RANGE_COLORS = [
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#d946ef',
  '#f43f5e',
  '#f59e0b',
] as const

/** 地球范围填充透明度 */
export const EARTH_RANGE_ALPHA = 0.22

export const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", Arial, sans-serif'
