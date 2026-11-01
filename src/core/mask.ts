/**
 * 旗帜势力范围计算
 * 关键点：先求覆盖格「集合」，重叠自然去重 → 重叠区域不会加深（F-3 的数据层保障）
 */
import { Cell, LayoutDoc, MASK_RADIUS, cellKey, parseCellKey } from './model'

export function maskCellsOfFlag(cell: Cell, gridN: number): Cell[] {
  const cells: Cell[] = []
  for (let dc = -MASK_RADIUS; dc <= MASK_RADIUS; dc++) {
    for (let dr = -MASK_RADIUS; dr <= MASK_RADIUS; dr++) {
      const c = cell.c + dc
      const r = cell.r + dr
      if (c >= 0 && c < gridN && r >= 0 && r < gridN) cells.push({ c, r })
    }
  }
  return cells
}

/** 全部旗帜覆盖的格子集合（Set 天然去重） */
export function computeMaskCells(doc: LayoutDoc): Set<string> {
  const covered = new Set<string>()
  doc.comps.forEach((comp) => {
    if (comp.type !== 'flag') return
    maskCellsOfFlag(comp, doc.gridN).forEach((cell) => covered.add(cellKey(cell.c, cell.r)))
  })
  return covered
}

export function maskCellArray(doc: LayoutDoc): Cell[] {
  const set = computeMaskCells(doc)
  const list: Cell[] = []
  set.forEach((key) => list.push(parseCellKey(key)))
  return list
}
