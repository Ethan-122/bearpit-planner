/**
 * 场景渲染 —— 画布实时渲染与图片导出共用同一函数（F-8 一致性的结构保障）
 * 绘制顺序：背景 → 网格底盘 → 势力蒙版 → 网格线 → 中心格 → 组件实体 → 选中/预览 → 图标与名称（水平正向）
 */
import {
  Cell,
  COMP_SPECS,
  CompType,
  EarthTier,
  LayoutDoc,
  SpriteKey,
  displayName,
  earthRadius,
  earthTierLabel,
  isEarth,
  spriteKeyOf,
  typeLabel,
} from '../core/model'
import { maskCellsOfFlag } from '../core/mask'
import { CELL, Size, ViewTransform, Y_SQUEEZE, compCenterWorld, worldToScreen } from '../core/coords'
import { COLORS, EARTH_RANGE_ALPHA, EARTH_RANGE_COLORS, FONT_FAMILY } from './theme'
import { drawEarth, drawIcon } from './sprites'

export interface DragPreview {
  type: CompType
  c: number
  r: number
  valid: boolean
  /** 地球预览时的阶数（决定美术与范围） */
  tier?: EarthTier
}

interface MaskCache {
  cells: Cell[]
  has(c: number, r: number): boolean
  /** 势力范围外轮廓线段（世界坐标，扁平数组 x1,y1,x2,y2…），按 doc 缓存一次即可 */
  edges: number[]
}

let maskCacheDoc: LayoutDoc | null = null
let maskCache: MaskCache | null = null

/**
 * 势力范围按 doc 引用缓存：拖动/缩放时 doc 不变，避免每帧重建 Set 与字符串 key。
 * 用数字下标（c * 128 + r）代替字符串，邻居判断不再产生临时字符串。
 */
function getMaskCache(doc: LayoutDoc): MaskCache {
  if (maskCacheDoc === doc && maskCache) return maskCache
  const seen = new Set<number>()
  const cells: Cell[] = []
  doc.comps.forEach((comp) => {
    if (comp.type !== 'flag') return
    maskCellsOfFlag(comp, doc.gridN).forEach((cell) => {
      const k = cell.c * 128 + cell.r
      if (seen.has(k)) return
      seen.add(k)
      cells.push(cell)
    })
  })
  const has = (c: number, r: number) => seen.has(c * 128 + r)
  // 外轮廓线段在建缓存时算好：拖动/缩放每帧只需画线，不再逐格查邻居
  const edges: number[] = []
  const base = -(doc.gridN * CELL) / 2
  cells.forEach((cell) => {
    const x = base + cell.c * CELL
    const y = base + cell.r * CELL
    if (!has(cell.c, cell.r - 1)) edges.push(x, y, x + CELL, y)
    if (!has(cell.c, cell.r + 1)) edges.push(x, y + CELL, x + CELL, y + CELL)
    if (!has(cell.c - 1, cell.r)) edges.push(x, y, x, y + CELL)
    if (!has(cell.c + 1, cell.r)) edges.push(x + CELL, y, x + CELL, y + CELL)
  })
  maskCacheDoc = doc
  maskCache = { cells, has, edges }
  return maskCache
}

interface EarthRange {
  /** key = c*128+r → 该格生效的最高阶（重叠时高阶覆盖低阶） */
  byTier: Map<EarthTier, Cell[]>
}

let earthRangeDoc: LayoutDoc | null = null
let earthRangeCache: EarthRange | null = null

/** 按 doc 引用缓存地球范围，逐格取最高阶，保证重叠区只有一种颜色、不能同时吃多份加成 */
function getEarthRange(doc: LayoutDoc): EarthRange {
  if (earthRangeDoc === doc && earthRangeCache) return earthRangeCache
  const owners = new Map<number, EarthTier>()
  doc.comps.forEach((comp) => {
    if (!isEarth(comp) || comp.earthTier == null) return
    const tier = comp.earthTier
    const rad = earthRadius(tier)
    const spec = COMP_SPECS.town
    const c0 = Math.max(0, comp.c - rad)
    const r0 = Math.max(0, comp.r - rad)
    const c1 = Math.min(doc.gridN - 1, comp.c + spec.w - 1 + rad)
    const r1 = Math.min(doc.gridN - 1, comp.r + spec.h - 1 + rad)
    for (let c = c0; c <= c1; c++) {
      for (let r = r0; r <= r1; r++) {
        const k = c * 128 + r
        const prev = owners.get(k)
        if (prev === undefined || tier > prev) owners.set(k, tier)
      }
    }
  })
  const byTier = new Map<EarthTier, Cell[]>()
  owners.forEach((tier, k) => {
    const cell = { c: Math.floor(k / 128), r: k % 128 }
    const list = byTier.get(tier)
    if (list) list.push(cell)
    else byTier.set(tier, [cell])
  })
  earthRangeDoc = doc
  earthRangeCache = { byTier }
  return earthRangeCache
}

/** 单个地球自身的范围格（选中模式只看它自己，不受其他高阶抢占） */
function cellsOfEarth(comp: { c: number; r: number; earthTier?: EarthTier }, gridN: number): Cell[] {
  if (comp.earthTier == null) return []
  const rad = earthRadius(comp.earthTier)
  const spec = COMP_SPECS.town
  const cells: Cell[] = []
  const c0 = Math.max(0, comp.c - rad)
  const r0 = Math.max(0, comp.r - rad)
  const c1 = Math.min(gridN - 1, comp.c + spec.w - 1 + rad)
  const r1 = Math.min(gridN - 1, comp.r + spec.h - 1 + rad)
  for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) cells.push({ c, r })
  return cells
}

function drawEarthRanges(ctx: any, doc: LayoutDoc, scene: Scene, half: number): void {
  const mode = doc.earthRangeMode
  if (mode === 'hidden') return
  ctx.save()
  ctx.beginPath()
  ctx.rect(-half, -half, doc.gridN * CELL, doc.gridN * CELL)
  ctx.clip()
  ctx.globalAlpha = EARTH_RANGE_ALPHA
  const paint = (tier: EarthTier, cells: Cell[]) => {
    ctx.fillStyle = EARTH_RANGE_COLORS[tier - 1]
    cells.forEach((cell) => ctx.fillRect(-half + cell.c * CELL, -half + cell.r * CELL, CELL, CELL))
  }
  if (mode === 'selected') {
    const sel = doc.comps.find((c) => c.id === scene.selectionId)
    if (sel && isEarth(sel) && sel.earthTier != null) {
      paint(sel.earthTier, cellsOfEarth(sel, doc.gridN))
    }
  } else {
    getEarthRange(doc).byTier.forEach((cells, tier) => paint(tier, cells))
  }
  ctx.restore()
}

export interface Scene {
  doc: LayoutDoc
  view: ViewTransform
  selectionId?: string | null
  preview?: DragPreview | null
  /** 点空格子时的目标格高亮（与气泡同格） */
  focusCell?: Cell | null
}

export interface RenderOptions {
  /** false 时跳过选中框与拖拽预览（导出用） */
  interactive?: boolean
  /** 拖动/缩放过程中的降级绘制：跳过城镇名文字，松手后再补全 */
  simplified?: boolean
  /** 取组件美术图片；未就绪时返回 null，退回矢量图标 */
  sprite?: (key: SpriteKey) => any
  /** 城镇名字号放大倍数（导出时用，1 = 与屏幕一致） */
  nameBoost?: number
  /** 导出用「色块城镇」：城镇不再贴美术图，改为按与熊坑的距离填充圈层色，名字居中突出 */
  ringBlocks?: boolean
}

/**
 * 圈层：按「相邻扩散」分层（类似观察一圈圈围住熊坑的城镇）。
 * 两块组件之间最多隔 1 格即视为相邻；从熊坑出发逐层外扩：
 * 围着熊坑的一圈 = 一环，贴着一环 = 二环，依此类推。
 */

/** 圈层 → 填充色 */
function ringColor(level: number): string {
  if (level <= 1) return COLORS.ring1
  if (level === 2) return COLORS.ring2
  if (level === 3) return COLORS.ring3
  return COLORS.ringOuter
}

/** 从熊坑开始 BFS：逐层外扩，得到每个城镇所在的圈层 */
function buildRingLevels(doc: LayoutDoc): Map<string, number> {
  const levels = new Map<string, number>()
  const pit = doc.comps.find((c) => c.type === 'pit')
  if (!pit) return levels
  const towns = doc.comps.filter((c) => c.type === 'town')
  // 相邻判定放宽 1 格：熊坑是 3×3、城镇是 2×2，奇偶错位下严格相接只能贴住 5 块，
  // 隔 1 格仍算「围着同一圈」才符合肉眼观察（实测可与玩家认定的 12 个一环完全吻合）
  const touches = (a: { c: number; r: number; type: CompType }, b: { c: number; r: number; type: CompType }) => {
    const sa = COMP_SPECS[a.type]
    const sb = COMP_SPECS[b.type]
    const dc = Math.max(0, b.c - (a.c + sa.w), a.c - (b.c + sb.w))
    const dr = Math.max(0, b.r - (a.r + sa.h), a.r - (b.r + sb.h))
    return dc <= 1 && dr <= 1
  }
  let frontier: { c: number; r: number; type: CompType }[] = [pit]
  let level = 1
  const assigned = new Set<number>()
  // 层数上限只是防御性保护，正常布局 3 层内就全部收敛
  while (frontier.length > 0 && level <= 8) {
    const next: { c: number; r: number; type: CompType }[] = []
    towns.forEach((town, i) => {
      if (assigned.has(i)) return
      if (frontier.some((f) => touches(f, town))) {
        assigned.add(i)
        levels.set(town.id, level)
        next.push(town)
      }
    })
    frontier = next
    level += 1
  }
  return levels
}

/**
 * 组件图片落位规则
 * 网格是正方形旋转 45° 后的菱形。组件素材底面也是菱形，按底面宽度占比反推
 * 图片宽度，使底面中心对准格子中心，底边落在格子前沿附近。
 * SPRITE_BASE_W = 素材底面宽度占图片宽度的比例（逐张量过像素）
 * SPRITE_FILL   = 希望底面宽度占格块宽度的比例（1 = 完全贴合格块宽度）
 */
const SPRITE_BASE_W: Record<CompType, number> = {
  pit: 0.965,
  flag: 0.86,
  town: 0.85,
  mine: 0.95,
  mountain: 0.992,
  water: 0.938,
}
const SPRITE_FILL: Record<CompType, number> = {
  pit: 0.652,
  flag: 0.508,
  town: 0.56,
  mine: 0.63,
  mountain: 1.035,
  water: 1.035,
}
/** 组件在屏幕空间的额外偏移（占所在格块外接宽度的比例）：用于贴合方向的微调 */
const SPRITE_OFFSET: Record<CompType, { x: number; y: number }> = {
  pit: { x: 0.03, y: 0.03 },
  flag: { x: 0, y: 0 },
  town: { x: 0, y: 0 },
  mine: { x: 0, y: 0 },
  mountain: { x: 0, y: 0 },
  water: { x: 0, y: 0 },
}
/** 构图横向压缩：只压宽度、保持高度 → 山/水向内收一点，视觉更紧凑 */
const SPRITE_WIDTH_SCALE: Record<CompType, number> = {
  pit: 1,
  flag: 1,
  town: 1,
  mine: 1,
  mountain: 0.9,
  water: 0.9,
}
/** 组件底面中心相对格块中心的统一下移量（占单格菱形屏幕宽度的比例）。
 *  取 1/6：底面到下两边约 1/3 网格单位。按单格计算（与占格数无关），
 *  这样 3×3 熊坑与 1×1 组件具有相同的贴地深度。 */
const BASE_OFFSET_FRAC = 1 / 6

/** 城镇名称字号系数：[普通, 色块模式] */
const NAME_SIZE_FACTORS = [0.34, 0.46]

/** 地球美术下移系数：[非地球, 地球]，让平台更贴合格子 */
const EARTH_DROP_FACTORS = [0, 0.07]

/** 地球素材缩放：[其他, 一二阶]，一二阶素材占画幅更满，略缩小以与高阶视觉一致 */
const EARTH_KEY_SCALE = [1, 0.9]
export function renderScene(
  ctx: any,
  scene: Scene,
  viewport: Size,
  opts: RenderOptions = {},
): void {
  const interactive = opts.interactive !== false
  const { doc, view } = scene
  const n = doc.gridN
  const half = (n * CELL) / 2

  ctx.save()
  ctx.fillStyle = COLORS.canvasBg
  ctx.fillRect(0, 0, viewport.w, viewport.h)

  ctx.save()
  ctx.translate(viewport.w / 2 + view.panX, viewport.h / 2 + view.panY)
  ctx.scale(view.scale, view.scale)
  // canvas 变换后调用先生效：先 scale(1,K) 再 rotate，才等价于「旋转后压扁屏幕 y」，
  // 格子仍是上下左右四个顶点的菱形，只是水平对角线 : 垂直对角线 = DIAMOND_ASPECT : 1。
  // 反过来写会先压扁世界坐标成矩形再旋转 45°，得到斜置长方形。
  ctx.scale(1, Y_SQUEEZE)
  ctx.rotate(Math.PI / 4)

  // 网格底盘
  ctx.fillStyle = COLORS.plate
  ctx.fillRect(-half, -half, n * CELL, n * CELL)

  // 势力范围（组件图层下方，集合去重 → 重叠不加深）
  if (doc.showMask) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(-half, -half, n * CELL, n * CELL)
    ctx.clip()

    const mask = getMaskCache(doc)
    ctx.fillStyle = COLORS.maskFill
    ctx.globalAlpha = COLORS.maskFillAlpha
    mask.cells.forEach((cell) => {
      ctx.fillRect(-half + cell.c * CELL, -half + cell.r * CELL, CELL, CELL)
    })
    // 总势力范围外轮廓：线段已随缓存预先算好，重叠区内部不会出现线
    ctx.globalAlpha = 1
    ctx.strokeStyle = COLORS.maskStroke
    ctx.lineWidth = 1.5 / view.scale
    ctx.beginPath()
    const edges = mask.edges
    for (let i = 0; i < edges.length; i += 4) {
      ctx.moveTo(edges[i], edges[i + 1])
      ctx.lineTo(edges[i + 2], edges[i + 3])
    }
    ctx.stroke()
    ctx.restore()
  }

  // 地球加成范围：仅编辑画布绘制（导出 interactive=false，不画范围）
  if (interactive) drawEarthRanges(ctx, doc, scene, half)

  // 网格线
  ctx.strokeStyle = COLORS.gridLine
  ctx.lineWidth = 1 / view.scale
  ctx.beginPath()
  for (let i = 0; i <= n; i++) {
    ctx.moveTo(-half + i * CELL, -half)
    ctx.lineTo(-half + i * CELL, half)
    ctx.moveTo(-half, -half + i * CELL)
    ctx.lineTo(half, -half + i * CELL)
  }
  ctx.stroke()

  // 底盘边框
  ctx.strokeStyle = COLORS.plateBorder
  ctx.lineWidth = 2 / view.scale
  ctx.strokeRect(-half, -half, n * CELL, n * CELL)

  // 中心格高亮
  const centerIdx = Math.floor((n - 1) / 2)
  ctx.fillStyle = COLORS.centerCell
  ctx.fillRect(-half + centerIdx * CELL, -half + centerIdx * CELL, CELL, CELL)
  ctx.strokeStyle = COLORS.centerStroke
  ctx.lineWidth = 2 / view.scale
  ctx.strokeRect(-half + centerIdx * CELL, -half + centerIdx * CELL, CELL, CELL)

  // 组件实体不再铺底层色块，由组件美术图片直接呈现（图片为透明背景 PNG）
  // 色块城镇样式：在网格之上铺 2×2 的纯色菱形块，名字随后在屏幕空间绘制
  if (opts.ringBlocks) {
    const levels = buildRingLevels(doc)
    doc.comps.forEach((comp) => {
      if (comp.type !== 'town' && comp.type !== 'mine') return
      const spec = COMP_SPECS[comp.type]
      const x = -half + comp.c * CELL
      const y = -half + comp.r * CELL
      // 城镇按圈层配色，矿场固定浅红
      ctx.fillStyle = comp.type === 'mine' ? COLORS.ringMine : ringColor(levels.get(comp.id) || 99)
      ctx.fillRect(x, y, spec.w * CELL, spec.h * CELL)
      // 白色细边：让相邻色块彼此分开，贴近参考图的卡片感
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)'
      ctx.lineWidth = 2 / view.scale
      ctx.strokeRect(x + 1 / view.scale, y + 1 / view.scale, spec.w * CELL - 2 / view.scale, spec.h * CELL - 2 / view.scale)
    })
  }

  if (interactive) {
    // 点空格子时的目标格高亮（方框 + 浅色填充）
    if (scene.focusCell) {
      const fc = scene.focusCell
      ctx.save()
      ctx.fillStyle = 'rgba(14, 165, 233, 0.18)'
      ctx.fillRect(-half + fc.c * CELL, -half + fc.r * CELL, CELL, CELL)
      ctx.strokeStyle = COLORS.selection
      ctx.lineWidth = 2.5 / view.scale
      ctx.strokeRect(-half + fc.c * CELL + 1, -half + fc.r * CELL + 1, CELL - 2, CELL - 2)
      ctx.restore()
    }

    // 选中高亮
    const selected = doc.comps.find((comp) => comp.id === scene.selectionId)
    if (selected) {
      const spec = COMP_SPECS[selected.type]
      ctx.strokeStyle = COLORS.selection
      ctx.lineWidth = 3 / view.scale
      ctx.strokeRect(
        -half + selected.c * CELL + 1,
        -half + selected.r * CELL + 1,
        spec.w * CELL - 2,
        spec.h * CELL - 2,
      )
    }

    // 拖拽预览
    if (scene.preview) {
      const p = scene.preview
      const spec = COMP_SPECS[p.type]
      ctx.fillStyle = p.valid ? COLORS.previewOk : COLORS.previewBad
      ctx.fillRect(-half + p.c * CELL, -half + p.r * CELL, spec.w * CELL, spec.h * CELL)
    }
  }

  ctx.restore()

  // 组件美术：屏幕空间、水平正向（不随网格旋转）
  // 按屏幕 y 升序绘制（越靠下越后画），避免下方建筑被上方旗帜压住
  const sprite = opts.sprite
  const items = doc.comps.map((comp) => {
    const center = compCenterWorld(comp, n)
    return { comp, pt: worldToScreen(center.x, center.y, view, viewport) }
  })
  items.sort((a, b) => a.pt.y - b.pt.y)
  items.forEach((item) => {
    // 色块样式下不贴城镇/矿场美术图，避免遮住名字
    if (opts.ringBlocks && (item.comp.type === 'town' || item.comp.type === 'mine')) return
    drawCompVisual(ctx, item.comp, COMP_SPECS[item.comp.type], item.pt, view.scale, sprite)
  })

  if (interactive && scene.preview) {
    const p = scene.preview
    const spec = COMP_SPECS[p.type]
    const center = compCenterWorld({ type: p.type, c: p.c, r: p.r }, n)
    const pt = worldToScreen(center.x, center.y, view, viewport)
    ctx.save()
    ctx.globalAlpha = 0.62
    drawCompVisual(ctx, { type: p.type, earthTier: p.tier }, spec, pt, view.scale, sprite)
    ctx.restore()
  }

  // 城镇名称：所有组件之后单独一遍，保证在任何图形之上（气泡允许遮挡建筑）
  // 拖动/缩放过程中跳过文字排版，松手后由调用方补一次完整绘制
  if (!opts.simplified) {
    items.forEach((item) => {
      const isMine = opts.ringBlocks && item.comp.type === 'mine'
      if (item.comp.type !== 'town' && !isMine) return
      // 画布上的地球：默认空名字时不画「未命名」底板，只保留等级角标
      const earth = isEarth(item.comp) && !opts.ringBlocks
      const named = !!(item.comp.name || '').trim()
      if (!earth || named) {
        drawTownName(
          ctx,
          item.comp,
          COMP_SPECS[item.comp.type].w,
          item.pt,
          view.scale,
          opts.nameBoost,
          !!opts.ringBlocks,
        )
      }
      if (earth && item.comp.earthTier != null) {
        drawEarthBadge(ctx, item.comp.earthTier, item.pt, view.scale)
      }
    })
  }

  ctx.restore()
}

/**
 * 画一个组件：有图片则按底面嵌入格块的比例等比缩放绘制，否则退回矢量图标。
 */
function drawCompVisual(
  ctx: any,
  comp: { type: CompType; earthTier?: EarthTier },
  spec: { w: number; h: number },
  pt: { x: number; y: number },
  scale: number,
  sprite: ((key: SpriteKey) => any) | undefined,
): void {
  const type = comp.type
  const key = spriteKeyOf(comp)
  const img = sprite ? sprite(key) : null
  if (img) {
    // 占格菱形的屏幕外接方框宽度
    const blockW = ((spec.w + spec.h) * CELL * Math.SQRT2) / 2 * scale
    // 单格菱形的屏幕尺寸：贴地深度按单格计算，3×3/2×2 组件不会额外下沉
    const cellW = CELL * Math.SQRT2 * scale
    const cellH = cellW * Y_SQUEEZE
    const baseFrac = SPRITE_BASE_W[type] || 1
    // 未压缩时的图片宽度：底面宽度 = 格块宽度 × 贴合比例
    const naturalW = (blockW * (SPRITE_FILL[type] || 1)) / baseFrac
    // 横向压缩只影响宽度；高度仍按未压缩宽度计算 → 降宽不降高
    const earthScale = EARTH_KEY_SCALE[key === 'earth1' ? 1 : 0]
    const imgW = naturalW * (SPRITE_WIDTH_SCALE[type] || 1) * earthScale
    const imgH = naturalW * (img.height / img.width) * earthScale
    // 统一纵向落位：底面中心下移 1/6 单格高度 → 距网格下两边约 1/3 格单位
    const offset = SPRITE_OFFSET[type] || { x: 0, y: 0 }
    const baseCenterX = pt.x + blockW * offset.x
    const baseCenterY = pt.y + cellH * BASE_OFFSET_FRAC + blockW * offset.y
    // 图片底部即底面菱形底端，底面中心在其上方 底面宽度/4 处
    // 地球美术的平台底缘略高于内容边界，整体下移一点使其贴合格子
    const earthDrop = imgH * EARTH_DROP_FACTORS[key.indexOf('earth') === 0 ? 1 : 0]
    const bottom = baseCenterY + (imgW * baseFrac) / 4 + earthDrop
    ctx.drawImage(img, baseCenterX - imgW / 2, bottom - imgH, imgW, imgH)
    return
  }
  const iconSize = Math.min(spec.w, spec.h) * CELL * scale * 0.78
  if (iconSize > 6) {
    if (isEarth(comp) && comp.earthTier != null) {
      drawEarth(ctx, pt.x, pt.y, iconSize, comp.earthTier)
    } else {
      drawIcon(ctx, type, pt.x, pt.y, iconSize)
    }
  }
}

/** 城镇名称：始终排在组件中心（气泡压在建筑上也优先显示） */
function drawTownName(
  ctx: any,
  comp: { type: CompType; name?: string },
  wCells: number,
  pt: { x: number; y: number },
  scale: number,
  boost = 1,
  block = false,
): void {
  // 城镇用用户命名（未命名为「未命名」），矿场等无命名组件用规格表里的固定名称
  const text = comp.type === 'town' ? displayName(comp as any) : typeLabel(comp.type)
  // 色块样式下没有深色底板，字号可以更大；断行宽度用 2×2 菱形在屏幕上的横向对角线
  const baseSize = Math.max(8, CELL * NAME_SIZE_FACTORS[block ? 1 : 0] * scale)
  const maxWidth = block
    ? wCells * CELL * Math.SQRT2 * scale * 0.72
    : wCells * CELL * scale * 0.86
  // 导出时字号放大（boost > 1）：加大后可能放不下长名字，逐步回缩到能完整显示为止
  const bold = block || boost > 1
  let fontSize = Math.max(8, baseSize * boost)
  let shownLines: string[] = []
  for (let attempt = 0; attempt < 4; attempt++) {
    ctx.font = `${bold ? 'bold ' : ''}${fontSize}px ${FONT_FAMILY}`
    const wrapped = wrapName(ctx, text, maxWidth)
    shownLines = wrapped.lines
    if (wrapped.complete || fontSize <= baseSize + 0.5) break
    fontSize = Math.max(baseSize, fontSize * 0.88)
  }
  ctx.font = `${bold ? 'bold ' : ''}${fontSize}px ${FONT_FAMILY}`

  const lineH = fontSize * 1.15
  const paddingX = fontSize * 0.3
  const paddingY = fontSize * 0.22
  const textWidth = Math.max(...shownLines.map((l) => ctx.measureText(l).width))
  const boxW = Math.min(textWidth + paddingX * 2, maxWidth)
  const boxH = shownLines.length * lineH + paddingY * 2

  // 始终垂直居中于组件中心
  const boxTop = pt.y - boxH / 2
  ctx.save()
  if (!block) {
    ctx.fillStyle = bold ? 'rgba(15, 23, 42, 0.66)' : 'rgba(15, 23, 42, 0.55)'
    roundedRect(ctx, pt.x - boxW / 2, boxTop, boxW, boxH, fontSize * 0.35)
    ctx.fill()
  }
  // 色块样式用深色字：黄/青/蓝/灰四档底色上对比都足够，不需要额外暗影
  ctx.fillStyle = block ? COLORS.text : COLORS.textOnDark
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const startY = boxTop + paddingY + lineH / 2
  shownLines.forEach((l, i) => {
    ctx.fillText(l, pt.x, startY + i * lineH)
  })
  ctx.restore()
}

/** 地球等级角标：画在建筑上方的小胶囊（仅画布，导出不画） */
function drawEarthBadge(ctx: any, tier: EarthTier, pt: { x: number; y: number }, scale: number): void {
  const fontSize = Math.max(8, CELL * 0.22 * scale)
  const text = earthTierLabel(tier)
  ctx.save()
  ctx.font = `bold ${fontSize}px ${FONT_FAMILY}`
  const w = ctx.measureText(text).width + fontSize * 0.9
  const h = fontSize * 1.5
  const x = pt.x - w / 2
  const y = pt.y - h - CELL * 0.52 * scale
  ctx.fillStyle = EARTH_RANGE_COLORS[tier - 1]
  roundedRect(ctx, x, y, w, h, h / 2)
  ctx.fill()
  ctx.fillStyle = '#0f172a'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, pt.x, y + h / 2)
  ctx.restore()
}

/** 按最大宽度断行，最多 2 行；complete 表示文字全部放进这两行 */
function wrapName(ctx: any, text: string, maxWidth: number): { lines: string[]; complete: boolean } {
  const chars = Array.from(text)
  const lines: string[] = []
  let line = ''
  let i = 0
  for (; i < chars.length; i++) {
    const test = line + chars[i]
    if (line.length > 0 && ctx.measureText(test).width > maxWidth) {
      lines.push(line)
      if (lines.length >= 2) return { lines, complete: false }
      line = chars[i]
    } else {
      line = test
    }
  }
  lines.push(line)
  return { lines, complete: true }
}

function roundedRect(
  ctx: any,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}
