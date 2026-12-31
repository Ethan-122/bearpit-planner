# 架构

## 分层与依赖方向

| 目录 | 职责 | 依赖 |
| --- | --- | --- |
| `src/core` | 数据模型、落位规则、坐标数学、旗帜覆盖、撤销历史、手势状态机 | 无（纯 TS，不依赖 Taro / React / DOM） |
| `src/render` | Canvas 2D 渲染、精灵加载、配色与字体主题 | `core`、`assets/comps` |
| `src/store` | 编辑状态唯一持有者（`LayoutDoc` + 选中态）、撤销栈、事件广播 | `core` |
| `src/services` | 本地存储、图片导出、方案码编解码 | `core`、`render`（导出） |
| `src/hooks` | 复用页面逻辑（导出流程、系统安全区） | `services` |
| `src/components` | 顶栏、工具栏、放置面板、各类抽屉与弹窗 | `core` 类型、`services` 类型 |
| `src/pages/index` | 组装画布、手势分发、把事件翻译成 store 命令 | 以上全部 |

依赖只允许自上而下：`pages → components/hooks → store/services/render → core`。
`core` 不允许反向依赖任何上层模块，因此可以被 Node 直接单测（见 [构建与调试](./build-and-debug.md)）。

## 数据流

```
触摸事件
  └─ core/gesture（长按 350ms / 移动 10px 判定）
      └─ pages/index 翻译为 store 命令
          └─ store.add / move / remove / setTown / setGridN
              ├─ core/rules.validatePlacement  （越界 / 重叠 / 地形冲突）
              ├─ core/history.push            （快照入栈，上限 30）
              └─ emit → 页面 scheduleDraw（requestAnimationFrame 合帧）
                    └─ render/renderer.renderScene
```

`store` 是唯一数据源，UI 不保存任何布局的副本；所有变更都必须经过 store 命令，才能同时获得校验与撤销能力。

## 渲染管线

`renderScene(ctx, scene, viewport, options)` 是唯一渲染入口，三处复用：

1. **画布实时渲染**：`options.interactive` 控制是否画选中框与虚影
2. **导出图**：`options.ringBlocks` 打开色块城镇模式，见 [导出](./export.md)
3. **落位虚影**：`scene.preview` 传入待落位组件，用半透明色预示能否放下

绘制顺序：底盘 → 网格线 → 地球加成范围 → 势力范围 → 组件美术 → 选中框 / 虚影 → 城镇名。

几个刻意保留的约束：

- **势力范围只描外轮廓**：先 `computeMaskCells` 求覆盖格集合，再对每格判断上下左右邻居是否也在这个集合里，只描「邻居未覆盖」的边。整块势力范围因此只有一个外框，旗帜重叠处不会出现内部描边。
- **城镇名在屏幕空间绘制**：网格变换会把文字拉斜，所以组件图形在世界空间画，名字在屏幕空间按组件中心点定位后再画。
- **拖动降级**：手势进行中跳过城镇名排版与部分装饰（`simplified`），松手后补一次完整重绘，保证拖动帧率。

## 撤销与重做

- 快照式（整份 `LayoutDoc` 深拷贝），不是操作指令式 —— 逻辑简单、不会出现「撤销一半」的中间态
- 栈底永远是初始态（含居中的熊坑），撤销到栈底即停，任何情况下都不会出现「没有熊坑」的画布
- 上限 30 步，超出时丢弃最旧一步
- **平移与缩放不入栈**：它们不是内容修改，入了栈会让撤销变得难用

## 持久化

| 键 | 内容 |
| --- | --- |
| `bearpit_layout_v1` | 当前画布（防抖 1.5s 写入） |
| `bearpit_plans_v1` | 方案槽位，最多 3 套 |
| `bearpit_draft_dirty_v1` | 是否存在未保存为方案的草稿 |
| `bearpit_guide_seen` | 是否已看过操作指南 |

读取时统一走 `core/model.migrateDoc` 做迁移与校验：非法规格、越界组件直接丢弃，熊坑缺失则补一个、重复则只保留一个。损坏数据的表现是「少几个组件」，而不是白屏。

## 新增一个组件要改哪些地方

以新增「联盟矿场」为例，完整链路是：

1. `core/model.ts`：`COMP_SPECS` 增加规格（占格、是否可删、是否地形、是否唯一）
2. `core/model.ts`：`PaletteKey` 与 `paletteItem` 增加放置面板入口
3. `render/sprites.ts` / `spriteLoader.ts`：注册美术资源键
4. `render/renderer.ts`：尺寸与贴地参数（`SPRITE_*` 常量）
5. `services/shareCode.ts`：`TYPE_CHARS` 分配一个类型字符，否则分享码无法携带
6. `render/renderer.ts`：导出时的色块配色（若需要）

漏掉第 5 步是典型坑：组件能在本地保存，但一分享就丢。
