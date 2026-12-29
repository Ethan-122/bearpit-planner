/**
 * 画布状态层：LayoutDoc 与选中态的唯一持有者
 * 不依赖 React / Taro；每次变更走 history 记录并广播事件
 */
import {
  COMP_SPECS,
  Cell,
  CompType,
  EarthRangeMode,
  EarthTier,
  LayoutDoc,
  cloneDoc,
  compAt,
  countByType,
  createDefaultDoc,
  makeId,
  normalizeEarthTier,
  normalizeName,
  pitAnchor,
} from '../core/model'
import { History } from '../core/history'
import { outOfBoundsIds, validatePlacement } from '../core/rules'

export interface OpResult {
  ok: boolean
  message?: string
}

export interface StoreEvent {
  doc: LayoutDoc
  selectedId: string | null
}

type Listener = (event: StoreEvent) => void

export class LayoutStore {
  doc: LayoutDoc
  selectedId: string | null = null
  private history: History
  private listeners = new Set<Listener>()

  constructor(doc: LayoutDoc = createDefaultDoc()) {
    this.doc = cloneDoc(doc)
    this.history = new History(this.doc)
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  private emit(): void {
    const event: StoreEvent = { doc: this.doc, selectedId: this.selectedId }
    this.listeners.forEach((fn) => fn(event))
  }

  /** 提交一次可撤销变更 */
  private commit(next: LayoutDoc): void {
    next.updatedAt = Date.now()
    this.doc = next
    this.history.push(next)
    this.emit()
  }

  get canUndo(): boolean {
    return this.history.canUndo
  }

  get canRedo(): boolean {
    return this.history.canRedo
  }

  get flagCount(): number {
    return countByType(this.doc, 'flag')
  }

  get townCount(): number {
    return countByType(this.doc, 'town')
  }

  select(id: string | null): void {
    if (this.selectedId === id) return
    this.selectedId = id
    this.emit()
  }

  /** 新增组件；地球是城镇的装扮，通过 earthTier 指定阶数 */
  add(type: CompType, cell: Cell, earthTier?: EarthTier): OpResult {
    if (type === 'pit' && this.doc.comps.some((c) => c.type === 'pit')) {
      return { ok: false, message: '熊坑已存在，全局唯一' }
    }
    const check = validatePlacement(this.doc, type, cell)
    if (!check.ok) return { ok: false, message: check.message }

    const next = cloneDoc(this.doc)
    const comp: any = { id: makeId(), type, c: cell.c, r: cell.r }
    if (type === 'town') {
      comp.name = ''
      const tier = earthTier ? normalizeEarthTier(earthTier) : null
      if (tier) comp.earthTier = tier
    }
    next.comps.push(comp)
    this.selectedId = comp.id
    this.commit(next)
    return { ok: true }
  }

  move(id: string, cell: Cell): OpResult {
    const comp = this.doc.comps.find((c) => c.id === id)
    if (!comp) return { ok: false, message: '组件不存在' }
    if (comp.c === cell.c && comp.r === cell.r) return { ok: true }
    const check = validatePlacement(this.doc, comp.type, cell, id)
    if (!check.ok) return { ok: false, message: check.message }

    const next = cloneDoc(this.doc)
    const target = next.comps.find((c) => c.id === id)
    if (!target) return { ok: false, message: '组件不存在' }
    target.c = cell.c
    target.r = cell.r
    this.commit(next)
    return { ok: true }
  }

  remove(id: string): OpResult {
    const comp = this.doc.comps.find((c) => c.id === id)
    if (!comp) return { ok: false, message: '组件不存在' }
    if (!COMP_SPECS[comp.type].deletable) return { ok: false, message: '熊坑不可删除' }

    const next = cloneDoc(this.doc)
    next.comps = next.comps.filter((c) => c.id !== id)
    if (this.selectedId === id) this.selectedId = null
    this.commit(next)
    return { ok: true }
  }

  /** 城镇改名 + 装扮（阶数）一次性提交；tier 为 null 表示普通城镇 */
  setTown(id: string, name: string, tier: EarthTier | null): OpResult {
    const comp = this.doc.comps.find((c) => c.id === id)
    if (!comp || comp.type !== 'town') return { ok: false, message: '仅城镇可编辑装扮' }
    const clean = normalizeName(name)
    const nextTier = tier ? normalizeEarthTier(tier) : null
    const currentTier = comp.earthTier == null ? null : comp.earthTier
    const sameName = (comp.name || '') === clean
    const sameTier = currentTier === nextTier
    if (sameName && sameTier) return { ok: true }

    const next = cloneDoc(this.doc)
    const target = next.comps.find((c) => c.id === id)
    if (target) {
      target.name = clean
      if (nextTier) target.earthTier = nextTier
      else delete target.earthTier
    }
    this.commit(next)
    return { ok: true }
  }

  /** 切换地球加成范围的画布显示模式 */
  setEarthRangeMode(mode: EarthRangeMode): void {
    if (this.doc.earthRangeMode === mode) return
    const next = cloneDoc(this.doc)
    next.earthRangeMode = mode
    this.commit(next)
  }

  /** 清空画布：移除除熊坑外的全部组件，熊坑位置保留 */
  clearOthers(): void {
    const next = cloneDoc(this.doc)
    next.comps = next.comps.filter((c) => c.type === 'pit')
    this.selectedId = null
    this.commit(next)
  }

  /** 新建空画布：熊坑回到中心格，其余全部清空 */
  resetCanvas(): void {
    const anchor = pitAnchor(this.doc.gridN)
    const pit = this.doc.comps.find((c) => c.type === 'pit')
    const next = cloneDoc(this.doc)
    next.comps = [{ id: pit ? pit.id : makeId(), type: 'pit', c: anchor.c, r: anchor.r }]
    this.selectedId = null
    this.commit(next)
  }

  setGridN(gridN: number): OpResult {
    if (gridN === this.doc.gridN) return { ok: true }
    // 增减都以最外圈为准：整体平移 (新-旧)/2，相当于只在外侧增删圈层，熊坑与中心格始终对齐
    const delta = (gridN - this.doc.gridN) / 2
    const shifted: LayoutDoc = {
      ...this.doc,
      comps: this.doc.comps.map((comp) => ({ ...comp, c: comp.c + delta, r: comp.r + delta })),
    }
    const bad = outOfBoundsIds(shifted, gridN)
    if (bad.length > 0) {
      return { ok: false, message: `有 ${bad.length} 个组件位于将被裁掉的最外圈，请先移入内侧再切换` }
    }
    const next = cloneDoc(this.doc)
    next.gridN = gridN
    next.comps = shifted.comps
    this.commit(next)
    return { ok: true }
  }

  toggleMask(): void {
    const next = cloneDoc(this.doc)
    next.showMask = !next.showMask
    this.commit(next)
  }

  undo(): boolean {
    const prev = this.history.undo()
    if (!prev) return false
    this.doc = prev
    this.selectedId = null
    this.emit()
    return true
  }

  redo(): boolean {
    const next = this.history.redo()
    if (!next) return false
    this.doc = next
    this.selectedId = null
    this.emit()
    return true
  }

  /** 载入外部文档（本地缓存/云端），重置撤销栈 */
  load(doc: LayoutDoc): void {
    this.doc = cloneDoc(doc)
    this.selectedId = null
    this.history.reset(this.doc)
    this.emit()
  }

  hitTest(cell: Cell) {
    return compAt(this.doc, cell)
  }
}
