/**
 * core / store / shareCode 的断言测试（零依赖，Node 直接跑）
 * 运行：npm test（先由 tsconfig.test.json 把纯逻辑层编译到 .test-build/）
 */
const assert = require('node:assert/strict')
const path = require('node:path')

const OUT = path.join(__dirname, '..', '.test-build')
const model = require(path.join(OUT, 'core/model.js'))
const coords = require(path.join(OUT, 'core/coords.js'))
const rules = require(path.join(OUT, 'core/rules.js'))
const mask = require(path.join(OUT, 'core/mask.js'))
const { History } = require(path.join(OUT, 'core/history.js'))
const { LayoutStore } = require(path.join(OUT, 'store/store.js'))
const share = require(path.join(OUT, 'services/shareCode.js'))

let passed = 0
const failed = []

function it(name, fn) {
  try {
    fn()
    passed += 1
    console.log('  \u2713 ' + name)
  } catch (e) {
    failed.push(name)
    console.log('  \u2717 ' + name)
    console.log('      ' + (e && e.message ? e.message : e))
  }
}

function group(title) {
  console.log('\n' + title)
}

function near(a, b, eps = 1e-6) {
  assert.ok(Math.abs(a - b) < eps, `期望 ${b}，实际 ${a}`)
}

/** 便于构造测试文档 */
function docWith(gridN, comps) {
  const doc = model.createDefaultDoc(gridN)
  comps.forEach((c, i) => {
    doc.comps.push({ id: 'x' + i, type: c.type, c: c.c, r: c.r, name: c.name, earthTier: c.earthTier })
  })
  return doc
}

// ---------------------------------------------------------------- 坐标数学
group('坐标数学')

it('rotate45 与 unrotate45 互逆', () => {
  const p = coords.rotate45(123.4, -56.7)
  const back = coords.unrotate45(p.x, p.y)
  near(back.x, 123.4)
  near(back.y, -56.7)
})

it('worldToScreen 与 screenToWorld 互逆', () => {
  const view = { scale: 1.7, panX: 33, panY: -21 }
  const viewport = { w: 375, h: 667 }
  const s = coords.worldToScreen(80, -40, view, viewport)
  const w = coords.screenToWorld(s.x, s.y, view, viewport)
  near(w.x, 80)
  near(w.y, -40)
})

it('格子中心点能被 screenToCell 命中回自身', () => {
  const view = { scale: 1.25, panX: -18, panY: 12 }
  const viewport = { w: 375, h: 667 }
  const cell = { c: 5, r: 7 }
  const wpt = coords.cellCenter(cell, 31)
  const s = coords.worldToScreen(wpt.x, wpt.y, view, viewport)
  assert.deepEqual(coords.screenToCell(s.x, s.y, view, viewport, 31), cell)
})

it('网格外点击返回 null', () => {
  const view = { scale: 1, panX: 0, panY: 0 }
  const viewport = { w: 375, h: 667 }
  assert.equal(coords.screenToCell(-9999, -9999, view, viewport, 31), null)
  assert.equal(coords.screenToCell(9999, 9999, view, viewport, 31), null)
})

it('缩放钳制在 0.4 ~ 3 之间', () => {
  assert.equal(coords.clampScale(0.01), coords.SCALE_MIN)
  assert.equal(coords.clampScale(99), coords.SCALE_MAX)
  assert.equal(coords.clampScale(1.5), 1.5)
})

it('zoomAt 保持锚点下的世界坐标不动', () => {
  const view = { scale: 1, panX: 0, panY: 0 }
  const viewport = { w: 375, h: 667 }
  const anchor = { x: 100, y: 300 }
  const before = coords.screenToWorld(anchor.x, anchor.y, view, viewport)
  const next = coords.zoomAt(view, viewport, 31, anchor, 2)
  const after = coords.screenToWorld(anchor.x, anchor.y, next, viewport)
  near(after.x, before.x, 1e-6)
  near(after.y, before.y, 1e-6)
  near(next.scale, 2)
})

it('平移软边界不允许把网格拖出视野', () => {
  const view = { scale: 1, panX: 99999, panY: -99999 }
  const viewport = { w: 375, h: 667 }
  const clamped = coords.clampPan(view, viewport, 31)
  const span = 31 * coords.CELL
  const marginX = viewport.w / 2 + (span / Math.SQRT2) * 0.5
  const marginY = viewport.h / 2 + (span / Math.SQRT2) * coords.Y_SQUEEZE * 0.5
  near(clamped.panX, marginX)
  near(clamped.panY, -marginY)
})

// ---------------------------------------------------------------- 数据模型
group('数据模型')

it('默认文档的熊坑恰好 3×3 并居中', () => {
  const doc = model.createDefaultDoc(31)
  const pits = doc.comps.filter((c) => c.type === 'pit')
  assert.equal(pits.length, 1)
  const spec = model.COMP_SPECS.pit
  assert.equal(spec.w, 3)
  near(pits[0].c + spec.w / 2, doc.gridN / 2)
  near(pits[0].r + spec.h / 2, doc.gridN / 2)
})

it('四档网格下熊坑都居中', () => {
  model.GRID_SIZES.forEach((n) => {
    const anchor = model.pitAnchor(n)
    near(anchor.c + model.COMP_SPECS.pit.w / 2, n / 2)
    near(anchor.r + model.COMP_SPECS.pit.h / 2, n / 2)
  })
})

it('城镇名按字符截断到 8（emoji 计 1 字符）', () => {
  assert.equal(model.normalizeName('  一二三四五六七八九十  '), '一二三四五六七八')
  assert.equal(Array.from(model.normalizeName('🐻🐻🐻🐻🐻🐻🐻🐻🐻')).length, 8)
  assert.equal(model.normalizeName('   '), '')
})

it('compCells 覆盖 3×3 共 9 格', () => {
  const pit = { id: 'p', type: 'pit', c: 14, r: 14 }
  assert.equal(model.compCells(pit).length, 9)
})

it('migrateDoc 拒绝非法网格规格', () => {
  assert.equal(model.migrateDoc({ gridN: 20, comps: [] }), null)
  assert.equal(model.migrateDoc(null), null)
})

it('migrateDoc 会补齐缺失的熊坑', () => {
  const doc = model.migrateDoc({ gridN: 31, comps: [] })
  assert.equal(doc.comps.filter((c) => c.type === 'pit').length, 1)
})

it('migrateDoc 只保留一个熊坑', () => {
  const doc = model.migrateDoc({
    gridN: 31,
    comps: [
      { id: 'a', type: 'pit', c: 14, r: 14 },
      { id: 'b', type: 'pit', c: 5, r: 5 },
    ],
  })
  assert.equal(doc.comps.filter((c) => c.type === 'pit').length, 1)
})

// ---------------------------------------------------------------- 落位校验
group('落位校验')

it('越界一律拒绝', () => {
  const doc = model.createDefaultDoc(31)
  assert.equal(rules.validatePlacement(doc, 'town', { c: -1, r: 0 }).reason, 'OUT_OF_BOUNDS')
  assert.equal(rules.validatePlacement(doc, 'town', { c: 30, r: 30 }).reason, 'OUT_OF_BOUNDS')
})

it('与他人组件重叠被拒绝', () => {
  const doc = docWith(31, [{ type: 'town', c: 0, r: 0 }])
  assert.equal(rules.validatePlacement(doc, 'flag', { c: 0, r: 0 }).reason, 'OVERLAP')
})

it('与山体重叠被拒绝且原因是 TERRAIN', () => {
  const doc = docWith(31, [{ type: 'mountain', c: 5, r: 5 }])
  assert.equal(rules.validatePlacement(doc, 'flag', { c: 5, r: 5 }).reason, 'TERRAIN')
})

it('山体与水域之间也不允许重叠', () => {
  const doc = docWith(31, [{ type: 'mountain', c: 6, r: 6 }])
  assert.equal(rules.validatePlacement(doc, 'water', { c: 6, r: 6 }).reason, 'TERRAIN')
})

it('excludeId 允许组件原地移动', () => {
  const doc = docWith(31, [{ type: 'town', c: 0, r: 0 }])
  const townId = doc.comps[1].id
  assert.equal(rules.validatePlacement(doc, 'town', { c: 0, r: 0 }, townId).ok, true)
})

it('outOfBoundsIds 能指出超出新规格的组件', () => {
  const doc = docWith(31, [
    { type: 'flag', c: 0, r: 0 },
    { type: 'flag', c: 25, r: 25 },
  ])
  assert.equal(rules.outOfBoundsIds(doc, 31).length, 0)
  assert.equal(rules.outOfBoundsIds(doc, 21).length, 1)
})

// ---------------------------------------------------------------- 势力范围
group('势力范围')

it('单面旗帜覆盖 7×7 = 49 格', () => {
  assert.equal(mask.maskCellsOfFlag({ c: 10, r: 10 }, 31).length, 49)
})

it('贴边旗帜的范围被网格裁剪', () => {
  assert.equal(mask.maskCellsOfFlag({ c: 0, r: 0 }, 31).length, 16)
})

it('两面相邻旗帜的覆盖格去重（5×5 内不重复计数）', () => {
  const doc = docWith(31, [
    { type: 'flag', c: 10, r: 10 },
    { type: 'flag', c: 11, r: 10 },
  ])
  assert.equal(mask.computeMaskCells(doc).size, 56)
})

// ---------------------------------------------------------------- 撤销历史
group('撤销历史')

it('初始状态不可撤销', () => {
  const h = new History(model.createDefaultDoc(31))
  assert.equal(h.canUndo, false)
  assert.equal(h.steps, 0)
})

it('push 后可撤销、可重做', () => {
  const base = model.createDefaultDoc(31)
  const h = new History(base)
  const next = model.cloneDoc(base)
  next.comps.push({ id: 'f', type: 'flag', c: 1, r: 1 })
  h.push(next)
  assert.equal(h.steps, 1)
  assert.equal(h.undo().comps.length, 1)
  assert.equal(h.redo().comps.length, 2)
})

it('历史步数上限为 30', () => {
  const base = model.createDefaultDoc(31)
  const h = new History(base)
  for (let i = 0; i < 40; i++) {
    const d = model.cloneDoc(base)
    d.comps.push({ id: 'f' + i, type: 'flag', c: i, r: 0 })
    h.push(d)
  }
  assert.equal(h.steps, 30)
})

it('撤销到底也始终有熊坑', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  store.add('flag', { c: 3, r: 3 })
  while (store.undo()) {
    // 一直回退到栈底
  }
  assert.equal(store.doc.comps.filter((c) => c.type === 'pit').length, 1)
})

// ---------------------------------------------------------------- Store
group('编辑状态层')

it('熊坑不可删除', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  const pit = store.doc.comps[0]
  const ret = store.remove(pit.id)
  assert.equal(ret.ok, false)
})

it('熊坑全局唯一，重复放置被拒绝', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  assert.equal(store.add('pit', { c: 0, r: 0 }).ok, false)
})

it('放置成功后会选中新组件', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  assert.equal(store.add('flag', { c: 0, r: 0 }).ok, true)
  assert.equal(store.flagCount, 1)
  assert.ok(store.selectedId)
})

it('越界放置被拒绝', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  assert.equal(store.add('town', { c: 30, r: 30 }).ok, false)
})

it('清空只删非熊坑组件', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  store.add('flag', { c: 0, r: 0 })
  store.add('town', { c: 5, r: 5 })
  store.clearOthers()
  assert.equal(store.doc.comps.length, 1)
  assert.equal(store.doc.comps[0].type, 'pit')
})

it('新建画布把熊坑放回中心格', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  const pit = store.doc.comps[0]
  assert.equal(store.move(pit.id, { c: 0, r: 0 }).ok, true)
  store.resetCanvas()
  const anchor = model.pitAnchor(31)
  assert.equal(store.doc.comps[0].c, anchor.c)
  assert.equal(store.doc.comps[0].r, anchor.r)
})

it('缩格时外圈组件越界则拒绝切换', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  store.add('flag', { c: 0, r: 0 })
  assert.equal(store.setGridN(21).ok, false)
})

it('扩格整体平移后熊坑仍居中、相对位置不变', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  store.add('flag', { c: 0, r: 0 })
  assert.equal(store.setGridN(41).ok, true)
  const pit = store.doc.comps.find((c) => c.type === 'pit')
  assert.equal(pit.c, 19)
  const flag = store.doc.comps.find((c) => c.type === 'flag')
  assert.equal(flag.c, 5)
  assert.equal(flag.r, 5)
})

it('城镇改名截断到 8 字符，并支持切换阶数', () => {
  const store = new LayoutStore(model.createDefaultDoc(31))
  store.add('town', { c: 5, r: 5 })
  const town = store.doc.comps.find((c) => c.type === 'town')
  store.setTown(town.id, '一二三四五六七八九十', null)
  const named = store.doc.comps.find((c) => c.id === town.id)
  assert.equal(Array.from(named.name).length, 8)
  store.setTown(town.id, named.name, 3)
  assert.equal(store.doc.comps.find((c) => c.id === town.id).earthTier, 3)
})

// ---------------------------------------------------------------- 方案码
group('方案码')

it('编码后可以原样解出（含城镇名与地球阶数）', () => {
  const doc = docWith(31, [
    { type: 'flag', c: 3, r: 4 },
    { type: 'town', c: 10, r: 10, name: '盟友城' },
    { type: 'town', c: 20, r: 20, name: '地球', earthTier: 3 },
  ])
  const code = share.encodeDoc(doc)
  assert.ok(code.startsWith('BP1.'))
  const decoded = share.decodeDoc(code)
  assert.equal(decoded.ok, true)
  assert.equal(decoded.doc.gridN, 31)
  assert.equal(decoded.doc.comps.length, doc.comps.length)
  const pick = (list) =>
    list
      .map((c) => `${c.type}:${c.c},${c.r}:${c.name || ''}:${c.earthTier || ''}`)
      .sort()
      .join('|')
  assert.equal(pick(decoded.doc.comps), pick(doc.comps))
})

it('前缀不对直接拒绝', () => {
  assert.equal(share.decodeDoc('BP2.abc').ok, false)
  assert.equal(share.decodeDoc('').ok, false)
})

it('校验和被破坏时拒绝', () => {
  const code = share.encodeDoc(model.createDefaultDoc(31))
  const tampered = code.slice(0, -1) + (code.slice(-1) === 'a' ? 'b' : 'a')
  assert.equal(share.decodeDoc(tampered).ok, false)
})

it('缺少熊坑的方案码被拒绝', () => {
  const doc = model.createDefaultDoc(31)
  doc.comps = [{ id: 'f', type: 'flag', c: 1, r: 1 }]
  assert.equal(share.decodeDoc(share.encodeDoc(doc)).ok, false)
})

it('组件重叠的方案码被拒绝', () => {
  const doc = docWith(31, [
    { type: 'flag', c: 5, r: 5 },
    { type: 'flag', c: 5, r: 5 },
  ])
  assert.equal(share.decodeDoc(share.encodeDoc(doc)).ok, false)
})

it('分享卡片安全长度为 900 字节', () => {
  assert.equal(share.SHARE_CODE_SAFE_LEN, 900)
})

// ---------------------------------------------------------------- 汇总
const total = passed + failed.length
console.log(`\n${passed}/${total} 通过`)
if (failed.length > 0) {
  console.log('失败用例：\n' + failed.map((n) => '  - ' + n).join('\n'))
  process.exit(1)
}
