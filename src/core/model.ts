/**
 * 数据模型与组件规格表（唯一数据来源）
 * 纯数据 + 纯函数，不依赖 Taro / React / DOM
 */
export type CompType = 'pit' | 'flag' | 'town' | 'mine' | 'mountain' | 'water'

export interface CompSpec {
  type: CompType
  label: string
  /** 占格宽（列数） */
  w: number
  /** 占格高（行数） */
  h: number
  /** 是否可删除 */
  deletable: boolean
  /** 是否为禁放地形（山体/水域） */
  terrain: boolean
  /** 是否全局唯一 */
  unique: boolean
}

/** P-1~P-5 固定规格，需求方指定值，不得擅改 */
export const COMP_SPECS: Record<CompType, CompSpec> = {
  pit: { type: 'pit', label: '熊坑', w: 3, h: 3, deletable: false, terrain: false, unique: true },
  flag: { type: 'flag', label: '联盟旗帜', w: 1, h: 1, deletable: true, terrain: false, unique: false },
  town: { type: 'town', label: '城镇', w: 2, h: 2, deletable: true, terrain: false, unique: false },
  mine: { type: 'mine', label: '联盟矿场', w: 2, h: 2, deletable: true, terrain: false, unique: false },
  mountain: { type: 'mountain', label: '山体', w: 1, h: 1, deletable: true, terrain: true, unique: false },
  water: { type: 'water', label: '水域', w: 1, h: 1, deletable: true, terrain: true, unique: false },
}

/** 工具栏/气泡内的组件顺序 */
export const COMP_ORDER: CompType[] = ['pit', 'flag', 'town', 'mine', 'mountain', 'water']

/** 组件中文名（唯一来源，避免调用方重复写三元表达式） */
export function typeLabel(type: CompType): string {
  return COMP_SPECS[type].label
}

/** 地球（城镇装扮）的等级：一至六阶 */
export type EarthTier = 1 | 2 | 3 | 4 | 5 | 6

export const EARTH_TIERS: EarthTier[] = [1, 2, 3, 4, 5, 6]

/** 地球加成半径（格）：一二阶 2 格，三四五阶 4 格，六阶 6 格 */
const EARTH_RADIUS: Record<EarthTier, number> = { 1: 2, 2: 2, 3: 4, 4: 4, 5: 4, 6: 6 }

export function earthRadius(tier: EarthTier): number {
  return EARTH_RADIUS[tier]
}

/** 加成覆盖总边长（格）：自身 2×2 + 四周各辐射 r 格 */
export function earthSpan(tier: EarthTier): number {
  return COMP_SPECS.town.w + earthRadius(tier) * 2
}

/** 等级中文名：一阶 / 三阶 … */
export function earthTierLabel(tier: EarthTier): string {
  return ['一', '二', '三', '四', '五', '六'][tier - 1] + '阶'
}

/** 规范化等级输入，非法返回 null */
export function normalizeEarthTier(raw: any): EarthTier | null {
  const n = Number(raw)
  if (!Number.isInteger(n) || n < 1 || n > 6) return null
  return n as EarthTier
}

/** 是否为地球装扮的城镇 */
export function isEarth(comp: { type: CompType; earthTier?: EarthTier }): boolean {
  return comp.type === 'town' && comp.earthTier != null
}

/** 调色板入口：地球与普通城镇共用 town 类型，仅装扮不同 */
export type PaletteKey = 'flag' | 'town' | 'earth' | 'mine' | 'mountain' | 'water'

export const PALETTE_PRIMARY: PaletteKey[] = ['flag', 'town', 'earth', 'mine']
/** 山体与水域在面板中缩小并上下堆叠，占用同一列 */
export const PALETTE_TERRAIN: PaletteKey[] = ['mountain', 'water']

export interface PaletteItem {
  label: string
  w: number
  h: number
  type: CompType
}

export function paletteItem(key: PaletteKey): PaletteItem {
  if (key === 'earth') return { label: '地球', w: 2, h: 2, type: 'town' }
  const spec = COMP_SPECS[key]
  return { label: spec.label, w: spec.w, h: spec.h, type: spec.type }
}

/** 渲染资源键：城镇按地球阶数分三套美术 */
export type SpriteKey = CompType | 'earth1' | 'earth2' | 'earth3'

export function spriteKeyOf(comp: { type: CompType; earthTier?: EarthTier }): SpriteKey {
  if (comp.type === 'town' && comp.earthTier != null) {
    if (comp.earthTier <= 2) return 'earth1'
    if (comp.earthTier <= 5) return 'earth2'
    return 'earth3'
  }
  return comp.type
}

/** 地球加成范围的画布显示模式 */
export type EarthRangeMode = 'always' | 'selected' | 'hidden'
export const DEFAULT_EARTH_RANGE_MODE: EarthRangeMode = 'always'
const EARTH_RANGE_MODES: EarthRangeMode[] = ['always', 'selected', 'hidden']

export const GRID_SIZES = [21, 31, 41, 51]
export const DEFAULT_GRID_N = 31
export const HISTORY_LIMIT = 30
export const TOWN_NAME_MAX = 8
export const TOWN_NAME_PLACEHOLDER = '未命名'
export const DATA_VERSION = 1
export const MASK_RADIUS = 3

export interface Cell {
  c: number
  r: number
}

export interface PlacedComp {
  id: string
  type: CompType
  /** 锚点 = 左上角所在格 */
  c: number
  r: number
  /** 仅城镇使用 */
  name?: string
  /** 仅城镇使用：地球装扮的等级（存在即为地球） */
  earthTier?: EarthTier
}

export interface LayoutDoc {
  version: number
  gridN: number
  showMask: boolean
  /** 地球加成范围的显示模式（仅影响画布，不影响导出） */
  earthRangeMode: EarthRangeMode
  comps: PlacedComp[]
  updatedAt: number
}

let seq = 0

export function makeId(): string {
  seq += 1
  return `c${seq}_${Math.random().toString(36).slice(2, 7)}`
}

export function cellKey(c: number, r: number): string {
  return `${c},${r}`
}

export function parseCellKey(key: string): Cell {
  const parts = key.split(',')
  return { c: Number(parts[0]), r: Number(parts[1]) }
}

/** 组件占用的全部格子 */
export function compCells(comp: PlacedComp): Cell[] {
  const spec = COMP_SPECS[comp.type]
  const cells: Cell[] = []
  for (let dc = 0; dc < spec.w; dc++) {
    for (let dr = 0; dr < spec.h; dr++) {
      cells.push({ c: comp.c + dc, r: comp.r + dr })
    }
  }
  return cells
}

/** 某格上的组件（无则 null） */
export function compAt(doc: LayoutDoc, cell: Cell): PlacedComp | null {
  for (const comp of doc.comps) {
    const spec = COMP_SPECS[comp.type]
    if (
      cell.c >= comp.c &&
      cell.c < comp.c + spec.w &&
      cell.r >= comp.r &&
      cell.r < comp.r + spec.h
    ) {
      return comp
    }
  }
  return null
}

/** 熊坑居中锚点：奇数规格下 3×3 恰好以中心格对齐 */
export function pitAnchor(gridN: number): Cell {
  return { c: Math.floor((gridN - COMP_SPECS.pit.w) / 2), r: Math.floor((gridN - COMP_SPECS.pit.h) / 2) }
}

export function createDefaultDoc(gridN: number = DEFAULT_GRID_N, now: number = Date.now()): LayoutDoc {
  const anchor = pitAnchor(gridN)
  return {
    version: DATA_VERSION,
    gridN,
    showMask: true,
    earthRangeMode: DEFAULT_EARTH_RANGE_MODE,
    comps: [{ id: makeId(), type: 'pit', c: anchor.c, r: anchor.r }],
    updatedAt: now,
  }
}

export function cloneDoc(doc: LayoutDoc): LayoutDoc {
  return {
    version: doc.version,
    gridN: doc.gridN,
    showMask: doc.showMask,
    earthRangeMode: doc.earthRangeMode,
    comps: doc.comps.map((c) => ({ ...c })),
    updatedAt: doc.updatedAt,
  }
}

export function countByType(doc: LayoutDoc, type: CompType): number {
  let n = 0
  for (const comp of doc.comps) if (comp.type === type) n += 1
  return n
}

/** 城镇命名规范化：去首尾空白 + 按「字符数」截断到 8（emoji/中文各计 1） */
export function normalizeName(raw: string): string {
  const chars = Array.from((raw || '').trim())
  return chars.slice(0, TOWN_NAME_MAX).join('')
}

export function displayName(comp: PlacedComp): string {
  return comp.name && comp.name.trim() ? comp.name.trim() : TOWN_NAME_PLACEHOLDER
}

/** 全部组件是否都在新规格边界内（网格切换的前置校验） */
export function fitsGrid(doc: LayoutDoc, gridN: number): boolean {
  return doc.comps.every((comp) => {
    const spec = COMP_SPECS[comp.type]
    return comp.c >= 0 && comp.r >= 0 && comp.c + spec.w <= gridN && comp.r + spec.h <= gridN
  })
}

/** 外部数据（本地缓存/云端）迁移与校验，非法返回 null */
export function migrateDoc(raw: any): LayoutDoc | null {
  if (!raw || typeof raw !== 'object') return null
  const gridN = Number(raw.gridN)
  if (!GRID_SIZES.includes(gridN)) return null
  if (!Array.isArray(raw.comps)) return null
  const comps: PlacedComp[] = []
  for (const item of raw.comps) {
    if (!item || typeof item.type !== 'string') continue
    if (!(item.type in COMP_SPECS)) continue
    const c = Number(item.c)
    const r = Number(item.r)
    if (!Number.isFinite(c) || !Number.isFinite(r)) continue
    const type = item.type as CompType
    const spec = COMP_SPECS[type]
    if (c < 0 || r < 0 || c + spec.w > gridN || r + spec.h > gridN) continue
    const comp: PlacedComp = { id: String(item.id || makeId()), type, c, r }
    if (type === 'town') {
      comp.name = normalizeName(String(item.name || ''))
      const tier = normalizeEarthTier(item.earthTier)
      if (tier) comp.earthTier = tier
    }
    comps.push(comp)
  }
  // 熊坑兜底：必须恰好一个
  const pits = comps.filter((c) => c.type === 'pit')
  if (pits.length === 0) {
    const anchor = pitAnchor(gridN)
    comps.unshift({ id: makeId(), type: 'pit', c: anchor.c, r: anchor.r })
  } else if (pits.length > 1) {
    const keepId = pits[0].id
    const filtered = comps.filter((c) => c.type !== 'pit' || c.id === keepId)
    comps.length = 0
    filtered.forEach((c) => comps.push(c))
  }
  return {
    version: DATA_VERSION,
    gridN,
    showMask: raw.showMask !== false,
    earthRangeMode: EARTH_RANGE_MODES.includes(raw.earthRangeMode) ? raw.earthRangeMode : DEFAULT_EARTH_RANGE_MODE,
    comps,
    updatedAt: Number(raw.updatedAt) || Date.now(),
  }
}
