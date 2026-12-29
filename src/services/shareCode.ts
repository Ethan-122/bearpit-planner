/**
 * 方案码：把布局编码成一段纯 ASCII 短文本，用于「复制/粘贴」和分享卡片 path 参数。
 * 纯函数，不依赖 Taro / DOM，可在小程序与 H5 共用。
 *
 * 格式：BP1.<gridN36>.<showMask 0|1>.<item>~<item>~...~.<校验和36>
 * item：<类型字符><列 base36 两位><行 base36 两位>[_<名字 base64url>]
 */
import {
  COMP_SPECS,
  CompType,
  DATA_VERSION,
  DEFAULT_EARTH_RANGE_MODE,
  EarthTier,
  GRID_SIZES,
  LayoutDoc,
  PlacedComp,
  TOWN_NAME_MAX,
  makeId,
} from '../core/model'

const PREFIX = 'BP1'
const ITEM_SEP = '~'
/** 分享卡片 path 的安全上限，超过后调用方应改用复制方案码 */
export const SHARE_CODE_SAFE_LEN = 900

const TYPE_CHARS: Record<CompType, string> = {
  pit: 'p',
  flag: 'f',
  town: 't',
  mine: 'M',
  mountain: 'm',
  water: 'w',
}

const CHAR_TYPES: Record<string, CompType> = {
  p: 'pit',
  f: 'flag',
  t: 'town',
  M: 'mine',
  m: 'mountain',
  w: 'water',
}

/** 地球（城镇装扮）用 A–F 表示一至六阶，避免与普通城镇 t 冲突 */
const EARTH_CHARS = ['A', 'B', 'C', 'D', 'E', 'F']
const CHAR_EARTH: Record<string, EarthTier> = {
  A: 1,
  B: 2,
  C: 3,
  D: 4,
  E: 5,
  F: 6,
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function utf8Encode(str: string): number[] {
  const out: number[] = []
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i)
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const low = str.charCodeAt(i + 1)
      if (low >= 0xdc00 && low <= 0xdfff) {
        code = 0x10000 + ((code - 0xd800) << 10) + (low - 0xdc00)
        i += 1
      }
    }
    if (code < 0x80) {
      out.push(code)
    } else if (code < 0x800) {
      out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f))
    } else if (code < 0x10000) {
      out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f))
    } else {
      out.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f),
      )
    }
  }
  return out
}

function utf8Decode(bytes: number[]): string {
  let out = ''
  let i = 0
  while (i < bytes.length) {
    const b = bytes[i]
    let code = 0
    let len = 1
    if (b < 0x80) {
      code = b
    } else if ((b & 0xe0) === 0xc0) {
      code = b & 0x1f
      len = 2
    } else if ((b & 0xf0) === 0xe0) {
      code = b & 0x0f
      len = 3
    } else if ((b & 0xf8) === 0xf0) {
      code = b & 0x07
      len = 4
    } else {
      throw new Error('bad utf8')
    }
    if (i + len > bytes.length) throw new Error('bad utf8')
    for (let k = 1; k < len; k++) {
      const cb = bytes[i + k]
      if ((cb & 0xc0) !== 0x80) throw new Error('bad utf8')
      code = (code << 6) | (cb & 0x3f)
    }
    if (code > 0xffff) {
      const v = code - 0x10000
      out += String.fromCharCode(0xd800 + (v >> 10), 0xdc00 + (v & 0x3ff))
    } else {
      out += String.fromCharCode(code)
    }
    i += len
  }
  return out
}

function b64Encode(str: string): string {
  const bytes = utf8Encode(str)
  let out = ''
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i]
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : -1
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : -1
    out += B64[b0 >> 2]
    out += B64[((b0 & 0x03) << 4) | ((b1 >= 0 ? b1 : 0) >> 4)]
    if (b1 >= 0) out += B64[((b1 & 0x0f) << 2) | ((b2 >= 0 ? b2 : 0) >> 6)]
    if (b2 >= 0) out += B64[b2 & 0x3f]
  }
  return out
}

function b64Decode(str: string): string {
  const bytes: number[] = []
  let buffer = 0
  let bits = 0
  for (let i = 0; i < str.length; i++) {
    const v = B64.indexOf(str[i])
    if (v < 0) throw new Error('bad base64')
    buffer = (buffer << 6) | v
    bits += 6
    if (bits >= 8) {
      bits -= 8
      bytes.push((buffer >> bits) & 0xff)
    }
  }
  return utf8Decode(bytes)
}

function checksum(str: string): string {
  let h = 0
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) % 65536
  }
  return h.toString(36)
}

function coord(n: number): string {
  return n.toString(36).padStart(2, '0')
}

/** 把布局编码成方案码 */
export function encodeDoc(doc: LayoutDoc): string {
  const items = doc.comps.map((comp) => {
    const ch =
      comp.type === 'town' && comp.earthTier != null
        ? EARTH_CHARS[comp.earthTier - 1]
        : TYPE_CHARS[comp.type]
    let s = `${ch}${coord(comp.c)}${coord(comp.r)}`
    if (comp.type === 'town' && comp.name) s += `_${b64Encode(comp.name)}`
    return s
  })
  const body = `${PREFIX}.${doc.gridN.toString(36)}.${doc.showMask ? '1' : '0'}.${items.join(ITEM_SEP)}`
  return `${body}.${checksum(body)}`
}

export interface DecodeSuccess {
  ok: true
  doc: LayoutDoc
}

export interface DecodeFailure {
  ok: false
  error: string
}

export type DecodeResult = DecodeSuccess | DecodeFailure

function fail(error: string): DecodeFailure {
  return { ok: false, error }
}

/** 解析方案码；任何不合法内容都拒绝，避免脏数据进入画布 */
export function decodeDoc(code: string): DecodeResult {
  if (!code) return fail('方案码为空')
  const text = code.trim().replace(/\s+/g, '')
  if (!text.startsWith(`${PREFIX}.`)) return fail('不是有效的方案码')

  const lastDot = text.lastIndexOf('.')
  if (lastDot < 0) return fail('方案码格式错误')
  const body = text.slice(0, lastDot)
  const crc = text.slice(lastDot + 1)
  if (checksum(body) !== crc) return fail('方案码不完整或已损坏')

  const parts = body.split('.')
  if (parts.length !== 4) return fail('方案码格式错误')
  const gridN = parseInt(parts[1], 36)
  if (!GRID_SIZES.includes(gridN)) return fail('网格规格无效')
  const showMask = parts[2] === '1'

  const rawItems = parts[3] ? parts[3].split(ITEM_SEP) : []
  if (rawItems.length === 0) return fail('方案码没有组件')
  if (rawItems.length > 300) return fail('组件过多')

  const comps: PlacedComp[] = []
  const occupied = new Set<string>()
  let pitCount = 0

  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i]
    if (item.length < 5) return fail('组件数据无效')
    let type = CHAR_TYPES[item[0]]
    let earthTier: EarthTier | undefined
    if (!type && CHAR_EARTH[item[0]] !== undefined) {
      type = 'town'
      earthTier = CHAR_EARTH[item[0]]
    }
    if (!type) return fail('组件类型无效')
    const c = parseInt(item.slice(1, 3), 36)
    const r = parseInt(item.slice(3, 5), 36)
    if (!Number.isFinite(c) || !Number.isFinite(r)) return fail('组件坐标无效')

    const spec = COMP_SPECS[type]
    if (c < 0 || r < 0 || c + spec.w > gridN || r + spec.h > gridN) {
      return fail('组件超出网格范围')
    }

    // 重叠校验
    for (let dc = 0; dc < spec.w; dc++) {
      for (let dr = 0; dr < spec.h; dr++) {
        const key = `${c + dc},${r + dr}`
        if (occupied.has(key)) return fail('组件位置重叠')
        occupied.add(key)
      }
    }

    let name: string | undefined
    if (item.length > 5) {
      if (item[5] !== '_') return fail('组件数据无效')
      if (type !== 'town') return fail('只有城镇可以带名称')
      try {
        name = b64Decode(item.slice(6))
      } catch (e) {
        return fail('城镇名称编码无效')
      }
      if (!name || name.length > TOWN_NAME_MAX) return fail('城镇名称长度无效')
    }

    if (type === 'pit') {
      pitCount += 1
      if (pitCount > 1) return fail('熊坑只能有一个')
    }

    comps.push({ id: makeId(), type, c, r, name, earthTier })
  }

  if (pitCount !== 1) return fail('方案缺少熊坑')

  return {
    ok: true,
    doc: {
      version: DATA_VERSION,
      gridN,
      showMask,
      earthRangeMode: DEFAULT_EARTH_RANGE_MODE,
      comps,
      updatedAt: Date.now(),
    },
  }
}
