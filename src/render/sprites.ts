/**
 * 组件图标 —— 等轴测（正交、45°菱形底）风格，与 SLG 大地图美术对齐
 * 坐标系：屏幕空间、不随网格旋转；cx/cy 为中心，size 为图标外接边长
 * 全部用 canvas 路径绘制，无外部素材；线条粗壮，缩小后依然清晰
 *
 * 每种组件提供 3 种风格变体（variant: 0/1/2），供用户在设置中切换
 */
import { CompType } from '../core/model'

/** 线宽随尺寸缩放，最小 2px 保证缩小后仍可见 */
function lw(s: number, f: number): number {
  return Math.max(2, s * f)
}

/** 菱形路径（底=上顶点(0,-r) 右(r,0) 下(0,r) 左(-r,0)），与网格格子对齐 */
function diamond(ctx: any, r: number): void {
  ctx.beginPath()
  ctx.moveTo(0, -r)
  ctx.lineTo(r, 0)
  ctx.lineTo(0, r)
  ctx.lineTo(-r, 0)
  ctx.closePath()
}

export function drawIcon(
  ctx: any,
  type: CompType,
  cx: number,
  cy: number,
  size: number,
  variant: number = 0,
): void {
  const s = size
  ctx.save()
  ctx.translate(cx, cy)
  switch (type) {
    case 'pit':
      drawPit(ctx, s, variant % 3)
      break
    case 'flag':
      drawFlag(ctx, s, variant % 3)
      break
    case 'town':
      drawTown(ctx, s, variant % 3)
      break
    case 'mine':
      drawMine(ctx, s)
      break
    case 'mountain':
      drawMountain(ctx, s, variant % 3)
      break
    case 'water':
      drawWater(ctx, s, variant % 3)
      break
  }
  ctx.restore()
}

/**
 * 地球（城镇装扮）矢量兜底：美术资源未加载时使用。
 * 三档递进：一二阶基础球体；三四五阶加光环；六阶加放射光冠。
 */
export function drawEarth(ctx: any, cx: number, cy: number, size: number, tier: number): void {
  const s = size
  const t = Math.max(1, Math.min(6, tier))
  const colors = ['#06b6d4', '#3b82f6', '#8b5cf6', '#d946ef', '#f43f5e', '#f59e0b']
  const c = colors[t - 1]
  ctx.save()
  ctx.translate(cx, cy)

  // 底部投影
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)'
  ctx.beginPath()
  ctx.ellipse(0, s * 0.34, s * 0.40, s * 0.14, 0, 0, Math.PI * 2)
  ctx.fill()

  // 光环（三阶起）
  if (t >= 3) {
    ctx.strokeStyle = c
    ctx.globalAlpha = 0.55
    ctx.lineWidth = Math.max(1, s * 0.04)
    ctx.beginPath()
    ctx.ellipse(0, s * 0.02, s * 0.52, s * 0.19, -0.35, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  // 放射光冠（六阶）
  if (t >= 6) {
    ctx.strokeStyle = c
    ctx.lineWidth = Math.max(1, s * 0.03)
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * s * 0.30, Math.sin(a) * s * 0.30)
      ctx.lineTo(Math.cos(a) * s * 0.56, Math.sin(a) * s * 0.56)
      ctx.stroke()
    }
  }

  // 球体半径：六阶略大（用查表避免三元与小数点相邻被压缩成 ?.）
  const SPHERE_RADIUS = [0.28, 0.28, 0.28, 0.28, 0.28, 0.30]
  const r = s * SPHERE_RADIUS[t - 1]
  ctx.fillStyle = c
  ctx.beginPath()
  ctx.arc(0, 0, r, 0, Math.PI * 2)
  ctx.fill()

  // 高光
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)'
  ctx.beginPath()
  ctx.arc(-r * 0.32, -r * 0.34, r * 0.30, 0, Math.PI * 2)
  ctx.fill()

  // 经纬线
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)'
  ctx.lineWidth = Math.max(0.6, s * 0.012)
  ctx.beginPath()
  ctx.ellipse(0, 0, r * 0.62, r, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(0, 0, r, r * 0.34, 0, 0, Math.PI * 2)
  ctx.stroke()

  ctx.restore()
}

/* ============================================================
 * 熊坑：环形城墙 + 中央陷坑（3×3）
 * 核心识别：环形城墙
 * ============================================================ */
function drawPit(ctx: any, s: number, v: number): void {
  const r = s * 0.46 // 外接菱形半对角线
  const wall = s * 0.10 // 城墙厚度

  if (v === 0) {
    // 风格 A：石砌环形城墙
    // 外环顶面
    ctx.fillStyle = '#a8a29e'
    diamond(ctx, r)
    ctx.fill()
    // 内环（陷坑）
    ctx.fillStyle = '#1c1917'
    diamond(ctx, r - wall * 2.2)
    ctx.fill()
    // 城墙顶面描边
    ctx.strokeStyle = '#57534e'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, r)
    ctx.stroke()
    diamond(ctx, r - wall * 2.2)
    ctx.stroke()
    // 城墙正面（前半环的厚度）
    ctx.fillStyle = '#78716c'
    ctx.beginPath()
    ctx.moveTo(-r, 0)
    ctx.lineTo(0, r)
    ctx.lineTo(r, 0)
    ctx.lineTo(r - wall, 0)
    ctx.lineTo(0, r - wall * 1.4)
    ctx.lineTo(-(r - wall), 0)
    ctx.closePath()
    ctx.fill()
    // 城垛（前半环锯齿）
    ctx.fillStyle = '#a8a29e'
    const merlons = 7
    for (let i = 0; i < merlons; i++) {
      const t = (i + 0.5) / merlons
      const a = Math.PI * (0.5 + t) // 前半弧
      const x = Math.cos(a) * r * 0.86
      const y = Math.sin(a) * r * 0.86
      const w = s * 0.04
      ctx.beginPath()
      ctx.arc(x, y, w, 0, Math.PI * 2)
      ctx.fill()
    }
    // 陷坑内阴影
    ctx.strokeStyle = 'rgba(0,0,0,0.4)'
    ctx.lineWidth = lw(s, 0.025)
    diamond(ctx, r - wall * 2.2)
    ctx.stroke()
  } else if (v === 1) {
    // 风格 B：木质栅栏环形
    // 地面圆环
    ctx.fillStyle = '#92400e'
    diamond(ctx, r)
    ctx.fill()
    // 陷坑
    ctx.fillStyle = '#1c1917'
    diamond(ctx, r - wall * 2)
    ctx.fill()
    // 木桩（环形排列）
    ctx.fillStyle = '#a16207'
    ctx.strokeStyle = '#713f12'
    ctx.lineWidth = lw(s, 0.015)
    const n = 14
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const rr = r - wall
      const x = Math.cos(a) * rr
      const y = Math.sin(a) * rr * 0.78
      const pw = s * 0.035
      const ph = s * 0.12
      ctx.beginPath()
      ctx.moveTo(x - pw, y)
      ctx.lineTo(x, y - ph)
      ctx.lineTo(x + pw, y)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    // 横向木环
    ctx.strokeStyle = '#854d0e'
    ctx.lineWidth = lw(s, 0.03)
    ctx.beginPath()
    ctx.ellipse(0, 0, r - wall, (r - wall) * 0.78, 0, 0, Math.PI * 2)
    ctx.stroke()
    // 陷坑描边
    ctx.strokeStyle = '#44403c'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, r - wall * 2)
    ctx.stroke()
  } else {
    // 风格 C：土夯城墙 + 尖刺
    // 土环
    ctx.fillStyle = '#a8a29e'
    diamond(ctx, r)
    ctx.fill()
    // 陷坑
    ctx.fillStyle = '#1c1917'
    diamond(ctx, r - wall * 2.4)
    ctx.fill()
    // 土坡正面
    ctx.fillStyle = '#78716c'
    ctx.beginPath()
    ctx.moveTo(-r, 0)
    ctx.lineTo(0, r)
    ctx.lineTo(r, 0)
    ctx.lineTo(r - wall * 0.8, 0)
    ctx.lineTo(0, r - wall)
    ctx.lineTo(-(r - wall * 0.8), 0)
    ctx.closePath()
    ctx.fill()
    // 向内尖刺
    ctx.fillStyle = '#57534e'
    ctx.strokeStyle = '#292524'
    ctx.lineWidth = lw(s, 0.012)
    const spikes = 10
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * Math.PI * 2
      const outerR = r - wall * 1.6
      const innerR = r - wall * 2.3
      const x1 = Math.cos(a) * outerR
      const y1 = Math.sin(a) * outerR * 0.8
      const x2 = Math.cos(a) * innerR
      const y2 = Math.sin(a) * innerR * 0.8
      const perp = a + Math.PI / 2
      const px = Math.cos(perp) * s * 0.025
      const py = Math.sin(perp) * s * 0.025
      ctx.beginPath()
      ctx.moveTo(x1 + px, y1 + py)
      ctx.lineTo(x2, y2)
      ctx.lineTo(x1 - px, y1 - py)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }
    // 外环描边
    ctx.strokeStyle = '#57534e'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, r)
    ctx.stroke()
  }
}

/* ============================================================
 * 联盟旗帜：旗杆 + 旗帜（1×1）
 * ============================================================ */
function drawFlag(ctx: any, s: number, v: number): void {
  const poleX = -s * 0.16
  const poleTop = -s * 0.42
  const poleBot = s * 0.30
  const poleW = lw(s, 0.07)

  // 底座小土堆
  ctx.fillStyle = '#a8a29e'
  ctx.beginPath()
  ctx.ellipse(0, s * 0.32, s * 0.22, s * 0.08, 0, 0, Math.PI * 2)
  ctx.fill()

  // 旗杆
  ctx.strokeStyle = '#78350f'
  ctx.lineWidth = poleW
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(poleX, poleTop)
  ctx.lineTo(poleX, poleBot)
  ctx.stroke()

  if (v === 0) {
    // 风格 A：三角旗
    ctx.fillStyle = '#3b82f6'
    ctx.strokeStyle = '#1d4ed8'
    ctx.lineWidth = lw(s, 0.02)
    ctx.beginPath()
    ctx.moveTo(poleX, poleTop)
    ctx.lineTo(poleX + s * 0.42, poleTop + s * 0.14)
    ctx.lineTo(poleX, poleTop + s * 0.30)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // 旗杆顶球
    ctx.fillStyle = '#fbbf24'
    ctx.beginPath()
    ctx.arc(poleX, poleTop - s * 0.02, s * 0.04, 0, Math.PI * 2)
    ctx.fill()
  } else if (v === 1) {
    // 风格 B：长方旗
    ctx.fillStyle = '#2563eb'
    ctx.strokeStyle = '#1e40af'
    ctx.lineWidth = lw(s, 0.02)
    ctx.beginPath()
    ctx.moveTo(poleX, poleTop)
    ctx.lineTo(poleX + s * 0.40, poleTop + s * 0.02)
    ctx.lineTo(poleX + s * 0.40, poleTop + s * 0.28)
    ctx.lineTo(poleX, poleTop + s * 0.30)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // 旗杆顶矛尖
    ctx.fillStyle = '#d4d4d8'
    ctx.beginPath()
    ctx.moveTo(poleX, poleTop - s * 0.10)
    ctx.lineTo(poleX - s * 0.03, poleTop)
    ctx.lineTo(poleX + s * 0.03, poleTop)
    ctx.closePath()
    ctx.fill()
  } else {
    // 风格 C：燕尾旗
    ctx.fillStyle = '#3b82f6'
    ctx.strokeStyle = '#1d4ed8'
    ctx.lineWidth = lw(s, 0.02)
    ctx.beginPath()
    ctx.moveTo(poleX, poleTop)
    ctx.lineTo(poleX + s * 0.42, poleTop + s * 0.06)
    ctx.lineTo(poleX + s * 0.28, poleTop + s * 0.18)
    ctx.lineTo(poleX + s * 0.42, poleTop + s * 0.30)
    ctx.lineTo(poleX, poleTop + s * 0.30)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    // 旗杆顶十字
    ctx.strokeStyle = '#fbbf24'
    ctx.lineWidth = lw(s, 0.025)
    ctx.beginPath()
    ctx.moveTo(poleX - s * 0.05, poleTop - s * 0.04)
    ctx.lineTo(poleX + s * 0.05, poleTop - s * 0.04)
    ctx.moveTo(poleX, poleTop - s * 0.08)
    ctx.lineTo(poleX, poleTop)
    ctx.stroke()
  }
}

/* ============================================================
 * 城镇：炉子核心识别特征（2×2）
 * 核心识别：炉子/烟囱
 * ============================================================ */
function drawTown(ctx: any, s: number, v: number): void {
  const baseR = s * 0.42

  if (v === 0) {
    // 风格 A：石砌熔炉 + 烟囱火焰
    // 建筑底座（菱形）
    ctx.fillStyle = '#a8a29e'
    diamond(ctx, baseR)
    ctx.fill()
    // 正面墙
    ctx.fillStyle = '#78716c'
    ctx.beginPath()
    ctx.moveTo(-baseR, 0)
    ctx.lineTo(0, baseR)
    ctx.lineTo(baseR, 0)
    ctx.lineTo(baseR * 0.6, 0)
    ctx.lineTo(0, baseR * 0.55)
    ctx.lineTo(-baseR * 0.6, 0)
    ctx.closePath()
    ctx.fill()
    // 炉口（正面拱形）
    ctx.fillStyle = '#1c1917'
    ctx.beginPath()
    ctx.moveTo(-s * 0.10, baseR * 0.15)
    ctx.lineTo(-s * 0.10, baseR * 0.50)
    ctx.quadraticCurveTo(0, baseR * 0.62, s * 0.10, baseR * 0.50)
    ctx.lineTo(s * 0.10, baseR * 0.15)
    ctx.closePath()
    ctx.fill()
    // 火焰
    ctx.fillStyle = '#f97316'
    ctx.beginPath()
    ctx.moveTo(0, baseR * 0.05)
    ctx.quadraticCurveTo(s * 0.08, baseR * 0.22, 0, baseR * 0.45)
    ctx.quadraticCurveTo(-s * 0.08, baseR * 0.22, 0, baseR * 0.05)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#fbbf24'
    ctx.beginPath()
    ctx.moveTo(0, baseR * 0.15)
    ctx.quadraticCurveTo(s * 0.04, baseR * 0.28, 0, baseR * 0.40)
    ctx.quadraticCurveTo(-s * 0.04, baseR * 0.28, 0, baseR * 0.15)
    ctx.closePath()
    ctx.fill()
    // 烟囱
    ctx.fillStyle = '#57534e'
    ctx.fillRect(-s * 0.14, -s * 0.34, s * 0.28, s * 0.22)
    ctx.strokeStyle = '#292524'
    ctx.lineWidth = lw(s, 0.018)
    ctx.strokeRect(-s * 0.14, -s * 0.34, s * 0.28, s * 0.22)
    // 描边
    ctx.strokeStyle = '#44403c'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, baseR)
    ctx.stroke()
  } else if (v === 1) {
    // 风格 B：木屋 + 铁炉烟囱
    // 木屋底座
    ctx.fillStyle = '#a16207'
    diamond(ctx, baseR)
    ctx.fill()
    // 木屋墙
    ctx.fillStyle = '#854d0e'
    ctx.beginPath()
    ctx.moveTo(-baseR, 0)
    ctx.lineTo(0, baseR)
    ctx.lineTo(baseR, 0)
    ctx.lineTo(baseR * 0.62, 0)
    ctx.lineTo(0, baseR * 0.58)
    ctx.lineTo(-baseR * 0.62, 0)
    ctx.closePath()
    ctx.fill()
    // 屋顶（斜面）
    ctx.fillStyle = '#78350f'
    ctx.beginPath()
    ctx.moveTo(-baseR * 0.7, -s * 0.06)
    ctx.lineTo(0, -s * 0.28)
    ctx.lineTo(baseR * 0.7, -s * 0.06)
    ctx.lineTo(baseR * 0.5, -s * 0.02)
    ctx.lineTo(0, -s * 0.16)
    ctx.lineTo(-baseR * 0.5, -s * 0.02)
    ctx.closePath()
    ctx.fill()
    // 铁炉烟囱
    ctx.fillStyle = '#44403c'
    ctx.fillRect(s * 0.06, -s * 0.30, s * 0.12, s * 0.20)
    // 烟
    ctx.fillStyle = 'rgba(148,163,184,0.6)'
    ctx.beginPath()
    ctx.arc(s * 0.12, -s * 0.36, s * 0.06, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(s * 0.18, -s * 0.44, s * 0.05, 0, Math.PI * 2)
    ctx.fill()
    // 门
    ctx.fillStyle = '#451a03'
    ctx.fillRect(-s * 0.08, baseR * 0.12, s * 0.16, baseR * 0.32)
    // 描边
    ctx.strokeStyle = '#451a03'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, baseR)
    ctx.stroke()
  } else {
    // 风格 C：砖铁锻炉 + 风箱
    // 砖底座
    ctx.fillStyle = '#b45309'
    diamond(ctx, baseR)
    ctx.fill()
    // 砖正面
    ctx.fillStyle = '#92400e'
    ctx.beginPath()
    ctx.moveTo(-baseR, 0)
    ctx.lineTo(0, baseR)
    ctx.lineTo(baseR, 0)
    ctx.lineTo(baseR * 0.58, 0)
    ctx.lineTo(0, baseR * 0.52)
    ctx.lineTo(-baseR * 0.58, 0)
    ctx.closePath()
    ctx.fill()
    // 砖纹
    ctx.strokeStyle = '#78350f'
    ctx.lineWidth = lw(s, 0.012)
    for (let i = 0; i < 3; i++) {
      const y = baseR * (0.12 + i * 0.16)
      ctx.beginPath()
      ctx.moveTo(-baseR * 0.5 + i * s * 0.04, y)
      ctx.lineTo(baseR * 0.5 - i * s * 0.04, y)
      ctx.stroke()
    }
    // 锻炉口
    ctx.fillStyle = '#1c1917'
    ctx.beginPath()
    ctx.ellipse(0, baseR * 0.30, s * 0.14, s * 0.07, 0, 0, Math.PI * 2)
    ctx.fill()
    // 火焰
    ctx.fillStyle = '#ef4444'
    ctx.beginPath()
    ctx.moveTo(0, baseR * 0.10)
    ctx.quadraticCurveTo(s * 0.10, baseR * 0.22, 0, baseR * 0.32)
    ctx.quadraticCurveTo(-s * 0.10, baseR * 0.22, 0, baseR * 0.10)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#fbbf24'
    ctx.beginPath()
    ctx.arc(0, baseR * 0.24, s * 0.04, 0, Math.PI * 2)
    ctx.fill()
    // 风箱（侧面）
    ctx.fillStyle = '#78716c'
    ctx.beginPath()
    ctx.moveTo(baseR * 0.4, -s * 0.04)
    ctx.lineTo(baseR * 0.7, s * 0.04)
    ctx.lineTo(baseR * 0.7, s * 0.16)
    ctx.lineTo(baseR * 0.4, s * 0.08)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#44403c'
    ctx.lineWidth = lw(s, 0.015)
    ctx.stroke()
    // 描边
    ctx.strokeStyle = '#78350f'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, baseR)
    ctx.stroke()
  }
}

/* ============================================================
 * 联盟矿场：雪山 + 矿洞拱门 + 铁轨（2×2）
 * 仅在美术资源尚未加载时作为兜底图标
 * ============================================================ */
function drawMine(ctx: any, s: number): void {
  // 山体
  ctx.fillStyle = '#475569'
  ctx.beginPath()
  ctx.moveTo(-s * 0.44, s * 0.22)
  ctx.lineTo(-s * 0.30, -s * 0.16)
  ctx.lineTo(-s * 0.08, -s * 0.30)
  ctx.lineTo(s * 0.12, -s * 0.16)
  ctx.lineTo(s * 0.30, s * 0.04)
  ctx.lineTo(s * 0.42, s * 0.22)
  ctx.closePath()
  ctx.fill()
  // 雪顶
  ctx.fillStyle = '#f1f5f9'
  ctx.beginPath()
  ctx.moveTo(-s * 0.30, -s * 0.16)
  ctx.lineTo(-s * 0.08, -s * 0.30)
  ctx.lineTo(s * 0.12, -s * 0.16)
  ctx.lineTo(s * 0.02, -s * 0.10)
  ctx.lineTo(-s * 0.08, -s * 0.18)
  ctx.lineTo(-s * 0.20, -s * 0.10)
  ctx.closePath()
  ctx.fill()
  // 矿洞拱门
  ctx.fillStyle = '#0f172a'
  ctx.beginPath()
  ctx.moveTo(-s * 0.14, s * 0.22)
  ctx.lineTo(-s * 0.14, s * 0.02)
  ctx.quadraticCurveTo(0, -s * 0.10, s * 0.14, s * 0.02)
  ctx.lineTo(s * 0.14, s * 0.22)
  ctx.closePath()
  ctx.fill()
  // 铁轨
  ctx.strokeStyle = '#92400e'
  ctx.lineWidth = lw(s, 0.03)
  ctx.beginPath()
  ctx.moveTo(-s * 0.02, s * 0.22)
  ctx.lineTo(s * 0.30, s * 0.06)
  ctx.moveTo(s * 0.08, s * 0.24)
  ctx.lineTo(s * 0.40, s * 0.08)
  ctx.stroke()
  // 描边
  ctx.strokeStyle = '#1e293b'
  ctx.lineWidth = lw(s, 0.02)
  ctx.beginPath()
  ctx.moveTo(-s * 0.44, s * 0.22)
  ctx.lineTo(-s * 0.30, -s * 0.16)
  ctx.lineTo(-s * 0.08, -s * 0.30)
  ctx.lineTo(s * 0.12, -s * 0.16)
  ctx.lineTo(s * 0.30, s * 0.04)
  ctx.lineTo(s * 0.42, s * 0.22)
  ctx.stroke()
}

/* ============================================================
 * 山体：简约石块造型（1×1）
 * ============================================================ */
function drawMountain(ctx: any, s: number, v: number): void {
  if (v === 0) {
    // 风格 A：单尖峰
    ctx.fillStyle = '#a8a29e'
    ctx.beginPath()
    ctx.moveTo(-s * 0.40, s * 0.30)
    ctx.lineTo(0, -s * 0.42)
    ctx.lineTo(s * 0.40, s * 0.30)
    ctx.closePath()
    ctx.fill()
    // 阴影面
    ctx.fillStyle = '#78716c'
    ctx.beginPath()
    ctx.moveTo(0, -s * 0.42)
    ctx.lineTo(s * 0.40, s * 0.30)
    ctx.lineTo(s * 0.12, s * 0.30)
    ctx.closePath()
    ctx.fill()
    // 雪顶
    ctx.fillStyle = '#f1f5f9'
    ctx.beginPath()
    ctx.moveTo(-s * 0.12, -s * 0.12)
    ctx.lineTo(0, -s * 0.42)
    ctx.lineTo(s * 0.12, -s * 0.12)
    ctx.lineTo(s * 0.04, -s * 0.10)
    ctx.lineTo(0, -s * 0.20)
    ctx.lineTo(-s * 0.04, -s * 0.10)
    ctx.closePath()
    ctx.fill()
    // 描边
    ctx.strokeStyle = '#44403c'
    ctx.lineWidth = lw(s, 0.025)
    ctx.beginPath()
    ctx.moveTo(-s * 0.40, s * 0.30)
    ctx.lineTo(0, -s * 0.42)
    ctx.lineTo(s * 0.40, s * 0.30)
    ctx.stroke()
  } else if (v === 1) {
    // 风格 B：双峰
    // 左峰（高）
    ctx.fillStyle = '#a8a29e'
    ctx.beginPath()
    ctx.moveTo(-s * 0.38, s * 0.30)
    ctx.lineTo(-s * 0.12, -s * 0.36)
    ctx.lineTo(s * 0.06, s * 0.30)
    ctx.closePath()
    ctx.fill()
    // 右峰（矮）
    ctx.fillStyle = '#94a3b8'
    ctx.beginPath()
    ctx.moveTo(s * 0.0, s * 0.30)
    ctx.lineTo(s * 0.22, -s * 0.14)
    ctx.lineTo(s * 0.42, s * 0.30)
    ctx.closePath()
    ctx.fill()
    // 阴影
    ctx.fillStyle = '#78716c'
    ctx.beginPath()
    ctx.moveTo(-s * 0.12, -s * 0.36)
    ctx.lineTo(s * 0.06, s * 0.30)
    ctx.lineTo(-s * 0.02, s * 0.30)
    ctx.closePath()
    ctx.fill()
    // 雪顶
    ctx.fillStyle = '#f1f5f9'
    ctx.beginPath()
    ctx.moveTo(-s * 0.20, -s * 0.10)
    ctx.lineTo(-s * 0.12, -s * 0.36)
    ctx.lineTo(-s * 0.04, -s * 0.10)
    ctx.closePath()
    ctx.fill()
    // 描边
    ctx.strokeStyle = '#44403c'
    ctx.lineWidth = lw(s, 0.025)
    ctx.beginPath()
    ctx.moveTo(-s * 0.38, s * 0.30)
    ctx.lineTo(-s * 0.12, -s * 0.36)
    ctx.lineTo(s * 0.06, s * 0.30)
    ctx.lineTo(s * 0.22, -s * 0.14)
    ctx.lineTo(s * 0.42, s * 0.30)
    ctx.stroke()
  } else {
    // 风格 C：圆巨石
    ctx.fillStyle = '#a8a29e'
    ctx.beginPath()
    ctx.moveTo(-s * 0.38, s * 0.22)
    ctx.quadraticCurveTo(-s * 0.42, -s * 0.28, -s * 0.08, -s * 0.36)
    ctx.quadraticCurveTo(s * 0.30, -s * 0.38, s * 0.40, -s * 0.06)
    ctx.quadraticCurveTo(s * 0.42, s * 0.26, s * 0.22, s * 0.32)
    ctx.quadraticCurveTo(-s * 0.20, s * 0.36, -s * 0.38, s * 0.22)
    ctx.closePath()
    ctx.fill()
    // 阴影面
    ctx.fillStyle = '#78716c'
    ctx.beginPath()
    ctx.moveTo(s * 0.0, -s * 0.34)
    ctx.quadraticCurveTo(s * 0.30, -s * 0.38, s * 0.40, -s * 0.06)
    ctx.quadraticCurveTo(s * 0.42, s * 0.26, s * 0.22, s * 0.32)
    ctx.quadraticCurveTo(s * 0.05, s * 0.30, s * 0.0, -s * 0.34)
    ctx.closePath()
    ctx.fill()
    // 裂纹
    ctx.strokeStyle = '#57534e'
    ctx.lineWidth = lw(s, 0.018)
    ctx.beginPath()
    ctx.moveTo(-s * 0.10, -s * 0.20)
    ctx.lineTo(-s * 0.02, s * 0.0)
    ctx.lineTo(-s * 0.12, s * 0.18)
    ctx.stroke()
    // 描边
    ctx.strokeStyle = '#44403c'
    ctx.lineWidth = lw(s, 0.025)
    ctx.beginPath()
    ctx.moveTo(-s * 0.38, s * 0.22)
    ctx.quadraticCurveTo(-s * 0.42, -s * 0.28, -s * 0.08, -s * 0.36)
    ctx.quadraticCurveTo(s * 0.30, -s * 0.38, s * 0.40, -s * 0.06)
    ctx.quadraticCurveTo(s * 0.42, s * 0.26, s * 0.22, s * 0.32)
    ctx.quadraticCurveTo(-s * 0.20, s * 0.36, -s * 0.38, s * 0.22)
    ctx.closePath()
    ctx.stroke()
  }
}

/* ============================================================
 * 水域：简约水波纹 低饱和蓝色（1×1）
 * ============================================================ */
function drawWater(ctx: any, s: number, v: number): void {
  const r = s * 0.40

  if (v === 0) {
    // 风格 A：池塘 + 同心涟漪
    ctx.fillStyle = '#7dd3fc'
    diamond(ctx, r)
    ctx.fill()
    // 水面高光
    ctx.fillStyle = '#bae6fd'
    ctx.beginPath()
    ctx.ellipse(-r * 0.2, -r * 0.15, r * 0.25, r * 0.12, -0.4, 0, Math.PI * 2)
    ctx.fill()
    // 涟漪
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = lw(s, 0.02)
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath()
      ctx.ellipse(r * 0.1, r * 0.05, r * 0.12 * i, r * 0.05 * i, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // 描边
    ctx.strokeStyle = '#0284c7'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, r)
    ctx.stroke()
  } else if (v === 1) {
    // 风格 B：溪流 + 流向线
    ctx.fillStyle = '#7dd3fc'
    diamond(ctx, r)
    ctx.fill()
    // 流水纹
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = lw(s, 0.022)
    for (let i = 0; i < 3; i++) {
      const y = -r * 0.25 + i * r * 0.25
      ctx.beginPath()
      ctx.moveTo(-r * 0.7, y)
      ctx.quadraticCurveTo(-r * 0.3, y - r * 0.1, 0, y)
      ctx.quadraticCurveTo(r * 0.3, y + r * 0.1, r * 0.7, y)
      ctx.stroke()
    }
    // 小石子
    ctx.fillStyle = '#a8a29e'
    ctx.beginPath()
    ctx.arc(-r * 0.45, r * 0.3, s * 0.04, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.arc(r * 0.4, -r * 0.3, s * 0.035, 0, Math.PI * 2)
    ctx.fill()
    // 描边
    ctx.strokeStyle = '#0284c7'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, r)
    ctx.stroke()
  } else {
    // 风格 C：静水 + 波浪线
    ctx.fillStyle = '#7dd3fc'
    diamond(ctx, r)
    ctx.fill()
    // 波浪线
    ctx.strokeStyle = '#38bdf8'
    ctx.lineWidth = lw(s, 0.025)
    for (let i = 0; i < 2; i++) {
      const y = -r * 0.1 + i * r * 0.3
      ctx.beginPath()
      ctx.moveTo(-r * 0.6, y)
      for (let x = -r * 0.6; x <= r * 0.6; x += r * 0.15) {
        ctx.quadraticCurveTo(x + r * 0.075, y - s * 0.04, x + r * 0.15, y)
      }
      ctx.stroke()
    }
    // 水面反光
    ctx.fillStyle = 'rgba(255,255,255,0.3)'
    ctx.beginPath()
    ctx.ellipse(-r * 0.15, -r * 0.2, r * 0.2, r * 0.06, -0.3, 0, Math.PI * 2)
    ctx.fill()
    // 描边
    ctx.strokeStyle = '#0284c7'
    ctx.lineWidth = lw(s, 0.02)
    diamond(ctx, r)
    ctx.stroke()
  }
}
