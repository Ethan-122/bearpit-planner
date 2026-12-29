/**
 * 本地持久化（未登录 / 离线兜底）
 * 云端同步在下一阶段接入，本模块接口保持不变，便于替换数据源
 */
import Taro from '@tarojs/taro'
import { LayoutDoc, migrateDoc } from '../core/model'

const STORAGE_KEY = 'bearpit_layout_v1'

export const SAVE_DEBOUNCE_MS = 1500
export const SAVE_LATENCY_MS = 350

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export function loadLocal(): LayoutDoc | null {
  try {
    const raw: any = Taro.getStorageSync(STORAGE_KEY)
    if (!raw) return null
    const obj = typeof raw === 'string' ? JSON.parse(raw) : raw
    return migrateDoc(obj)
  } catch (e) {
    console.warn('[storage] load failed', e)
    return null
  }
}

export function saveLocal(doc: LayoutDoc): boolean {
  try {
    Taro.setStorageSync(STORAGE_KEY, JSON.stringify(doc))
    return true
  } catch (e) {
    console.warn('[storage] save failed', e)
    return false
  }
}

export function clearLocal(): void {
  try {
    Taro.removeStorageSync(STORAGE_KEY)
  } catch (e) {
    console.warn('[storage] clear failed', e)
  }
}

/** 每个用户可保存的方案槽位数 */
export const PLAN_SLOTS = 3

const PLAN_KEY = 'bearpit_plans_v1'
const DRAFT_DIRTY_KEY = 'bearpit_draft_dirty_v1'

export interface PlanSlot {
  name: string
  savedAt: number
  doc: LayoutDoc
}

/** 读取方案槽位（固定 3 个，空槽为 null） */
export function loadPlans(): (PlanSlot | null)[] {
  const empty: (PlanSlot | null)[] = [null, null, null]
  try {
    const raw: any = Taro.getStorageSync(PLAN_KEY)
    if (!raw) return empty
    const arr = typeof raw === 'string' ? JSON.parse(raw) : raw
    return empty.map((_, i) => {
      const item = arr && arr[i]
      if (!item || !item.doc) return null
      // 迁移失败（数据损坏/旧格式）视为空槽，避免把 null 文档交给画布层
      const doc = migrateDoc(item.doc)
      if (!doc) return null
      return {
        name: item.name || `方案${i + 1}`,
        savedAt: Number(item.savedAt) || 0,
        doc,
      }
    })
  } catch (e) {
    console.warn('[storage] load plans failed', e)
    return empty
  }
}

export function savePlans(slots: (PlanSlot | null)[]): boolean {
  try {
    Taro.setStorageSync(PLAN_KEY, JSON.stringify(slots))
    return true
  } catch (e) {
    console.warn('[storage] save plans failed', e)
    return false
  }
}

/**
 * 草稿是否有「尚未保存为方案」的改动
 * null 表示从未记录过（旧版本用户），调用方应视为有未保存内容
 */
export function getDraftDirty(): boolean | null {
  try {
    const v: any = Taro.getStorageSync(DRAFT_DIRTY_KEY)
    if (v === '' || v === undefined || v === null) return null
    return v === true || v === 'true' || v === 1 || v === '1'
  } catch (e) {
    return null
  }
}

export function setDraftDirty(dirty: boolean): void {
  try {
    Taro.setStorageSync(DRAFT_DIRTY_KEY, dirty)
  } catch (e) {
    console.warn('[storage] set draft dirty failed', e)
  }
}

export interface AutoSaver {
  schedule(doc: LayoutDoc): void
  saveNow(doc: LayoutDoc): void
  dispose(): void
}

/** 防抖自动保存（1.5s），并通过回调驱动「保存中/已保存/失败」状态 */
export function createAutoSaver(onStatus: (status: SaveStatus) => void): AutoSaver {
  let timer: any = null
  let disposeTimer: any = null

  const doSave = (doc: LayoutDoc) => {
    onStatus('saving')
    const ok = saveLocal(doc)
    disposeTimer = setTimeout(() => onStatus(ok ? 'saved' : 'error'), SAVE_LATENCY_MS)
  }

  return {
    schedule(doc: LayoutDoc) {
      if (timer != null) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = null
        doSave(doc)
      }, SAVE_DEBOUNCE_MS)
    },
    saveNow(doc: LayoutDoc) {
      if (timer != null) {
        clearTimeout(timer)
        timer = null
      }
      doSave(doc)
    },
    dispose() {
      if (timer != null) clearTimeout(timer)
      if (disposeTimer != null) clearTimeout(disposeTimer)
    },
  }
}
