/**
 * 坐标数学（纯函数）
 * 变换链：屏幕 = 视口中心 + 平移 + 缩放 × R(45°) × 世界
 * 世界坐标：以网格中心为原点、轴对齐坐标系，单位 px（scale=1 时）
 * rotate45 把格子旋转成屏幕上的菱形（正方形旋转 45°）
 */
import { Cell, COMP_SPECS, CompType } from './model'

export interface ViewTransform {
  scale: number
  panX: number
  panY: number
}

export interface Size {
  w: number
  h: number
}

export interface Point {
  x: number
  y: number
}

/** 单格世界边长（scale=1 时的 px） */
export const CELL = 36

export const SCALE_MIN = 0.4
export const SCALE_MAX = 3

const SQRT2 = Math.SQRT2

/** 网格菱形的宽高比（屏幕宽度 : 高度）。正方形旋转 45° 为 1:1；游戏内实测约 1.43:1 */
export const DIAMOND_ASPECT = 1.43

/** 屏幕 y 方向压缩系数：让菱形变扁变宽 */
export const Y_SQUEEZE = 1 / DIAMOND_ASPECT

/** 世界 → 屏幕（正方形旋转 45° 后再按宽高比压扁，屏幕上的菱形） */
export function rotate45(x: number, y: number): Point {
  return { x: (x - y) / SQRT2, y: (((x + y) / SQRT2) * Y_SQUEEZE) }
}

export function unrotate45(x: number, y: number): Point {
  const sy = y / Y_SQUEEZE
  return { x: (x + sy) / SQRT2, y: (sy - x) / SQRT2 }
}

export function screenToWorld(px: number, py: number, view: ViewTransform, viewport: Size): Point {
  const dx = (px - viewport.w / 2 - view.panX) / view.scale
  const dy = (py - viewport.h / 2 - view.panY) / view.scale
  return unrotate45(dx, dy)
}

export function worldToScreen(wx: number, wy: number, view: ViewTransform, viewport: Size): Point {
  const r = rotate45(wx, wy)
  return {
    x: viewport.w / 2 + view.panX + view.scale * r.x,
    y: viewport.h / 2 + view.panY + view.scale * r.y,
  }
}

/** 屏幕点 → 格子；越界返回 null */
export function screenToCell(
  px: number,
  py: number,
  view: ViewTransform,
  viewport: Size,
  gridN: number,
): Cell | null {
  const wpt = screenToWorld(px, py, view, viewport)
  const half = (gridN * CELL) / 2
  const c = Math.floor((wpt.x + half) / CELL)
  const r = Math.floor((wpt.y + half) / CELL)
  if (c < 0 || c >= gridN || r < 0 || r >= gridN) return null
  return { c, r }
}

/** 格子中心的世界坐标 */
export function cellCenter(cell: Cell, gridN: number): Point {
  const half = (gridN * CELL) / 2
  return {
    x: -half + (cell.c + 0.5) * CELL,
    y: -half + (cell.r + 0.5) * CELL,
  }
}

/** 组件几何中心的世界坐标 */
export function compCenterWorld(comp: { type: CompType; c: number; r: number }, gridN: number): Point {
  const spec = COMP_SPECS[comp.type]
  const half = (gridN * CELL) / 2
  return {
    x: -half + (comp.c + spec.w / 2) * CELL,
    y: -half + (comp.r + spec.h / 2) * CELL,
  }
}

/** 格子中心 → 屏幕坐标（用于定位气泡） */
export function cellCenterScreen(
  cell: Cell,
  gridN: number,
  view: ViewTransform,
  viewport: Size,
): Point {
  const w = cellCenter(cell, gridN)
  return worldToScreen(w.x, w.y, view, viewport)
}

/** 缩放钳制（硬边界） */
export function clampScale(raw: number): number {
  return Math.min(SCALE_MAX, Math.max(SCALE_MIN, raw))
}

/** 缩放钳制（超出部分按 0.3 衰减 → 橡皮筋手感） */
export function clampScaleRubber(raw: number): number {
  if (raw < SCALE_MIN) return SCALE_MIN + (raw - SCALE_MIN) * 0.3
  if (raw > SCALE_MAX) return SCALE_MAX + (raw - SCALE_MAX) * 0.3
  return raw
}

/** 平移软边界：不允许把整个网格拖出可视区域 */
export function clampPan(view: ViewTransform, viewport: Size, gridN: number): ViewTransform {
  const span = gridN * CELL * view.scale
  const halfW = span / SQRT2
  // 菱形被压扁后，纵向外接框只有 1/1.43
  const halfH = (span / SQRT2) * Y_SQUEEZE
  const marginX = viewport.w / 2 + halfW * 0.5
  const marginY = viewport.h / 2 + halfH * 0.5
  return {
    ...view,
    panX: Math.min(marginX, Math.max(-marginX, view.panX)),
    panY: Math.min(marginY, Math.max(-marginY, view.panY)),
  }
}

/** 以某屏幕点为基准缩放（保持该点下的世界位置不动） */
export function zoomAt(
  view: ViewTransform,
  viewport: Size,
  gridN: number,
  anchor: Point,
  rawScale: number,
): ViewTransform {
  const world = screenToWorld(anchor.x, anchor.y, view, viewport)
  const scale = clampScaleRubber(rawScale)
  const r = rotate45(world.x, world.y)
  return clampPan(
    {
      scale,
      panX: anchor.x - viewport.w / 2 - scale * r.x,
      panY: anchor.y - viewport.h / 2 - scale * r.y,
    },
    viewport,
    gridN,
  )
}
