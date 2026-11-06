/**
 * 图片导出：复用 renderScene 重绘「完整网格」方形图 + 底部免责声明
 * 与画布实时渲染同源 → 视觉一致性（F-8）由结构保证，而非靠人工对齐
 */
import Taro from '@tarojs/taro'
import { CELL, Y_SQUEEZE } from '../core/coords'
import { LayoutDoc } from '../core/model'
import { renderScene } from '../render/renderer'
import { getSprite, loadSprites } from '../render/spriteLoader'
import { COLORS, FONT_FAMILY } from '../render/theme'

/** 导出时每格像素（决定整图分辨率，与画布缩放无关） */
export const EXPORT_CELL = 22
const PADDING = 20
const FOOTER_H = 46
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
}

/** 导出尺寸：完整菱形底盘外接矩形（宽度取对角线、高度按宽高比压扁）+ 四周留白 + 底部声明条 */
export function measureExport(gridN: number): ExportSize {
  const span = gridN * EXPORT_CELL * Math.SQRT2
  const sceneW = Math.ceil(span + PADDING * 2)
  const sceneH = Math.ceil(span * Y_SQUEEZE + PADDING * 2)
  return { width: sceneW, height: sceneH + FOOTER_H, sceneW, sceneH }
}

/** 在给定 2d context 上绘制导出图（画布与离屏画布共用） */
export function paintExport(ctx: any, doc: LayoutDoc, size: ExportSize, canvas?: any): void {
  const scale = EXPORT_CELL / CELL
  renderScene(
    ctx,
    { doc, view: { scale, panX: 0, panY: 0 }, selectionId: null, preview: null },
    { w: size.sceneW, h: size.sceneH },
    { interactive: false, sprite: canvas ? getSprite(canvas) : undefined },
  )

  // 底部免责声明条
  ctx.fillStyle = COLORS.footerBg
  ctx.fillRect(0, size.sceneH, size.width, FOOTER_H)
  ctx.fillStyle = COLORS.footerText
  ctx.font = `16px ${FONT_FAMILY}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(DISCLAIMER, size.width / 2, size.sceneH + FOOTER_H / 2)
}

/** 生成导出图：小程序返回临时文件路径，H5 返回 dataURL（便于直接预览核对） */
export async function buildExportImage(doc: LayoutDoc): Promise<ExportImage> {
  const size = measureExport(doc.gridN)

  if (process.env.TARO_ENV === 'weapp') {
    const createOffscreenCanvas = (Taro as any).createOffscreenCanvas
    if (typeof createOffscreenCanvas !== 'function') {
      throw new Error('当前基础库不支持离屏画布，无法导出')
    }
    const canvas: any = createOffscreenCanvas({ type: '2d', width: size.width, height: size.height })
    const ctx = canvas.getContext('2d')
    await loadSprites(canvas)
    paintExport(ctx, doc, size, canvas)
    const res: any = await Taro.canvasToTempFilePath({
      canvas,
      x: 0,
      y: 0,
      width: size.width,
      height: size.height,
      destWidth: size.width * 2,
      destHeight: size.height * 2,
      fileType: 'png',
    } as any)
    return { tempFilePath: res.tempFilePath, width: size.width, height: size.height }
  }

  // H5：同步绘制到 DOM canvas
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建画布上下文')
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
