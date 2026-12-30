import { useMemo } from 'react'
import Taro from '@tarojs/taro'

/**
 * 系统安全区尺寸（单位 px）。
 * 自定义导航（navigationStyle: custom）后，页面会延伸到状态栏下方，
 * 必须用状态栏高度 + 胶囊按钮位置来摆放自绘导航，避免压住微信胶囊。
 */
export interface SystemInsets {
  /** 状态栏高度 */
  statusBarHeight: number
  /** 导航行高度（与胶囊按钮等高，标准算法） */
  navBarHeight: number
  /** 右侧需要为胶囊预留的宽度（含右边距） */
  capsuleRight: number
  /** 顶部总高度 = 状态栏 + 导航行 */
  topBarHeight: number
}

const FALLBACK: SystemInsets = {
  statusBarHeight: 20,
  navBarHeight: 44,
  capsuleRight: 96,
  topBarHeight: 64,
}

export function useSystemInsets(): SystemInsets {
  return useMemo(() => {
    let statusBarHeight = FALLBACK.statusBarHeight
    let windowWidth = 375
    try {
      const info: any =
        typeof (Taro as any).getWindowInfo === 'function'
          ? (Taro as any).getWindowInfo()
          : Taro.getSystemInfoSync()
      if (info) {
        statusBarHeight = Number(info.statusBarHeight) || statusBarHeight
        windowWidth = Number(info.windowWidth) || windowWidth
      }
    } catch (e) {
      // 取不到就用兜底值
    }

    let navBarHeight = FALLBACK.navBarHeight
    let capsuleRight = FALLBACK.capsuleRight
    try {
      const menu: any = (Taro as any).getMenuButtonBoundingClientRect
        ? (Taro as any).getMenuButtonBoundingClientRect()
        : null
      if (menu && menu.height) {
        // 标准算法：导航行高 = (胶囊顶 - 状态栏) * 2 + 胶囊高
        navBarHeight = (menu.top - statusBarHeight) * 2 + menu.height
        capsuleRight = Math.max(76, windowWidth - menu.left + 8)
      }
    } catch (e) {
      // 非小程序环境无胶囊，用兜底值
    }

    return {
      statusBarHeight,
      navBarHeight,
      capsuleRight,
      topBarHeight: statusBarHeight + navBarHeight,
    }
  }, [])
}
