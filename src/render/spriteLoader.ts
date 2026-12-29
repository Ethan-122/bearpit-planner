/**
 * 组件美术资源加载器
 * 五张 PNG 已抠去背景（透明通道），按画布节点缓存 Image 对象。
 * 小程序 canvas 2d 的 Image 必须由对应 canvas 的 createImage() 创建，
 * 所以交互画布与导出离屏画布各持一套缓存。
 */
import { SpriteKey } from '../core/model'
import pitSrc from '../assets/comps/pit.png'
import bannerSrc from '../assets/comps/banner.png'
import townSrc from '../assets/comps/city2.png'
import mineSrc from '../assets/comps/mine.png'
import mountainSrc from '../assets/comps/mountain.png'
import waterSrc from '../assets/comps/water.png'
import earth1Src from '../assets/comps/earth1.png'
import earth2Src from '../assets/comps/earth2.png'
import earth3Src from '../assets/comps/earth3.png'

const SOURCES: Record<SpriteKey, string> = {
  pit: pitSrc,
  flag: bannerSrc,
  town: townSrc,
  mine: mineSrc,
  mountain: mountainSrc,
  water: waterSrc,
  earth1: earth1Src,
  earth2: earth2Src,
  earth3: earth3Src,
}

const ALL_KEYS: SpriteKey[] = ['pit', 'flag', 'town', 'mine', 'mountain', 'water', 'earth1', 'earth2', 'earth3']

/** 拿到的 src 需要转成小程序可读取的包内路径 */
function toCanvasPath(src: string): string {
  if (!src) return src
  if (/^(https?:|data:|wxfile:|cloud:)/i.test(src)) return src
  if (src.charAt(0) === '/') return src
  return '/' + src.replace(/^\.{1,2}\//, '')
}

interface Entry {
  canvas: any
  images: { [k: string]: any }
  promise: Promise<void>
}

const entries: Entry[] = []

function findEntry(canvas: any): Entry | null {
  for (let i = 0; i < entries.length; i++) {
    if (entries[i].canvas === canvas) return entries[i]
  }
  return null
}

/**
 * 加载（或复用）某画布上的组件图片。
 * 全部成功或失败后 resolve，失败的类型在 get 时返回 null（渲染器退回矢量图标）。
 */
export function loadSprites(canvas: any): Promise<void> {
  if (!canvas) return Promise.resolve()
  const existing = findEntry(canvas)
  if (existing) return existing.promise

  const images: { [k: string]: any } = {}
  const entry: Entry = { canvas, images, promise: Promise.resolve() }
  entries.push(entry)

  const createImage = (): any => {
    if (typeof canvas.createImage === 'function') return canvas.createImage()
    if (typeof Image !== 'undefined') return new Image()
    return null
  }

  const tasks = ALL_KEYS.map(
    (type) =>
      new Promise<void>((resolve) => {
        const img = createImage()
        if (!img) {
          resolve()
          return
        }
        let settled = false
        const done = (ok: boolean) => {
          if (settled) return
          settled = true
          if (ok) images[type] = img
          resolve()
        }
        img.onload = () => done(true)
        img.onerror = () => done(false)
        img.src = toCanvasPath(SOURCES[type])
        // H5 同步命中缓存时不会触发 onload
        if (typeof img.complete === 'boolean' && img.complete && img.width > 0) done(true)
      }),
  )

  entry.promise = Promise.all(tasks).then(() => undefined)
  return entry.promise
}

/** 渲染器取图：未加载完返回 null，调用方退回矢量图标 */
export function getSprite(canvas: any) {
  return (key: SpriteKey): any => {
    const entry = findEntry(canvas)
    if (!entry) return null
    const img = entry.images[key]
    if (!img) return null
    if (typeof img.complete === 'boolean' && !img.complete) return null
    return img.width > 0 && img.height > 0 ? img : null
  }
}
