import { useEffect, useRef, useState } from 'react'
import { Canvas, View, Text, Image } from '@tarojs/components'
import Taro, { useRouter, useShareAppMessage, useShareTimeline } from '@tarojs/taro'
import {
  CELL,
  Point,
  ViewTransform,
  cellCenter,
  clampPan,
  clampScale,
  clampScaleRubber,
  rotate45,
  screenToCell,
  screenToWorld,
  worldToScreen,
  zoomAt,
} from '../../core/coords'
import { Cell, CompType, LayoutDoc, compAt, createDefaultDoc } from '../../core/model'
import { validatePlacement } from '../../core/rules'
import { GestureMachine } from '../../core/gesture'
import { DragPreview, renderScene } from '../../render/renderer'
import { getSprite, loadSprites } from '../../render/spriteLoader'
import { LayoutStore } from '../../store/store'
import {
  PlanSlot,
  SaveStatus,
  clearLocal,
  createAutoSaver,
  getDraftDirty,
  loadLocal,
  loadPlans,
  savePlans,
  setDraftDirty,
} from '../../services/storage'
import { buildExportImage, openAlbumSetting, saveToAlbum } from '../../services/exporter'
import { SHARE_CODE_SAFE_LEN, decodeDoc, encodeDoc } from '../../services/shareCode'
import TopBar from '../../components/TopBar'
import Toolbar from '../../components/Toolbar'
import PlacePalette from '../../components/PlacePalette'
import NameDialog from '../../components/NameDialog'
import SettingsSheet from '../../components/SettingsSheet'
import PlanSheet from '../../components/PlanSheet'
import GuideSheet from '../../components/GuideSheet'
import './index.scss'

const GUIDE_SEEN_KEY = 'bearpit_guide_seen'

interface DragState {
  id: string
  type: CompType
  offsetC: number
  offsetR: number
  cell: Cell
  valid: boolean
}

export default function Index() {
  const storeRef = useRef<LayoutStore | null>(null)
  if (!storeRef.current) {
    // 每次启动都是全新画布；上次退出时未保存的内容作为草稿，在挂载时询问是否继续编辑
    storeRef.current = new LayoutStore(createDefaultDoc())
  }
  const store = storeRef.current

  // 转发给朋友：path 带上方案码，好友点开可直接载入
  useShareAppMessage(() => {
    const code = encodeDoc(store.doc)
    if (code.length > SHARE_CODE_SAFE_LEN) {
      return {
        title: `熊坑规划工具 · ${store.townCount} 城镇 / ${store.flagCount} 旗帜（布局较大，请在「方案」里复制分享码转发）`,
        path: '/pages/index/index',
      }
    }
    return {
      title: `熊坑规划工具 · ${store.townCount} 城镇 / ${store.flagCount} 旗帜（点开可载入此布局）`,
      path: `/pages/index/index?d=${code}`,
    }
  })
  // 分享到朋友圈
  useShareTimeline(() => {
    const code = encodeDoc(store.doc)
    return {
      title: '熊坑规划工具 · 玩家自制的熊坑布局规划',
      query: code.length <= SHARE_CODE_SAFE_LEN ? `d=${code}` : '',
    }
  })

  const viewRef = useRef<ViewTransform>({ scale: 1, panX: 0, panY: 0 })
  const sizeRef = useRef<{ w: number; h: number }>({ w: 375, h: 667 })
  const canvasRectRef = useRef({ left: 0, top: 0, width: 0, height: 0 })
  const canvasNodeRef = useRef<any>(null)
  const dprRef = useRef(1)
  const ctxRef = useRef<any>(null)
  const spriteGetterRef = useRef<((type: CompType) => any) | null>(null)
  const previewRef = useRef<DragPreview | null>(null)
  const dragRef = useRef<DragState | null>(null)
  const pinchRef = useRef<{ scale0: number; worldMidX: number; worldMidY: number } | null>(null)
  const lastSavedDocRef = useRef<LayoutDoc | null>(store.doc)

  const [tick, setTick] = useState(0)
  const [entered, setEntered] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const pendingRef = useRef<Cell | null>(null)
  const [pendingCell, setPendingState] = useState<Cell | null>(null)
  const setPending = (c: Cell | null) => {
    pendingRef.current = c
    setPendingState(c)
    if (c) {
      const type = pendingTypeRef.current
      if (type) {
        const check = validatePlacement(store.doc, type, c)
        previewRef.current = { type, c: c.c, r: c.r, valid: check.ok }
      }
    } else {
      pendingTypeRef.current = null
      setPendingTypeState(null)
      previewRef.current = null
    }
  }
  const pendingTypeRef = useRef<CompType | null>(null)
  const [pendingType, setPendingTypeState] = useState<CompType | null>(null)
  const [nameTargetId, setNameTargetId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle')
  const [exporting, setExporting] = useState(false)
  const [exportPreview, setExportPreview] = useState<string | null>(null)
  const [plans, setPlans] = useState<(PlanSlot | null)[]>(loadPlans)
  const [planSheetOpen, setPlanSheetOpen] = useState(false)
  const [dirty, setDirty] = useState(false)

  // 好友分享卡片带过来的方案码：先记下来，进入编辑后再询问是否载入（绝不静默覆盖画布）
  const router = useRouter()
  const params: any = router.params || {}
  const sharedCodeRef = useRef<string>(params.d ? String(params.d) : '')

  const saverRef = useRef<ReturnType<typeof createAutoSaver> | null>(null)
  if (!saverRef.current) saverRef.current = createAutoSaver(setSaveStatus)

  /** 当前画布是否有尚未保存为方案的改动 */
  const dirtyRef = useRef(false)
  /** 用户在「是否先保存」里选了保存后，保存完成要接着执行的动作 */
  const afterSaveRef = useRef<(() => void) | null>(null)

  const lastTapRef = useRef<{ x: number; y: number; cell: Cell | null } | null>(null)
  /** 记录最后一次原始触点：t.x/t.y 与 clientX/clientY 两种口径并存，用于自检对比 */
  const basisRef = useRef<{ tx: number; ty: number; cx: number; cy: number } | null>(null)
  /** 临时自检层：把触控点、命中格、视口/位图尺寸画到画布上，用于定位坐标偏差来源 */
  /** 坐标问题已定位并修复，正式预览时关闭；若偏移复现，把它改回 true 即可看到双层十字与参数 */
  const DEBUG_TAP = false

  const drawDebug = (ctx: any) => {
    const t = lastTapRef.current
    const v = viewRef.current
    const s = sizeRef.current
    const canvas = canvasNodeRef.current
    ctx.save()
    const b = basisRef.current
    if (b) {
      const rect = canvasRectRef.current
      const lx = b.cx - rect.left
      const ly = b.cy - rect.top
      // 蓝十字 = 顾问口径 clientX/Y − 布局框
      ctx.strokeStyle = '#2563eb'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(lx - 10, ly)
      ctx.lineTo(lx + 10, ly)
      ctx.moveTo(lx, ly - 10)
      ctx.lineTo(lx, ly + 10)
      ctx.stroke()
    }
    if (t) {
      // 洋红十字 = 手指实际落点（画布坐标）
      ctx.strokeStyle = '#e11d48'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(t.x - 10, t.y)
      ctx.lineTo(t.x + 10, t.y)
      ctx.moveTo(t.x, t.y - 10)
      ctx.lineTo(t.x, t.y + 10)
      ctx.stroke()
      if (t.cell) {
        const wpt = cellCenter(t.cell, store.doc.gridN)
        const pt = worldToScreen(wpt.x, wpt.y, v, s)
        // 青十字 = 命中格中心
        ctx.strokeStyle = '#0891b2'
        ctx.beginPath()
        ctx.moveTo(pt.x - 12, pt.y)
        ctx.lineTo(pt.x + 12, pt.y)
        ctx.moveTo(pt.x, pt.y - 12)
        ctx.lineTo(pt.x, pt.y + 12)
        ctx.stroke()
      }
    }
    const dpr = dprRef.current
    const bw = canvas ? canvas.width : 0
    const bh = canvas ? canvas.height : 0
    const lines = [
      `vpt ${s.w.toFixed(1)}x${s.h.toFixed(1)}  dpr ${dpr}`,
      `bmp ${bw}x${bh}  ratio ${(bw / (s.w * dpr || 1)).toFixed(3)} ${(bh / (s.h * dpr || 1)).toFixed(3)}`,
      `sc ${v.scale.toFixed(3)}  pan ${v.panX.toFixed(1)},${v.panY.toFixed(1)}`,
      t ? `tap ${t.x.toFixed(1)},${t.y.toFixed(1)}  cell ${t.cell ? t.cell.c + ',' + t.cell.r : 'null'}` : 'tap -',
      b ? `raw x,y ${b.tx},${b.ty}  c ${b.cx},${b.cy}  rect ${canvasRectRef.current.left},${canvasRectRef.current.top}` : 'raw -',
    ]
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)'
    ctx.fillRect(0, 0, 320, lines.length * 15 + 10)
    ctx.fillStyle = '#f8fafc'
    ctx.font = '11px sans-serif'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    lines.forEach((l, i) => ctx.fillText(l, 6, 5 + i * 15))
    ctx.restore()
  }

  const draw = () => {
    const ctx = ctxRef.current
    if (!ctx) return
    // 虚影出现后，空格高亮不再显示，避免抢夺注意力
    const focus = pendingTypeRef.current ? null : pendingRef.current
    renderScene(
      ctx,
      {
        doc: store.doc,
        view: viewRef.current,
        selectionId: store.selectedId,
        preview: previewRef.current,
        focusCell: focus,
      },
      sizeRef.current,
      {
        sprite: spriteGetterRef.current || undefined,
        simplified: interactingRef.current,
      },
    )
    if (DEBUG_TAP) drawDebug(ctx)
  }

  /** 手势高频事件合帧：同一帧内的多次移动只重绘一次 */
  const scheduleDraw = () => {
    if (rafRef.current !== null) return
    const canvas: any = canvasNodeRef.current
    const request: ((cb: () => void) => number) | null =
      canvas && typeof canvas.requestAnimationFrame === 'function'
        ? canvas.requestAnimationFrame.bind(canvas)
        : typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame
          : null
    if (!request) {
      draw()
      return
    }
    rafRef.current = request(() => {
      rafRef.current = null
      draw()
    })
  }

  /** 手势结束：退出降级绘制并补一次完整画面（城镇名等） */
  const endInteractionDraw = () => {
    interactingRef.current = false
    draw()
  }

  const refresh = () => {
    draw()
    setTick((t) => t + 1)
  }

  const toast = (message?: string) => {
    if (!message) return
    Taro.showToast({ title: message, icon: 'none', duration: 1800 })
  }

  /**
   * 用布局框尺寸同步画布：位图尺寸必须与 CSS 显示尺寸成 dpr 比例，
   * 否则画面会被纵向/横向拉伸，导致「画出来的格子」与「手指碰到的格子」错位。
   */
  const applyCanvasSize = (w: number, h: number): boolean => {
    if (w <= 0 || h <= 0) return false
    sizeRef.current = { w, h }
    const canvas = canvasNodeRef.current
    if (!canvas) return false
    const dpr = dprRef.current
    const bw = Math.floor(w * dpr)
    const bh = Math.floor(h * dpr)
    const resized = canvas.width !== bw || canvas.height !== bh
    if (canvas.width !== bw) canvas.width = bw
    if (canvas.height !== bh) canvas.height = bh
    const ctx = canvas.getContext('2d')
    if (!ctx) return false
    // 修改 width/height 会重置上下文的变换矩阵，必须重新设置
    if (ctx.setTransform) ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    else {
      if (ctx.resetTransform) ctx.resetTransform()
      ctx.scale(dpr, dpr)
    }
    ctxRef.current = ctx
    return resized
  }

  /** 重新测量画布布局框，并把位图尺寸同步到该尺寸 */
  const measureCanvas = (cb?: (resized: boolean) => void) => {
    Taro.createSelectorQuery()
      .select('#boardCanvas')
      .boundingClientRect((rect: any) => {
        let resized = false
        if (rect && rect.width > 0 && rect.height > 0) {
          canvasRectRef.current = {
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
          }
          resized = applyCanvasSize(rect.width, rect.height)
        }
        if (cb) cb(resized)
      })
      .exec()
  }

  /** 屏幕点 → 未裁剪的格子坐标（越界也返回原值，用于提示边界违规） */
  const rawCell = (px: number, py: number): Cell => {
    const world = screenToWorld(px, py, viewRef.current, sizeRef.current)
    const half = (store.doc.gridN * CELL) / 2
    return {
      c: Math.floor((world.x + half) / CELL),
      r: Math.floor((world.y + half) / CELL),
    }
  }

  const gestureRef = useRef<GestureMachine | null>(null)
  /** 手势进行中（降级绘制，跳过文字排版） */
  const interactingRef = useRef(false)
  /** 已排队的动画帧 id，避免一帧内重复重绘 */
  const rafRef = useRef<number | null>(null)
  if (!gestureRef.current) {
    gestureRef.current = new GestureMachine({
      onPan: (dx, dy) => {
        const v = viewRef.current
        viewRef.current = clampPan(
          { ...v, panX: v.panX + dx, panY: v.panY + dy },
          sizeRef.current,
          store.doc.gridN,
        )
        interactingRef.current = true
        scheduleDraw()
      },
      onPanEnd: () => {
        endInteractionDraw()
      },
      onPinchStart: (mx, my) => {
        interactingRef.current = true
        const world = screenToWorld(mx, my, viewRef.current, sizeRef.current)
        pinchRef.current = {
          scale0: viewRef.current.scale,
          worldMidX: world.x,
          worldMidY: world.y,
        }
      },
      onPinch: (factor, mx, my) => {
        const p = pinchRef.current
        if (!p) return
        const scale = clampScaleRubber(p.scale0 * factor)
        const r = rotate45(p.worldMidX, p.worldMidY)
        const s = sizeRef.current
        viewRef.current = clampPan(
          {
            scale,
            panX: mx - s.w / 2 - scale * r.x,
            panY: my - s.h / 2 - scale * r.y,
          },
          s,
          store.doc.gridN,
        )
        scheduleDraw()
      },
      onPinchEnd: () => {
        const v = viewRef.current
        const snapped = clampScale(v.scale)
        if (snapped !== v.scale) {
          viewRef.current = { ...v, scale: snapped }
        }
        pinchRef.current = null
        endInteractionDraw()
        setTick((t) => t + 1)
      },
      onLongPress: (x, y) => {
        const cell = screenToCell(x, y, viewRef.current, sizeRef.current, store.doc.gridN)
        if (!cell) return false
        const comp = compAt(store.doc, cell)
        if (!comp) return false
        dragRef.current = {
          id: comp.id,
          type: comp.type,
          offsetC: cell.c - comp.c,
          offsetR: cell.r - comp.r,
          cell: { c: comp.c, r: comp.r },
          valid: true,
        }
        previewRef.current = { type: comp.type, c: comp.c, r: comp.r, valid: true }
        store.select(comp.id)
        setPending(null)
        refresh()
        return true
      },
      onDragMove: (x, y) => {
        const drag = dragRef.current
        if (!drag) return
        const raw = rawCell(x, y)
        const target = { c: raw.c - drag.offsetC, r: raw.r - drag.offsetR }
        const check = validatePlacement(store.doc, drag.type, target, drag.id)
        drag.cell = target
        drag.valid = check.ok
        previewRef.current = { type: drag.type, c: target.c, r: target.r, valid: check.ok }
        // 与平移一致：合帧重绘 + 降级绘制（跳过城镇名排版），丢手后补一次完整画面
        interactingRef.current = true
        scheduleDraw()
      },
      onDragEnd: () => {
        const drag = dragRef.current
        dragRef.current = null
        previewRef.current = null
        if (!drag) return
        if (drag.valid) {
          const res = store.move(drag.id, drag.cell)
          if (!res.ok) toast(res.message)
        } else {
          const check = validatePlacement(store.doc, drag.type, drag.cell, drag.id)
          toast(check.message)
        }
        endInteractionDraw()
      },
      onTap: (x, y) => {
        const cell = screenToCell(x, y, viewRef.current, sizeRef.current, store.doc.gridN)
        lastTapRef.current = { x, y, cell }
        if (!cell) {
          setPending(null)
          store.select(null)
          refresh()
          return
        }
        const comp = compAt(store.doc, cell)
        if (comp) {
          setPending(null)
          if (store.selectedId === comp.id && comp.type === 'town') {
            setNameTargetId(comp.id)
          } else {
            store.select(comp.id)
          }
          refresh()
          return
        }
        const cur = pendingRef.current
        if (cur && cur.c === cell.c && cur.r === cell.r) {
          setPending(null)
          refresh()
          return
        }
        store.select(null)
        setPending(cell)
        refresh()
      },
      onGhostMove: (x, y) => {
        const cell = screenToCell(x, y, viewRef.current, sizeRef.current, store.doc.gridN)
        if (!cell) return
        setPending(cell)
        interactingRef.current = true
        scheduleDraw()
      },
      onGhostEnd: () => {
        // 虚影拖动结束：虚影留在原位，落位由「√」按钮触发
        endInteractionDraw()
        setTick((t) => t + 1)
      },
    })
  }

  useEffect(() => {
    const onStoreChange = (event: { doc: LayoutDoc }) => {
      // 若有待确认的组件，文档变化后需重新校验虚影是否仍可放置
      const type = pendingTypeRef.current
      const cell = pendingRef.current
      if (type && cell) {
        const check = validatePlacement(event.doc, type, cell)
        previewRef.current = { type, c: cell.c, r: cell.r, valid: check.ok }
      }
      refresh()
      if (event.doc !== lastSavedDocRef.current) {
        lastSavedDocRef.current = event.doc
        saverRef.current!.schedule(event.doc)
        // 有实际改动：标记为「未保存为方案」，退出/切换前会提醒保存
        dirtyRef.current = true
        setDirty(true)
        setDraftDirty(true)
      }
    }
    const unsubscribe = store.subscribe(onStoreChange)

    const sys: any = (Taro as any).getWindowInfo ? (Taro as any).getWindowInfo() : Taro.getSystemInfoSync()
    // 位图分辨率上限 2x：3x 与 2x 在手机上几乎无差别，但每帧填充像素多出一倍有余
    dprRef.current = Math.min(sys.pixelRatio || 1, 2)

    // 主动在菜单里展示「转发」「分享到朋友圈」（部分基础库默认只显示转发）
    const showShareMenu = (Taro as any).showShareMenu
    if (typeof showShareMenu === 'function') {
      const p = showShareMenu.call(Taro, { menus: ['shareAppMessage', 'shareTimeline'] })
      if (p && typeof p.catch === 'function') p.catch(() => {})
    }

    const tryInit = (retry: number) => {
      Taro.createSelectorQuery()
        .select('#boardCanvas')
        .fields({ node: true })
        .exec((res: any) => {
          const info = res && res[0]
          let canvas: any = info && info.node
          if (!canvas && typeof document !== 'undefined') {
            const el: any = document.querySelector('#boardCanvas')
            if (el) canvas = el.tagName === 'CANVAS' ? el : el.querySelector('canvas')
          }
          if (!canvas) {
            if (retry > 0) setTimeout(() => tryInit(retry - 1), 120)
            return
          }
          canvasNodeRef.current = canvas
          // 组件美术资源加载完成后重绘（未就绪时渲染器会自动退回矢量图标）
          loadSprites(canvas).then(() => {
            spriteGetterRef.current = getSprite(canvas)
            if (ctxRef.current) draw()
          })
          // 尺寸一律以 layout 框为准（不要用 windowHeight，它含导航栏，会让位图被拉伸）
          measureCanvas(() => {
            if (canvasRectRef.current.width <= 0) {
              applyCanvasSize(sys.windowWidth, sys.windowHeight)
            }
            refresh()
          })
        })
    }
    tryInit(5)

    // 横竖屏切换 / 折叠屏展开 / 键盘收起后，布局框会变，必须重新测量
    const onResize = () => {
      measureCanvas(() => {
        if (ctxRef.current) refresh()
      })
    }
    const anyTaro = Taro as any
    if (typeof anyTaro.onWindowResize === 'function') anyTaro.onWindowResize(onResize)

    return () => {
      unsubscribe()
      if (typeof anyTaro.offWindowResize === 'function') anyTaro.offWindowResize(onResize)
      // 不使用可选链：微信预览编译不支持 ?. 语法
      if (saverRef.current) saverRef.current.dispose()
      if (gestureRef.current) gestureRef.current.onTouchCancel()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 进入操作界面后，首次使用自动弹出操作指南
  useEffect(() => {
    if (!entered) return
    try {
      if (!Taro.getStorageSync(GUIDE_SEEN_KEY)) {
        setGuideOpen(true)
        Taro.setStorageSync(GUIDE_SEEN_KEY, '1')
      }
    } catch (e) {
      setGuideOpen(true)
    }
  }, [entered])

  // 待确认组件变化时，同步手势机的放置模式：有虚影时单指拖动虚影，否则正常平移/点击
  useEffect(() => {
    if (gestureRef.current) {
      gestureRef.current.setPlacementMode(!!pendingType)
    }
  }, [pendingType])

  const restoreCheckedRef = useRef(false)

  /** 进入熊坑规划后再询问是否恢复上次未保存的草稿（落地页保持干净，便于后续扩展其他功能） */
  const maybeRestoreDraft = () => {
    if (restoreCheckedRef.current) return
    restoreCheckedRef.current = true
    const draft = loadLocal()
    const hasContent = !!draft && draft.comps.length > 1
    if (!hasContent) {
      setDraftDirty(false)
      return
    }
    // false = 草稿内容已经保存成方案；null 表示旧版本用户（从未记录过标记）
    if (getDraftDirty() === false) return
    Taro.showModal({
      title: '发现未保存的布局',
      content: '上次退出前有一份未保存的画布，是否继续编辑？',
      confirmText: '继续编辑',
      cancelText: '丢弃',
      success: (r) => {
        if (r.confirm) {
          store.load(draft as any)
          lastSavedDocRef.current = store.doc
          dirtyRef.current = true
          setDirty(true)
          refresh()
        } else {
          clearLocal()
          setDraftDirty(false)
        }
      },
    })
  }

  const handleEnter = () => {
    // 让卡片按下反馈（变暗 + 微缩）完整播放后再切换页面，给用户明确的「被点中」确认感
    setTimeout(() => {
      setEntered(true)
      // 进入后重新测量画布尺寸，避免初始测量时布局未稳定
      measureCanvas((resized) => {
        if (resized) refresh()
      })
      setTimeout(() => {
        measureCanvas((resized) => {
          if (resized || !ctxRef.current) refresh()
        })
      }, 120)
      // 进入编辑后才询问：优先处理好友分享的布局，否则询问是否恢复上次未保存的草稿
      if (sharedCodeRef.current) {
        promptSharedLayout()
      } else {
        maybeRestoreDraft()
      }
    }, 180)
  }

  /** 载入一份文档并把视图复位（分享/导入共用） */
  const applyLoadedDoc = (doc: LayoutDoc) => {
    store.load(doc)
    lastSavedDocRef.current = store.doc
    viewRef.current = { ...viewRef.current, scale: 1, panX: 0, panY: 0 }
    measureCanvas(() => {
      viewRef.current = clampPan(viewRef.current, sizeRef.current, store.doc.gridN)
      refresh()
    })
  }

  /** 好友分享的布局：二次确认后才覆盖画布 */
  const promptSharedLayout = () => {
    const code = sharedCodeRef.current
    sharedCodeRef.current = ''
    const res = decodeDoc(code)
    if (!res.ok) {
      toast(`分享的布局无法打开：${res.error}`)
      maybeRestoreDraft()
      return
    }
    Taro.showModal({
      title: '好友分享的布局',
      content: `载入后会覆盖当前画布（已保存的方案不受影响）。`,
      confirmText: '载入',
      cancelText: '忽略',
      success: (r) => {
        if (!r.confirm) {
          maybeRestoreDraft()
          return
        }
        applyLoadedDoc(res.doc)
        // 分享来的布局属于「未保存」，退出前会提醒存成方案
        dirtyRef.current = true
        setDirty(true)
        setDraftDirty(true)
        toast('已载入分享的布局')
      },
    })
  }

  // 触控坐标：只认画布相对坐标 t.x / t.y（微信 canvas 触摸事件的原生口径，
  // 与 canvas 内部绘制坐标系完全一致）。clientX/clientY 与 boundingClientRect
  // 的基准在微信里并不等价（导航栏/状态栏差异），不可混用。
  // H5 端 Touch 没有 x/y，才退回 clientX - 布局框。
  const toPts = (touches: any[]): Point[] => {
    const rect = canvasRectRef.current
    const list = Array.from(touches || [])
    if (list.length > 0) {
      const t0: any = list[0]
      basisRef.current = {
        tx: t0.x,
        ty: t0.y,
        cx: t0.clientX,
        cy: t0.clientY,
      }
    }
    return list.map((t: any) => {
      if (typeof t.x === 'number' && typeof t.y === 'number') {
        return { x: t.x, y: t.y }
      }
      return { x: (t.clientX || 0) - rect.left, y: (t.clientY || 0) - rect.top }
    })
  }

  const gesture = () => gestureRef.current!

  const pickType = (type: CompType) => {
    const cell = pendingRef.current
    if (!cell) return
    pendingTypeRef.current = type
    setPendingTypeState(type)
    const check = validatePlacement(store.doc, type, cell)
    previewRef.current = { type, c: cell.c, r: cell.r, valid: check.ok }
    refresh()
  }

  /** 确认放置：此时才真正调用 store.add（内部做碰撞校验） */
  const confirmPlacement = () => {
    const cell = pendingRef.current
    const type = pendingTypeRef.current
    if (!cell || !type) return
    const res = store.add(type, cell)
    if (!res.ok) {
      toast(res.message)
      return
    }
    pendingTypeRef.current = null
    setPendingTypeState(null)
    previewRef.current = null
    setPending(null)
    refresh()
  }

  /** 取消当前组件选择，回到组件列表（不清空选中格） */
  const cancelPlacement = () => {
    pendingTypeRef.current = null
    setPendingTypeState(null)
    previewRef.current = null
    refresh()
  }

  const handleDelete = () => {
    if (!store.selectedId) return
    const res = store.remove(store.selectedId)
    if (!res.ok) toast(res.message)
    refresh()
  }

  const handleClear = () => {
    Taro.showModal({
      title: '清空画布',
      content: '将移除除熊坑外的全部组件，熊坑位置保留。确定继续？',
      confirmText: '清空',
      success: (r) => {
        if (!r.confirm) return
        store.clearOthers()
        refresh()
      },
    })
  }

  const handleReset = () => {
    guardUnsaved(() => {
      Taro.showModal({
        title: '新建空画布',
        content: '熊坑将回到中心格，其余组件全部清空。确定继续？',
        confirmText: '新建',
        success: (r) => {
          if (!r.confirm) return
          store.resetCanvas()
          viewRef.current = { scale: 1, panX: 0, panY: 0 }
          refresh()
        },
      })
    }, '新建会清空当前画布，是否先保存为方案？')
  }

  /** 保存为方案后：清掉「未保存」标记与草稿 */
  const markSaved = () => {
    dirtyRef.current = false
    setDirty(false)
    setDraftDirty(false)
  }

  /** 有未保存改动时先询问是否保存，再执行后续动作（退出 / 新建 / 载入方案） */
  const guardUnsaved = (next: () => void, content = '当前画布还未保存为方案，是否先保存？') => {
    if (!dirtyRef.current) {
      next()
      return
    }
    Taro.showModal({
      title: '有未保存的布局',
      content,
      confirmText: '去保存',
      cancelText: '不保存',
      success: (r) => {
        if (r.confirm) {
          afterSaveRef.current = next
          setPlanSheetOpen(true)
        } else {
          next()
        }
      },
    })
  }

  const handleSavePlan = (index: number) => {
    const slot = plans[index]
    const doSave = () => {
      const next = plans.slice()
      const name = next[index] ? next[index]!.name : `方案${index + 1}`
      next[index] = {
        name,
        savedAt: Date.now(),
        doc: JSON.parse(JSON.stringify(store.doc)),
      }
      if (!savePlans(next)) {
        toast('保存失败')
        return
      }
      setPlans(next)
      markSaved()
      clearLocal()
      setPlanSheetOpen(false)
      toast(`已保存到 ${name}`)
      const pending = afterSaveRef.current
      afterSaveRef.current = null
      if (pending) pending()
    }
    // 已有内容的槽位先确认，避免误触把原方案覆盖掉
    if (slot) {
      Taro.showModal({
        title: '保存方案',
        content: `「${slot.name}」已有内容，确定用当前画布覆盖保存？`,
        confirmText: '保存',
        cancelText: '取消',
        success: (r) => {
          if (r.confirm) doSave()
        },
      })
      return
    }
    doSave()
  }

  const handleLoadPlan = (index: number) => {
    const slot = plans[index]
    if (!slot) return
    guardUnsaved(() => {
      store.load(slot.doc)
      lastSavedDocRef.current = store.doc
      markSaved()
      clearLocal()
      setPlanSheetOpen(false)
      viewRef.current = { ...viewRef.current, scale: 1, panX: 0, panY: 0 }
      measureCanvas(() => {
        viewRef.current = clampPan(viewRef.current, sizeRef.current, store.doc.gridN)
        refresh()
      })
      toast(`已载入 ${slot.name}`)
    }, `载入「${slot.name}」会覆盖当前画布，是否先保存当前内容？`)
  }

  const handleRenamePlan = (index: number) => {
    const slot = plans[index]
    if (!slot) return
    const anyTaro = Taro as any
    anyTaro.showModal({
      title: '方案名称',
      editable: true,
      placeholderText: '例如：主盟 / 分盟',
      content: slot.name,
      success: (r: any) => {
        if (!r.confirm) return
        const name = String(r.content || '').trim().slice(0, 12)
        if (!name || name === slot.name) return
        const next = plans.slice()
        next[index] = { ...slot, name }
        if (savePlans(next)) {
          setPlans(next)
          toast('已改名')
        } else {
          toast('保存失败')
        }
      },
    })
  }

  const handleDeletePlan = (index: number) => {
    const slot = plans[index]
    if (!slot) return
    Taro.showModal({
      title: '删除方案',
      content: `确定删除「${slot.name}」？删除后无法恢复。`,
      confirmText: '删除',
      success: (r) => {
        if (!r.confirm) return
        const next = plans.slice()
        next[index] = null
        if (savePlans(next)) {
          setPlans(next)
          toast('已删除')
        } else {
          toast('删除失败')
        }
      },
    })
  }

  /** 把某个方案复制成方案码（发给好友 / 跨设备迁移） */
  const handleCopyCode = (index: number) => {
    const slot = plans[index]
    if (!slot) return
    const code = encodeDoc(slot.doc)
    Taro.setClipboardData({ data: code })
      .then(() => {
        toast(code.length > SHARE_CODE_SAFE_LEN ? '方案码已复制（较长，建议直接粘贴发送）' : '方案码已复制，发给好友即可导入')
      })
      .catch(() => toast('复制失败，请重试'))
  }

  /** 从剪贴板粘贴方案码导入：解析成功且用户确认后才覆盖画布 */
  const handleImportCode = () => {
    Taro.getClipboardData({
      success: (r: any) => {
        const text = String((r && r.data) || '')
        const res = decodeDoc(text)
        if (!res.ok) {
          toast(`导入失败：${res.error}`)
          return
        }
        const doc = res.doc
        Taro.showModal({
          title: '导入分享方案',
          content: `${doc.gridN}×${doc.gridN} · ${doc.comps.length} 个组件，导入后会覆盖当前画布。`,
          confirmText: '导入',
          cancelText: '取消',
          success: (m) => {
            if (!m.confirm) return
            guardUnsaved(
              () => {
                applyLoadedDoc(doc)
                markSaved()
                clearLocal()
                setPlanSheetOpen(false)
                toast('已导入分享方案')
              },
              '导入会覆盖当前画布，是否先把当前内容保存为方案？',
            )
          },
        })
      },
      fail: () => toast('读取剪贴板失败，请先复制方案码'),
    })
  }

  const handlePickGrid = (n: number) => {
    const res = store.setGridN(n)
    if (!res.ok) toast(res.message)
    // 切换网格后重新测量画布，并让视图重新钳制，保证坐标基准与画面一致
    measureCanvas(() => {
      viewRef.current = clampPan(viewRef.current, sizeRef.current, store.doc.gridN)
      refresh()
    })
  }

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
      const image = await buildExportImage(store.doc)
      if (image.tempFilePath) {
        let res = await saveToAlbum(image)
        if (!res.ok && res.denied) {
          const go = await askOpenAlbumSetting()
          if (!go) {
            toast('未获得相册权限，稍后可重新导出')
            return
          }
          res = await saveToAlbum(image)
        }
        toast(res.ok ? '已保存到相册' : res.message || '保存失败')
      } else if (image.dataUrl) {
        setExportPreview(image.dataUrl)
      }
    } catch (e: any) {
      toast(String(e && e.message ? e.message : '导出失败'))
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

  const selection = store.doc.comps.find((c) => c.id === store.selectedId)
  const nameTarget = store.doc.comps.find((c) => c.id === nameTargetId)

  // H5 端用鼠标模拟手势；CanvasProps 未声明这些事件，故整体以 any 透传
  const localPt = (e: any) => {
    const rect = canvasRectRef.current
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }
  const desktopProps: any = {
    onMouseDown: (e: any) => gesture().onTouchStart([localPt(e)]),
    onMouseMove: (e: any) => {
      if (e.buttons) gesture().onTouchMove([localPt(e)])
    },
    onMouseUp: (e: any) => gesture().onTouchEnd([localPt(e)]),
    onWheel: (e: any) => {
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12
      viewRef.current = zoomAt(
        viewRef.current,
        sizeRef.current,
        store.doc.gridN,
        localPt(e),
        viewRef.current.scale * factor,
      )
      draw()
      setTick((t) => t + 1)
    },
  }

  return (
    <View className='page'>
      <Canvas
        type='2d'
        id='boardCanvas'
        canvasId='boardCanvas'
        className='board'
        disableScroll
        onTouchStart={(e: any) => gesture().onTouchStart(toPts(e.touches))}
        onTouchMove={(e: any) => gesture().onTouchMove(toPts(e.touches))}
        onTouchEnd={(e: any) => gesture().onTouchEnd(toPts(e.touches))}
        onTouchCancel={() => gesture().onTouchCancel()}
        {...desktopProps}
      />

      <TopBar
        flagCount={store.flagCount}
        townCount={store.townCount}
        saveStatus={saveStatus}
        dirty={dirty}
        onBack={() => {
          setPending(null)
          guardUnsaved(
            () => setEntered(false),
            '当前画布还未保存为方案，退出编辑前是否先保存？',
          )
        }}
      />

      <Toolbar
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        hasSelection={!!selection}
        exporting={exporting}
        onUndo={() => {
          store.undo()
          refresh()
        }}
        onRedo={() => {
          store.redo()
          refresh()
        }}
        onDelete={handleDelete}
        onClear={handleClear}
        onReset={handleReset}
        onSettings={() => setSettingsOpen(true)}
        onGuide={() => setGuideOpen(true)}
        onExport={handleExport}
        onPlans={() => setPlanSheetOpen(true)}
      />

      {pendingCell && (
        <PlacePalette
          cell={pendingCell}
          pendingType={pendingType}
          onPick={pickType}
          onConfirm={confirmPlacement}
          onBack={cancelPlacement}
          onCancel={() => {
            setPending(null)
            refresh()
          }}
        />
      )}

      {nameTarget && (
        <NameDialog
          initial={nameTarget.name || ''}
          onCancel={() => setNameTargetId(null)}
          onConfirm={(name) => {
            store.rename(nameTarget.id, name)
            setNameTargetId(null)
            refresh()
          }}
        />
      )}

      {settingsOpen && (
        <SettingsSheet
          gridN={store.doc.gridN}
          showMask={store.doc.showMask}
          onPickGrid={handlePickGrid}
          onToggleMask={() => {
            store.toggleMask()
            refresh()
          }}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {exportPreview && (
        <View className='export-mask' onClick={() => setExportPreview(null)}>
          <View className='export-card' onClick={(e) => e.stopPropagation()}>
            <View className='export-card__head'>
              <Text className='export-card__title'>导出预览</Text>
              <Text className='export-card__close' onClick={() => setExportPreview(null)}>
                关闭
              </Text>
            </View>
            <Image className='export-card__img' src={exportPreview} mode='widthFix' />
            <Text className='export-card__hint'>小程序端导出后直接保存到手机相册</Text>
          </View>
        </View>
      )}

      {tick >= 0 && selection && !pendingCell && (
        <Text className='selection-tip'>已选中：{selection.type === 'pit' ? '熊坑' : selection.type === 'flag' ? '联盟旗帜' : selection.type === 'town' ? '城镇' : selection.type === 'mine' ? '联盟矿场' : selection.type === 'mountain' ? '山体' : '水域'}</Text>
      )}

      {planSheetOpen && (
        <PlanSheet
          slots={plans}
          dirty={dirty}
          onSave={handleSavePlan}
          onLoad={handleLoadPlan}
          onRename={handleRenamePlan}
          onDelete={handleDeletePlan}
          onCopyCode={handleCopyCode}
          onImport={handleImportCode}
          onClose={() => {
            // 用户放弃「先保存再执行」的流程时，丢掉挂起的动作
            afterSaveRef.current = null
            setPlanSheetOpen(false)
          }}
        />
      )}

      {guideOpen && <GuideSheet onClose={() => setGuideOpen(false)} />}

      {!entered && (
        <View className='landing'>
          {/* 顶部问候区 */}
          <View className='landing__hero'>
            <View className='landing__hero-text'>
              <Text className='landing__hero-title'>热爱生活，热爱游戏</Text>
              <Text className='landing__hero-sub'>又是为爱发电的一天 ~</Text>
            </View>
            <View className='landing__avatar'>
              <Text className='landing__avatar-emoji'>🐻</Text>
            </View>
          </View>

          {/* 功能入口气泡 */}
          <View className='landing__cards'>
            <View className='landing__card landing__card--primary' onClick={handleEnter}>
              <View className='landing__card-icon landing__card-icon--bear'>
                <Text className='landing__card-emoji'>🐻</Text>
              </View>
              <View className='landing__card-body'>
                <Text className='landing__card-title'>熊坑规划</Text>
                <Text className='landing__card-desc'>等轴测布局 · 圈层配色 · 高清导出</Text>
              </View>
              <View className='landing__card-arrow'>›</View>
            </View>

            <View className='landing__card landing__card--disabled'>
              <View className='landing__card-icon landing__card-icon--tool'>
                <Text className='landing__card-emoji'>🎨</Text>
              </View>
              <View className='landing__card-body'>
                <Text className='landing__card-title'>图案设计</Text>
                <Text className='landing__card-desc'>旗帜设计 · 创意图案</Text>
              </View>
              <View className='landing__card-badge'>开发中</View>
            </View>
          </View>

          {/* 底部声明 */}
          <Text className='landing__foot'>玩家自制工具</Text>
        </View>
      )}
    </View>
  )
}
