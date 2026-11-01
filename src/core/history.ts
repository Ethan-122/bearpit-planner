/**
 * 撤销 / 重做（快照式）
 * 规则：栈底恒为「初始态」（含居中的熊坑），undo 到栈底即停 → 任何情况下不会出现无熊坑
 * 上限 30 步：超出时丢弃最旧一步，并把新的最旧状态作为栈底
 */
import { HISTORY_LIMIT, LayoutDoc, cloneDoc } from './model'

export class History {
  private stack: LayoutDoc[]
  private cursor: number
  private limit: number

  constructor(base: LayoutDoc, limit: number = HISTORY_LIMIT) {
    this.limit = limit
    this.stack = [cloneDoc(base)]
    this.cursor = 0
  }

  /** 记录一次新状态（会截断当前游标之后的重做记录） */
  push(doc: LayoutDoc): void {
    this.stack = this.stack.slice(0, this.cursor + 1)
    this.stack.push(cloneDoc(doc))
    this.cursor = this.stack.length - 1
    while (this.stack.length > this.limit + 1) this.stack.shift()
    this.cursor = this.stack.length - 1
  }

  undo(): LayoutDoc | null {
    if (!this.canUndo) return null
    this.cursor -= 1
    return cloneDoc(this.stack[this.cursor])
  }

  redo(): LayoutDoc | null {
    if (!this.canRedo) return null
    this.cursor += 1
    return cloneDoc(this.stack[this.cursor])
  }

  get canUndo(): boolean {
    return this.cursor > 0
  }

  get canRedo(): boolean {
    return this.cursor < this.stack.length - 1
  }

  /** 已记录的编辑步数（不含栈底） */
  get steps(): number {
    return this.stack.length - 1
  }

  reset(base: LayoutDoc): void {
    this.stack = [cloneDoc(base)]
    this.cursor = 0
  }
}
