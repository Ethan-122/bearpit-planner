# 熊坑规划工具

[![CI](https://github.com/Ethan-122/bearpit-planner/actions/workflows/ci.yml/badge.svg)](https://github.com/Ethan-122/bearpit-planner/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-All%20Rights%20Reserved-red.svg)](./LICENSE)

《无尽冬日》玩家自制的联盟熊坑迁城点位布局规划**微信小程序**（非官方，玩家自制）。

在菱形网格画布上摆放联盟旗帜、城镇、联盟矿场、地球装扮与地形，直观检查它们与熊坑（3×3 居中）的位置关系，
并把整张布局导出成带圈层配色的高清图片发给盟友。

> **文档导航**
> [架构与分层](./docs/architecture.md) ·
> [画布与坐标数学](./docs/canvas-math.md) ·
> [方案码格式](./docs/share-code.md) ·
> [图片导出](./docs/export.md) ·
> [构建、测试与真机调试](./docs/build-and-debug.md) ·
> [变更记录](./CHANGELOG.md)

## 立即体验

- **网页版演示**（无需微信）：<https://37t2xmkq7gbpchx9g7n.traesite.cn>
  拖动 / 缩放、放组件、看势力范围与地球加成、改网格、导出预览都能用；
  保存到相册、微信分享、云端方案依赖小程序原生能力，网页版不可用。
- **小程序正式版**：微信「搜一搜」搜索 **熊坑规划工具** 即可进入。

## 技术亮点

| 亮点 | 具体做法 |
| --- | --- |
| 自研等轴测坐标体系 | 菱形水平 : 垂直 = 1.43 : 1（游戏内实测）；`rotate45` / `unrotate45` 与 `worldToScreen` / `screenToWorld` 严格互逆，命中测试、拖拽、缩放锚点共用同一套数学。曾定位到「触摸 `clientX` 与布局框基准不一致」造成的比例偏移，改为只认画布坐标后彻底消除 |
| 单一渲染入口 | 实时画布、落位虚影、导出图共用 `renderScene`，视觉一致性由结构保证；导出按 3× 超采样、最长边限制 3200px，圈层色块与免责声明一次绘制完成 |
| 方案码编解码 | 布局压成纯文本 `BP1.*`，约 6 字节/组件；超过 900 字节分享卡片安全线自动降级；11 项校验（前缀 / 校验和 / 规格 / 越界 / 重叠 / 熊坑唯一 / 名称长度…）拒绝一切脏数据，绝不部分载入 |
| 性能与体积治理 | 手势合帧（同帧多次移动只重绘一次）、势力范围覆盖集合缓存、DPR 上限 2、拖动期间降级绘制；素材压缩到 360px / 128 色，小程序主包 1.65 MB → 553 KB |
| 工程化 | 42 条纯逻辑单元测试（Node 直跑，零测试框架依赖）、ESLint + Stylelint、GitHub Actions 跑类型检查 / 单测 / 构建 / 产物语法检查 |

```mermaid
flowchart TB
  page["pages/index<br/>手势分发 · 命令组装"] --> comp["components<br/>顶栏 / 工具栏 / 抽屉"]
  page --> store["store<br/>状态唯一持有者 + 撤销栈"]
  page --> svc["services<br/>本地缓存 / 导出 / 方案码"]
  store --> rules["core/rules<br/>落位校验"]
  store --> core["core<br/>模型 / 坐标 / 旗帜覆盖"]
  svc --> core
  svc --> render["render/renderer<br/>renderScene"]
  render --> core
```


## 功能

**画布**：菱形网格（水平 : 垂直 ≈ 1.43 : 1，与游戏内实测一致），四档规格 21 / 31 / 41 / 51，默认 31；
双指缩放 + 单指拖拽平移，缩放范围 0.4–3，平移有边界钳制。

**组件**

| 组件 | 占格 | 说明 |
| --- | --- | --- |
| 熊坑 | 3×3 | 全局唯一、不可删除、初始居中、不计入撤销栈 |
| 联盟旗帜 | 1×1 | 自动显示 3 格半径的势力覆盖，重叠区不加深，只描外轮廓 |
| 城镇 | 2×2 | 可命名（≤ 8 字符，按字符数计），可切换为「地球」装扮 |
| 地球 | 2×2 | 城镇装扮，六阶：一二阶辐射 2 格、三四五阶 4 格、六阶 6 格；重叠时以高阶为准 |
| 联盟矿场 | 2×2 | 可多实例放置 |
| 山体 / 水域 | 1×1 | 禁放地形，与任何组件（含彼此）都不可重叠 |

**编辑**：点空格弹出底部放置面板 → 选中组件即以该格为锚点落位；长按 350ms 拖动组件；撤销 / 重做 30 步；
本地自动保存（1.5s 防抖）。

**方案**：每个用户最多 3 套方案槽位，支持存入、载入、改名、删除；启动为空白画布，有未保存草稿时提示恢复；
分享通过纯文本方案码实现，转发卡片自动携带，超长自动降级。

**导出**：整张内容区（不是当前视口）重绘为图片，城镇与矿场按圈层填充色块并显示名字，
3 倍超采样、最长边 3200px，右上角带半透明免责小字，保存到相册。

## 界面

| 起始页 | 菱形网格画布 |
| --- | --- |
| ![起始页](./docs/images/landing.png) | ![画布](./docs/images/canvas.png) |

> 左图为 H5 预览自动生成（390×844），右图为真机截图。真机的字体、状态栏与胶囊按钮呈现会和 H5 略有差异。

## 技术栈

- Taro 4.1.9 + React 18 + TypeScript + Sass（Webpack 5）
- 画布为**纯 Canvas 2D 自绘**，交互画布、落位虚影、导出图共用同一个 `renderScene`，视觉一致性由代码结构保证
- `src/core` 为纯逻辑层，不依赖 Taro / React / DOM，可直接用 Node 单测

## 快速开始

```bash
npm ci                 # 安装依赖（锁在 package-lock.json）
npm run build:weapp    # 生产构建，产物输出到 dist/
```

构建产物需要同步到开发者工具读取的目录（`project.config.json` 的 `miniprogramRoot`）：

```powershell
Copy-Item -Path dist\* -Destination .miniapp\build\weapp -Recurse -Force
```

然后用微信开发者工具「导入项目」选择仓库根目录，点「编译」即可在模拟器或真机预览。
AppID 已配置为 `wx625449c4d1f4beee`。细节与常见坑见 [构建与调试](./docs/build-and-debug.md)。

## 质量保障

```bash
npm run typecheck     # 类型检查
npm run lint          # ESLint + Stylelint
npm test              # 纯逻辑层 42 条断言
npm run check:bundle  # 扫描产物里的 ?. 与 ??（微信预览不支持）
```

`.github/workflows/ci.yml` 在每次推送与 PR 时跑：`check`（类型检查 + lint + 单测）、`build`（小程序构建 + 产物语法检查）。

## 代码阅读路线

想快速判断代码质量，按顺序看这 5 个文件即可，每个都不长：

1. `src/core/model.ts` — 数据模型与组件规格表，全局唯一事实来源
2. `src/core/rules.ts` — 落位校验：越界 / 与他物重叠 / 地形冲突
3. `src/core/coords.ts` — 菱形网格的坐标变换与命中测试
4. `src/render/renderer.ts` — 单一渲染入口，实时画布与导出共用
5. `src/store/store.ts` — 编辑命令与 30 步撤销栈

再往下读：[docs/architecture.md](./docs/architecture.md) 有分层与依赖方向说明。

## 目录结构

```
bearpit-planner/
├── src/
│   ├── core/          # 纯逻辑：数据模型、落位规则、坐标数学、旗帜覆盖、撤销历史、手势
│   ├── render/        # Canvas 渲染器、精灵加载、配色与字体
│   ├── store/         # 编辑状态唯一持有者 + 撤销栈 + 事件广播
│   ├── services/      # 本地存储、图片导出、方案码编解码
│   ├── hooks/         # 导出流程、系统安全区
│   ├── components/    # 顶栏、工具栏、放置面板、设置/方案/指南抽屉
│   ├── pages/index/   # 主页面：手势分发与命令组装
│   └── assets/comps/  # 组件美术（透明底 PNG，360px / 128 色）
├── tests/             # 纯逻辑层断言（Node 直跑，零依赖）
├── tools/             # 构建产物语法自检
├── docs/              # 架构、坐标、方案码、导出、构建调试
├── config/            # Taro 构建配置
├── .github/           # CI 与 Issue / PR 模板
├── CHANGELOG.md
└── project.config.json
```

## 已知限制

- **只面向微信小程序**：H5 可编译，但主要用于浏览器里调试导出效果，未做适配
- **数据只在本机**：本地缓存 + 3 套方案槽位，换设备或清缓存不迁移；没有云端同步与账号体系
- **分享靠方案码**：受分享卡片长度限制，超过 900 字节降级为普通卡片，需要手动复制方案码
- **不支持协作**：导出的是静态图片，多人同时编辑同一份布局做不到
- **网格档位固定**：只有 21 / 31 / 41 / 51 四档，不支持自定义边长
- **自动化测试只覆盖纯逻辑层**：画布渲染、手势与真机表现依赖人工验证，CI 不做真机回归
- **美术为自制素材**：组件图已压缩到 360px / 128 色以控制主包体积，放大查看会有轻微色阶

## 版本

当前版本 **v1.6.1**，逐版变更见 [CHANGELOG.md](./CHANGELOG.md)。

```bash
git tag -l                     # 查看全部版本标签
git show v1.5.2                # 查看某个版本的完整改动
git checkout v1.4.2 -- .       # 仅还原文件到某个版本（不移动分支）
```

## 免责声明

本项目为玩家个人制作的辅助规划工具，与《无尽冬日》游戏官方及其关联公司没有任何关系，未获官方授权或认可，
也不提供任何游戏数据修改能力。游戏中请以实际画面为准，使用本工具产生的任何后果由使用者自行承担。

## 许可

**保留所有权利（All rights reserved）**，详见 [LICENSE](./LICENSE)。

允许在 GitHub 上 fork 本仓库用于阅读代码与提交 Issue / PR，也允许克隆到本地自用；
未经作者书面许可，不得复制分发、二次发布或用于商业用途。
