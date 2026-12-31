# 画布与坐标数学

所有公式集中在 `src/core/coords.ts`，全部是纯函数，配套断言在 `tests/index.cjs`。

## 两个坐标系

- **世界坐标**：以网格中心为原点、轴对齐的正方形网格，单位是 px（`scale = 1` 时），单格边长 `CELL = 36`
- **屏幕坐标**：世界坐标旋转 45° 并纵向压扁后，落在画布上的菱形网格

## 变换链

屏幕上的格子是菱形，实测水平对角线 : 垂直对角线 ≈ **1.43 : 1**（`DIAMOND_ASPECT`，`Y_SQUEEZE = 1 / 1.43`）。

```ts
ctx.translate(w / 2 + panX, h / 2 + panY)
ctx.scale(scale, scale)
ctx.scale(1, Y_SQUEEZE)      // 先压扁
ctx.rotate(Math.PI / 4)      // 再旋转 45°
```

⚠️ **顺序不可颠倒**。canvas 的矩阵是「后调用先生效」，所以代码里先写 `scale(1, Y_SQUEEZE)` 再写 `rotate(45°)`，实际作用顺序才是「旋转 → 压扁」。
早期写成「先 rotate 后 scale」，菱形就退化成斜置的长方形，1.43:1 完全不生效。

对应的逆变换（用于命中测试与点击定位）：

```ts
rotate45(x, y)   = { x: (x - y) / √2,          y: ((x + y) / √2) * Y_SQUEEZE }
unrotate45(x, y) = { x: (x + sy) / √2,         y: (sy - x) / √2 }   // sy = y / Y_SQUEEZE
```

`worldToScreen` 与 `screenToWorld` 严格互逆，`screenToCell` 在此基础上取整并做边界判断（越界返回 `null`）。这三条都有断言覆盖，改动坐标逻辑时先跑 `npm test`。

## 触控口径：只认 `t.x` / `t.y`

微信小程序 canvas 的 `touch` 事件对象里有两套坐标：

- `t.x` / `t.y`：**相对画布**的坐标
- `t.clientX` / `t.clientY`：相对视口，且拿到的布局框（`boundingClientRect`）与它不是同一基准

历史上曾用 `clientX - rect.left` 计算，结果出现「越远离中心偏移越大、缩放越多偏得越多」的系统性偏移；改回 `t.x` / `t.y` 后偏移消失。结论：

- 小程序端：**只认 `t.x` / `t.y`**
- H5 端：Touch 事件没有 `x` / `y`，才回退到 `clientX - rect.left`

另一个曾经踩过的坑：画布位图高度误用了含导航栏的 `windowHeight`，而 CSS 高度不含导航栏，导致位图被纵向拉伸。现在的做法是 `boundingClientRect` 量出真实显示尺寸，位图尺寸一律 `= 显示尺寸 × dpr`，任何尺寸变化后都重设 `setTransform`（改 `canvas.width` 会重置变换矩阵）。

## 缩放与平移

| 参数 | 值 | 说明 |
| --- | --- | --- |
| `SCALE_MIN` / `SCALE_MAX` | 0.4 / 3 | 硬边界 |
| 橡皮筋 | 超出 0.3 衰减 | `clampScaleRubber`，双指缩放有回弹手感 |
| DPR 上限 | 2 | 更高只增加像素不改善观感，反而拖慢重绘 |

- `zoomAt` 以双指中点为锚点缩放：先算出锚点下的世界坐标，缩放后反推新的 `pan`，保证手指下的内容不移动
- `clampPan` 限制平移范围，不允许把整个网格拖出可视区域；上下边界的余量按菱形压扁后的实际高度计算，不能用正方形网格的边长
- 平移与缩放**不进撤销栈**

## 命中测试

`screenToCell(px, py, view, viewport, gridN)`：

1. 屏幕点 → 世界坐标
2. 加上半格偏移后除以 `CELL` 取整
3. 落在 `[0, gridN)` 之外返回 `null`

组件占用的格子由 `compCells` 展开，命中任意一格即命中组件（`compAt`）。

## 组件贴地

各组件图形不是简单居中，而是「底面贴合网格下两边、距下两边约 1/3 格」。参数集中在 `src/render/renderer.ts`：

- `SPRITE_FILL` / `SPRITE_BASE_W`：底面贴合比例
- `SPRITE_WIDTH_SCALE`：整体缩放（熊坑、旗帜、山水的系数各不相同）
- `SPRITE_OFFSET`：像素级微调（熊坑右下偏移 3%）

这几组常量是逐版对着真机截图调出来的，改动前建议先导出对比图。
