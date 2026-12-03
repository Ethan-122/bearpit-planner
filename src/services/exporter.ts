/**
 * 图片导出：复用 renderScene 重绘「内容区」菱形图 + 底部免责声明
 * 与画布实时渲染同源 → 视觉一致性（F-8）由结构保证，而非靠人工对齐
 */
import Taro from '@tarojs/taro'
import { CELL, rotate45 } from '../core/coords'
import { COMP_SPECS, LayoutDoc } from '../core/model'
import { renderScene } from '../render/renderer'
import { getSprite, loadSprites } from '../render/spriteLoader'
import { COLORS, FONT_FAMILY } from '../render/theme'

/** 导出时每格像素（决定整图逻辑分辨率，与画布缩放无关） */
export const EXPORT_CELL = 22
const PADDING = 20
/** 超采样倍数：离屏画布按此倍率绘制，文字与图形在放大查看时仍然锐利 */
const RENDER_SCALE = 3
/** 内容区外扩的格数：1 格刚够容纳熊坑美术图高出的部分，再大就会明显留白 */
const MARGIN_CELLS = 1
/** 导出专用名字字号放大倍数（只影响导出图，屏幕端不变；色块样式自带更大字号，约为 1） */
const NAME_BOOST = 1
export const DISCLAIMER = '玩家自制工具，非官方，数据仅供参考'

export interface ExportImage {
  dataUrl?: string
  tempFilePath?: string
  width: number
  height: number
}

export interface ExportSize {
  width: number
  height: number
  sceneW: number
  sceneH: number
  /** 为了让内容区居中而施加的平移（屏幕像素） */
  panX: number
  panY: number
}

/** 城镇/熊坑/矿场的包围盒，外扩少量留白；旗帜与山水不参与，避免画面被外围组件拉大 */
function contentRange(doc: LayoutDoc) {
  const n = doc.gridN
  let c0 = n
  let r0 = n
  let c1 = 0
  let r1 = 0
  doc.comps.forEach((comp) => {
    if (comp.type !== 'town' && comp.type !== 'pit' && comp.type !== 'mine') return
    const spec = COMP_SPECS[comp.type]
    c0 = Math.min(c0, comp.c)
    r0 = Math.min(r0, comp.r)
    c1 = Math.max(c1, comp.c + spec.w)
    r1 = Math.max(r1, comp.r + spec.h)
  })
  if (c1 <= c0 || r1 <= r0) return { c0: 0, r0: 0, c1: n, r1: n }
  // 不钳制到网格内：贴边组件的美术图形会向上超出格子，留白跟着走出去也不会被裁到
  return {
    c0: c0 - MARGIN_CELLS,
    r0: r0 - MARGIN_CELLS,
    c1: c1 + MARGIN_CELLS,
    r1: r1 + MARGIN_CELLS,
  }
}

/**
 * 导出尺寸：只取「有组件的区域」的外接矩形（+留白）+ 底部声明条。
 * 图越小，名字在整图观看时的相对字号越大，这是本次优化的关键。
 */
export function measureExport(doc: LayoutDoc): ExportSize {
  const n = doc.gridN
  const half = (n * CELL) / 2
  const scale = EXPORT_CELL / CELL
  const range = contentRange(doc)
  const corners = [
    rotate45(-half + range.c0 * CELL, -half + range.r0 * CELL),
    rotate45(-half + range.c1 * CELL, -half + range.r0 * CELL),
    rotate45(-half + range.c1 * CELL, -half + range.r1 * CELL),
    rotate45(-half + range.c0 * CELL, -half + range.r1 * CELL),
  ]
  const xs = corners.map((p) => p.x * scale)
  const ys = corners.map((p) => p.y * scale)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const sceneW = Math.ceil(maxX - minX + PADDING * 2)
  const sceneH = Math.ceil(maxY - minY + PADDING * 2)
  return {
    width: sceneW,
    height: sceneH,
    sceneW,
    sceneH,
    panX: -(minX + maxX) / 2,
    panY: -(minY + maxY) / 2,
  }
}

/** 在给定 2d context 上绘制导出图（画布与离屏画布共用） */
export function paintExport(ctx: any, doc: LayoutDoc, size: ExportSize, canvas?: any): void {
  const scale = EXPORT_CELL / CELL
  renderScene(
    ctx,
    { doc, view: { scale, panX: size.panX, panY: size.panY }, selectionId: null, preview: null },
    { w: size.sceneW, h: size.sceneH },
    {
      interactive: false,
      nameBoost: NAME_BOOST,
      // 导出用色块城镇：隐去城镇美术图，按与熊坑的圈层填充颜色，突出名字
      ringBlocks: true,
      sprite: canvas ? getSprite(canvas) : undefined,
    },
  )

  // 免责声明：半透明放在右上角，避开中间的内容区（图片四角为菱形外/无城镇的区域）
  ctx.save()
  ctx.globalAlpha = 0.5
  ctx.fillStyle = COLORS.footerText
  ctx.font = `13px ${FONT_FAMILY}`
  ctx.textAlign = 'right'
  ctx.textBaseline = 'top'
  ctx.fillText(DISCLAIMER, size.width - 14, 12)
  ctx.restore()
}

/** 生成导出图：小程序返回临时文件路径，H5 返回 dataURL（便于直接预览核对） */
export async function buildExportImage(doc: LayoutDoc): Promise<ExportImage> {
  const size = measureExport(doc)
  // 超采样倍数按画布尺寸自适应：大布局适当降低，避免超出画布像素上限
  const maxSide = Math.max(size.width, size.height)
  const pixelRatio = Math.max(1, Math.min(RENDER_SCALE, 3200 / maxSide))
  const pw = Math.round(size.width * pixelRatio)
  const ph = Math.round(size.height * pixelRatio)

  if (process.env.TARO_ENV === 'weapp') {
    const createOffscreenCanvas = (Taro as any).createOffscreenCanvas
    if (typeof createOffscreenCanvas !== 'function') {
      throw new Error('当前基础库不支持离屏画布，无法导出')
    }
    // 直接按超采样尺寸建画布，文字/图形以高分辨率绘制；导出时不再二次拉伸
    const canvas: any = createOffscreenCanvas({ type: '2d', width: pw, height: ph })
    const ctx = canvas.getContext('2d')
    // 先铺满整张位图底色，避免非整数倍率取整后边缘出现透明细线
    ctx.fillStyle = COLORS.canvasBg
    ctx.fillRect(0, 0, pw, ph)
    ctx.scale(pixelRatio, pixelRatio)
    await loadSprites(canvas)
    paintExport(ctx, doc, size, canvas)
    const res: any = await Taro.canvasToTempFilePath({
      canvas,
      x: 0,
      y: 0,
      width: pw,
      height: ph,
      destWidth: pw,
      destHeight: ph,
      fileType: 'png',
    } as any)
    return { tempFilePath: res.tempFilePath, width: size.width, height: size.height }
  }

  // H5：同步绘制到 DOM canvas
  const canvas = document.createElement('canvas')
  canvas.width = pw
  canvas.height = ph
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建画布上下文')
  ctx.fillStyle = COLORS.canvasBg
  ctx.fillRect(0, 0, pw, ph)
  ctx.scale(pixelRatio, pixelRatio)
  await loadSprites(canvas)
  paintExport(ctx, doc, size, canvas)
  return { dataUrl: canvas.toDataURL('image/png'), width: size.width, height: size.height }
}

export interface SaveResult {
  ok: boolean
  message?: string
  /** 因相册权限被拒而失败，调用方可引导用户去设置页开启后重试 */
  denied?: boolean
}

/** 查询相册（保存图片）授权状态 */
async function checkAlbumAuth(): Promise<'granted' | 'denied' | 'unknown'> {
  try {
    const setting: any = await Taro.getSetting()
    const v = setting && setting.authSetting ? setting.authSetting['scope.writePhotosAlbum'] : undefined
    if (v === true) return 'granted'
    if (v === false) return 'denied'
    return 'unknown'
  } catch (e) {
    return 'unknown'
  }
}

/** 打开设置页引导用户开启相册权限；返回开启后是否已授权 */
export async function openAlbumSetting(): Promise<boolean> {
  try {
    const res: any = await Taro.openSetting()
    return !!(res && res.authSetting && res.authSetting['scope.writePhotosAlbum'])
  } catch (e) {
    return false
  }
}

/** 保存到相册（仅小程序端）；返回失败原因供 UI 提示 */
export async function saveToAlbum(image: ExportImage): Promise<SaveResult> {
  if (!image.tempFilePath) return { ok: false, message: '当前环境不支持保存到相册' }
  // 曾被拒绝时系统不会再弹授权框，先拦下来让调用方引导去设置页
  if ((await checkAlbumAuth()) === 'denied') {
    return { ok: false, denied: true, message: '未获得相册权限' }
  }
  try {
    await Taro.saveImageToPhotosAlbum({ filePath: image.tempFilePath })
    return { ok: true }
  } catch (e: any) {
    const msg = String(e && e.errMsg ? e.errMsg : e)
    if (msg.indexOf('auth') >= 0 || msg.indexOf('deny') >= 0) {
      return { ok: false, denied: true, message: '未获得相册权限' }
    }
    return { ok: false, message: '保存失败，请重试' }
  }
}
