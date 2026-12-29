import { useState } from 'react'
import Taro from '@tarojs/taro'
import { LayoutDoc } from '../core/model'
import { buildExportImage, openAlbumSetting, saveToAlbum } from '../services/exporter'

/**
 * 导出到相册的完整流程（生成图片 → 保存 → 权限被拒时引导去设置页重试）。
 * 从画布页剥离，页面只负责触发与展示预览。
 *
 * @param getDoc 取当前文档（用取值函数而非文档对象，避免拿到过期快照）
 * @param notify 轻提示
 */
export function useLayoutExport(getDoc: () => LayoutDoc, notify: (msg?: string) => void) {
  const [exporting, setExporting] = useState(false)
  const [preview, setPreview] = useState<string | null>(null)

  /** 相册权限被拒时引导去设置页开启（拒绝后系统不会再弹授权框，只能走 openSetting） */
  const askOpenAlbumSetting = () =>
    new Promise<boolean>((resolve) => {
      Taro.showModal({
        title: '需要相册权限',
        content: '保存图片需要「添加到相册」权限。点击「去设置」开启后会自动重新保存。',
        confirmText: '去设置',
        cancelText: '取消',
        success: (r) => {
          if (!r.confirm) {
            resolve(false)
            return
          }
          openAlbumSetting().then(resolve).catch(() => resolve(false))
        },
        fail: () => resolve(false),
      })
    })

  const doExport = async () => {
    setExporting(true)
    try {
      const image = await buildExportImage(getDoc())
      if (image.tempFilePath) {
        let res = await saveToAlbum(image)
        if (!res.ok && res.denied) {
          const go = await askOpenAlbumSetting()
          if (!go) {
            notify('未获得相册权限，稍后可重新导出')
            return
          }
          res = await saveToAlbum(image)
        }
        notify(res.ok ? '已保存到相册' : res.message || '保存失败')
      } else if (image.dataUrl) {
        setPreview(image.dataUrl)
      }
    } catch (e: any) {
      notify(String(e && e.message ? e.message : '导出失败'))
    } finally {
      setExporting(false)
    }
  }

  /** 导出前先确认，避免误触直接写入相册 */
  const handleExport = () => {
    if (exporting) return
    Taro.showModal({
      title: '导出为图片',
      content: '将当前布局导出为图片并保存到手机相册，是否继续？',
      confirmText: '保存',
      cancelText: '取消',
      success: (r) => {
        if (r.confirm) void doExport()
      },
    })
  }

  return { exporting, preview, clearPreview: () => setPreview(null), handleExport }
}
