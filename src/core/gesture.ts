/**
 * 手势状态机（框架无关，可单测）
 *
 * idle → maybeTap ──(位移>10px)──→ pan
 *                 ├─(抬起<300ms)──→ onTap
 *                 └─(按住350ms)──→ onLongPress：返回 true 则进入 dragging
 * 任意时刻第二指落下 → pinch（以双指中点为基准）
 * pinch 中抬起一指 → 以剩余手指当前点重启 pan（避免跳变）
 */
export interface Point {
  x: number
  y: number
}

export interface GestureCallbacks {
  onPan(dx: number, dy: number): void
  /** 平移结束（手指抬起或触点全部离开画布） */
  onPanEnd?(): void
  onPinchStart(midX: number, midY: number): void
  onPinch(factor: number, midX: number, midY: number): void
  onPinchEnd(): void
  /** 长按：返回 true 表示被消费（进入拖拽），后续手势转为拖拽 */
  onLongPress(x: number, y: number): boolean
  /** 拖拽中（绝对屏幕坐标） */
  onDragMove(x: number, y: number): void
  /** 拖拽结束（绝对屏幕坐标） */
  onDragEnd(x: number, y: number): void
  onTap(x: number, y: number): void
  /** 放置模式下，单指拖动虚影（绝对屏幕坐标） */
  onGhostMove(x: number, y: number): void
  /** 放置模式下，虚影拖动结束 */
  onGhostEnd(x: number, y: number): void
}

export const TAP_MAX_DIST = 10
export const TAP_MAX_MS = 300
/** 长按进入拖拽的等待时间：过大会让「按住拖动」明显迟滞 */
export const LONG_PRESS_MS = 220

type Mode = 'idle' | 'maybeTap' | 'pan' | 'pinch' | 'dragging' | 'ghostDrag'

function dist(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function mid(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export class GestureMachine {
  private mode: Mode = 'idle'
  private startPt: Point = { x: 0, y: 0 }
  private lastPt: Point = { x: 0, y: 0 }
  private startTime = 0
  private pinchDist0 = 1
  private longPressTimer: any = null
  /** 放置模式：单指直接拖动虚影，不平移画布、不触发点击 */
  private placementMode = false

  constructor(private cb: GestureCallbacks, private clock: () => number = Date.now) {}

  get currentMode(): Mode {
    return this.mode
  }

  setPlacementMode(active: boolean): void {
    this.placementMode = active
    if (active) {
      // 进入放置模式时若还在 maybeTap，直接转为 ghostDrag
      if (this.mode === 'maybeTap') {
        this.clearTimer()
        this.mode = 'ghostDrag'
      }
    }
  }

  private clearTimer(): void {
    if (this.longPressTimer != null) {
      clearTimeout(this.longPressTimer)
      this.longPressTimer = null
    }
  }

  onTouchStart(touches: Point[]): void {
    if (touches.length >= 2) {
      this.clearTimer()
      if (this.mode !== 'pinch') {
        const m = mid(touches[0], touches[1])
        this.cb.onPinchStart(m.x, m.y)
      }
      this.mode = 'pinch'
      this.pinchDist0 = Math.max(1, dist(touches[0], touches[1]))
      return
    }
    if (touches.length === 1 && this.mode === 'idle') {
      if (this.placementMode) {
        // 放置模式：单指落下即进入虚影拖动
        this.mode = 'ghostDrag'
        this.lastPt = { ...touches[0] }
        this.cb.onGhostMove(touches[0].x, touches[0].y)
        return
      }
      this.mode = 'maybeTap'
      this.startPt = { ...touches[0] }
      this.lastPt = { ...touches[0] }
      this.startTime = this.clock()
      this.clearTimer()
      const pt = { ...touches[0] }
      this.longPressTimer = setTimeout(() => {
        this.longPressTimer = null
        if (this.mode !== 'maybeTap') return
        if (dist(this.lastPt, this.startPt) > TAP_MAX_DIST) return
        if (this.cb.onLongPress(pt.x, pt.y)) {
          this.mode = 'dragging'
          this.lastPt = { ...pt }
        }
      }, LONG_PRESS_MS)
    }
  }

  onTouchMove(touches: Point[]): void {
    if (this.mode === 'pinch') {
      if (touches.length < 2) return
      const d = Math.max(1, dist(touches[0], touches[1]))
      const m = mid(touches[0], touches[1])
      this.cb.onPinch(d / this.pinchDist0, m.x, m.y)
      return
    }
    if (touches.length !== 1) return
    const t = touches[0]
    if (this.mode === 'ghostDrag') {
      this.lastPt = { ...t }
      this.cb.onGhostMove(t.x, t.y)
      return
    }
    if (this.mode === 'maybeTap') {
      if (dist(t, this.startPt) > TAP_MAX_DIST) {
        this.clearTimer()
        this.mode = 'pan'
        // 补齐「进入平移」前已发生的位移，避免首段位移被吞掉造成画面跳变
        this.cb.onPan(t.x - this.startPt.x, t.y - this.startPt.y)
        this.lastPt = { ...t }
      }
      return
    }
    if (this.mode === 'pan') {
      this.cb.onPan(t.x - this.lastPt.x, t.y - this.lastPt.y)
      this.lastPt = { ...t }
      return
    }
    if (this.mode === 'dragging') {
      this.lastPt = { ...t }
      this.cb.onDragMove(t.x, t.y)
    }
  }

  onTouchEnd(touches: Point[]): void {
    this.clearTimer()
    if (this.mode === 'pinch') {
      if (touches.length >= 2) return
      this.cb.onPinchEnd()
      if (touches.length === 1) {
        if (this.placementMode) {
          // 放置模式下捏合结束留一指，转为虚影拖动而非平移
          this.mode = 'ghostDrag'
          this.lastPt = { ...touches[0] }
        } else {
          this.mode = 'pan'
          this.lastPt = { ...touches[0] }
        }
      } else {
        this.mode = 'idle'
      }
      return
    }
    if (this.mode === 'ghostDrag') {
      const last = { ...this.lastPt }
      this.mode = 'idle'
      this.cb.onGhostEnd(last.x, last.y)
      return
    }
    if (this.mode === 'dragging') {
      const last = { ...this.lastPt }
      this.mode = 'idle'
      this.cb.onDragEnd(last.x, last.y)
      return
    }
    if (this.mode === 'pan') {
      this.mode = 'idle'
      if (this.cb.onPanEnd) this.cb.onPanEnd()
      return
    }
    if (this.mode === 'maybeTap') {
      const elapsed = this.clock() - this.startTime
      if (elapsed <= TAP_MAX_MS) this.cb.onTap(this.startPt.x, this.startPt.y)
    }
    if (touches.length === 0 || this.mode === 'maybeTap') this.mode = 'idle'
  }

  onTouchCancel(): void {
    this.clearTimer()
    if (this.mode === 'pinch') this.cb.onPinchEnd()
    if (this.mode === 'pan' && this.cb.onPanEnd) this.cb.onPanEnd()
    if (this.mode === 'dragging') this.cb.onDragEnd(this.lastPt.x, this.lastPt.y)
    if (this.mode === 'ghostDrag') this.cb.onGhostEnd(this.lastPt.x, this.lastPt.y)
    this.mode = 'idle'
  }
}
