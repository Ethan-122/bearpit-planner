# 构建、测试与真机调试

## 环境要求

| 项 | 版本 | 说明 |
| --- | --- | --- |
| Node.js | ≥ 18（CI 用 20） | Taro 4.1.9 的运行要求 |
| npm | 随 Node | 依赖锁在 `package-lock.json`，用 `npm ci` 可复现 |
| 微信开发者工具 | 最新稳定版 | 真机预览与代码质量扫描都靠它 |

小程序 AppID 为 `wx625449c4d1f4beee`，已写入仓库根目录的 `project.config.json`。

## 命令

```bash
npm ci                # 按 lock 文件安装依赖
npm run dev:weapp     # 开发模式（watch），产物持续输出到 dist/
npm run build:weapp   # 生产构建，产物输出到 dist/
npm run typecheck     # 类型检查（tsc --noEmit --skipLibCheck）
npm test              # 纯逻辑层单测
npm run check:bundle   # 检查产物里是否混入 ?. 与 ??
```

## 产物路径（容易踩的坑）

Taro 构建输出在 **`dist/`**，但微信开发者工具读的是 **`.miniapp/build/weapp/`**
（根 `project.config.json` 的 `miniprogramRoot` 指向这里）。也就是说构建完还要同步一次：

```powershell
Copy-Item -Path dist\* -Destination .miniapp\build\weapp -Recurse -Force
```

然后在开发者工具里点「编译」才会生效。`.miniapp/` 与 `dist/` 都在 `.gitignore` 里，构建产物不入库。

## 单测怎么跑

`core`、`store`、`shareCode` 都是纯 TS，不依赖 Taro，所以测试不需要 Jest：

```
npm test
├─ tsc -p tsconfig.test.json   → 把 src/core、src/store、src/services/shareCode.ts 编译到 .test-build/
└─ node tests/index.cjs        → 直接 require 编译产物，跑断言（零第三方依赖）
```

当前 42 条断言，覆盖坐标互逆、落位三种拒绝原因、山体与水域互不重叠、旗帜范围去重、
撤销 30 步上限与栈底熊坑、网格规格切换的平移与越界拒绝、方案码往返与脏数据拒绝。

新增纯逻辑时请同步补断言——`core` 层的 bug 在真机上排查成本极高。

## CI

`.github/workflows/ci.yml` 两个 job：

| Job | 内容 |
| --- | --- |
| `check` | `npm ci` → `npm run typecheck` → `npm test` |
| `build` | `npm ci` → `npm run build:weapp` → `npm run check:bundle` |

两个 job 在 `ubuntu-latest` 上跑，不涉及真机与云开发，验证的是**可移植性**而非真机表现。

## 微信预览不支持 `?.` 与 `??`

微信「预览」的编译链路不支持可选链（`?.`）与空值合并（`??`），源码里一旦出现，真机预览会直接报
`SyntaxError: Unexpected token .`，而开发者工具模拟器里却可能正常。

因此约定：**源码统一用显式 `if`**，不要写 `a?.b` 或 `a ?? b`；`npm run check:bundle` 与 CI 会扫描产物兜底。

## Windows 智能应用控制（SAC）

开启 SAC 后，系统会拦截 Taro 依赖里的未签名原生模块 `taro.win32-x64-msvc.node`，
表现为构建**静默退出**、产物目录缺失。临时做法是给
`node_modules/@tarojs/cli/dist/index.js` 的脚手架模块加载逻辑加上 `try/catch`。

⚠️ 该补丁位于 `node_modules`，执行 `npm install` / `npm ci` 后会被覆盖，需要重新应用。
这也意味着本机构建成功不代表 CI 成功，反之亦然。

## 真机排查坐标偏移

坐标偏移是本项目历史上最耗时的问题，页面里保留了可开关的自检层：

```ts
// src/pages/index/index.tsx 顶部
const DEBUG_TAP = false   // 复现偏移时改成 true
```

打开后画布左上角会出现参数面板，并叠加三个十字：

| 标记 | 含义 |
| --- | --- |
| 洋红十字 | 手指实际落点（画布坐标 `t.x` / `t.y`） |
| 蓝十字 | `clientX/Y − boundingClientRect` 口径 |
| 青十字 | 命中格中心的理论位置 |

三者重合说明坐标链路正常；洋红与青不重合说明触摸口径或位图尺寸有问题；蓝十字与洋红分离是微信端的常态，
这正是「不要用 clientX 减去布局框」的原因，详见 [画布与坐标数学](./canvas-math.md)。

## 常见问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 改代码后开发者工具没变化 | 只改了源码，没重新构建 | `npm run build:weapp` → 复制产物 → 点「编译」 |
| 真机预览报 `Unexpected token .` | 产物里有 `?.` / `??` | `npm run check:bundle` 定位后改写为显式 `if` |
| 构建无报错但 `.miniapp/build/weapp` 是旧的 | SAC 拦截导致构建静默失败 | 见上文 SAC 补丁 |
| 点击位置整体偏移 | 位图尺寸与 CSS 尺寸不成 dpr 比例 | 检查 `measureCanvas` 与 `applyCanvasSize`，勿用 `windowHeight` |
| 撤销后画布空白 | 历史栈被外部写入破坏 | 撤销栈底恒含熊坑，检查是否绕过 store 直接改 `doc` |
