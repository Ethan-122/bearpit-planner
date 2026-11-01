/**
 * 落位校验（碰撞 / 禁放区 / 边界）唯一入口
 * 规则来源：需求 §六（山体与水域之间亦不允许重叠，以 §6.3 为准）
 */
import { Cell, COMP_SPECS, CompType, LayoutDoc, PlacedComp, cellKey, compCells } from './model'

export type RejectReason = 'OUT_OF_BOUNDS' | 'OVERLAP' | 'TERRAIN'

export interface ValidateResult {
  ok: boolean
  reason?: RejectReason
  message?: string
}

const OK: ValidateResult = { ok: true }

/** 已占用格子表；excludeId 用于「移动自身」时排除原位置 */
export function occupyMap(doc: LayoutDoc, excludeId?: string): Map<string, PlacedComp> {
  const map = new Map<string, PlacedComp>()
  doc.comps.forEach((comp) => {
    if (comp.id === excludeId) return
    compCells(comp).forEach((cell) => map.set(cellKey(cell.c, cell.r), comp))
  })
  return map
}

export function validatePlacement(
  doc: LayoutDoc,
  type: CompType,
  cell: Cell,
  excludeId?: string,
): ValidateResult {
  const spec = COMP_SPECS[type]

  if (cell.c < 0 || cell.r < 0 || cell.c + spec.w > doc.gridN || cell.r + spec.h > doc.gridN) {
    return { ok: false, reason: 'OUT_OF_BOUNDS', message: '超出网格边界' }
  }

  const occupied = occupyMap(doc, excludeId)
  const cells = compCells({ id: '', type, c: cell.c, r: cell.r })
  for (const target of cells) {
    const other = occupied.get(cellKey(target.c, target.r))
    if (!other) continue
    const otherSpec = COMP_SPECS[other.type]
    if (otherSpec.terrain) {
      return { ok: false, reason: 'TERRAIN', message: `与${otherSpec.label}冲突` }
    }
    return { ok: false, reason: 'OVERLAP', message: `与「${otherSpec.label}」重叠` }
  }

  return OK
}

/** 网格规格切换校验：返回越界的组件 id 列表，空数组表示可切换 */
export function outOfBoundsIds(doc: LayoutDoc, gridN: number): string[] {
  return doc.comps
    .filter((comp) => {
      const spec = COMP_SPECS[comp.type]
      return comp.c < 0 || comp.r < 0 || comp.c + spec.w > gridN || comp.r + spec.h > gridN
    })
    .map((comp) => comp.id)
}
