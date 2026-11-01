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
