---
description: "TypeScriptLib (LayaAir @boge-mvp/game-lib) 仓库 Layer 1 总览地图：顶层目录拓扑、隔离区边界、高频领域入口与子地图路由。"
keywords: ["REPO_MAP", "TypeScriptLib", "TSCore", "GameLib", "UIFactory", "buildLibrary", "LayaAir"]
status: active
---

# TypeScriptLib 仓库总览地图

LayaAir 游戏开发框架（`@boge-mvp/game-lib`），采用 pnpm workspace 三包自举架构：根构建工具链（`lib/` + `index.js`）构建 `TSCore/` 与 `GameLib/` 自身，并向下游项目提供构建与打包 API。

## 1. 顶层目录职责与隔离区边界

### 1.1 源码、工具链与核心资产
- `TSCore/`：核心底层框架包（`strict: true`，命名空间 `tsCore`）。包含全局类型/注解（`TSCore/src/global/`）、应用内核与事件（`TSCore/src/com/`）、FGUI 扩展（`TSCore/src/com/extends/`）、工具套件（`TSCore/src/com/kit/`）及纯代码 UI 引擎（`TSCore/src/com/uifactory/`）。
- `GameLib/`：游戏业务与 Slot 引擎包（命名空间 `gameLib`，依赖 `TSCore/bin/*.d.ts`）。包含场景/视图基类、Slot 滚动策略、网络与资源版本加载器、金币/卡牌特效及通用弹窗组件。
- `lib/`：自举构建工具链（`lib/build-library.js :: buildLibrary`、`lib/rollup-pack.js`、`lib/ts-compile.js` 等），供 `TSCore/build.js`、`GameLib/build.js` 与根目录 `index.js` 调用。
- `index.js`：根目录对外主入口，导出 `buildLibrary`、Rollup 插件及构建/压缩 API 供下游游戏项目使用。
- `scripts/`：工程辅助脚本（`scripts/packNpmLib.js`、`scripts/gen-uifactory-schema.js`、`scripts/dts-transformer.js`、`scripts/dts-patches.js`）。
- `demo/`：示例工程集（`demo/build.js`、`demo/uifactory/`、`demo/loader/`、`demo/slot/`）。
- `template/`：随包分发的 LayaAir / FGUI / Spine 引擎运行时模板库。
- `libs/`：第三方与引擎 `.d.ts` 类型声明集合（`LayaAir.d.ts`、`fairygui.d.ts`、`spine-core-3.8.d.ts`、`spine-core-4.0.d.ts` 等）。
- `AIGuideKit/`：UIFactory 唯一事实源规范矩阵（`AIGuideKit/uifactory-layout.schema.json`、`AIGuideKit/UIFactory_AI_UI_Creation_Guide.md`、`AIGuideKit/打包规则.md` 等）。
- `assets/`：框架静态资源（`assets/lib_str.xml`）。
- `webp/`：libwebp v1.3.0 多平台图片压缩工具链（`webp/ToWebp.js` 等）。
- 根目录工程配置：`package.json`、`pnpm-workspace.yaml`、`tsconfig.json`、`AGENTS.md`（工作区行为准则与路由）。

### 1.2 领域子地图（Layer 2）
- `maps/`：各核心领域的结构化符号地图目录，包括：
  - `maps/tscore.md`（`TSCore/src/` 全域入口与模块索引）
  - `maps/gamelib.md`（`GameLib/src/` 业务与 Slot 策略索引）
  - `maps/uifactory.md`（`UIFactory` 纯代码引擎与 Schema 索引）
  - `maps/toolchain.md`（`lib/`、`scripts/`、`demo/`、`index.js` 构建工具链索引）

### 1.3 构建产物与忽略区（严禁手写持久化文档）
- `bin/`：打包汇总后的 `.d.ts` 声明产物目录（由 `npm run build` 的 `packResources` 阶段刷新）。
- `dist/`：打包汇总后的 `.js` / `.min.js` / `.map` 运行时产物目录。
- `docs/`：自动生成的公开文档镜像目录（`npm run clean` 会整目录删除，并在构建时由 `AIGuideKit/` 重建，**严禁在此手写内部地图或规范**）。
- `TSCore/bin/`、`GameLib/bin/`：子包各自编译输出的中间产物目录。

### 1.4 临时排障与方案隔离区
- `scratch/`：临时排障记录、方案草稿与校验报告隔离区，不参与构建与发布。

### 1.5 根级构建辅助模块
- Rollup 插件与 AST 工具：`rollup-plugin-rename.js`、`rollup-plugin-generics.js`、`rollup-plugin-decorators.js`、`typescript-parse.js`、`types.js`、`reserved.js`（详见 `maps/toolchain.md`）。

---

## 2. 高频领域直达表

| 领域 | 核心目录 | 高频入口符号（`路径 :: 符号`） | 子地图 / 规范指针 |
|---|---|---|---|
| **框架内核** | `TSCore/src/` | `TSCore/src/com/App.ts :: App`<br>`TSCore/src/global/Types.ts :: Nullable` | `maps/tscore.md` |
| **游戏业务与 Slot 引擎** | `GameLib/src/` | `GameLib/src/com/manager/APP.ts :: APP`<br>`GameLib/src/com/core/BaseScene.ts :: BaseScene`<br>`GameLib/src/com/core/strategy/SlotScrollStrategyFactory.ts :: SlotScrollStrategyFactory` | `maps/gamelib.md` |
| **UIFactory 纯代码引擎** | `TSCore/src/com/uifactory/`<br>`AIGuideKit/` | `TSCore/src/com/uifactory/UIFactory.ts :: UIFactory`<br>`AIGuideKit/uifactory-layout.schema.json` | `maps/uifactory.md` |
| **构建工具链与示例** | `lib/`、`scripts/`、`demo/`、`index.js` | `lib/build-library.js :: buildLibrary`<br>`scripts/packNpmLib.js`<br>`demo/build.js` | `maps/toolchain.md` |
| **规范与配置参考** | 根目录、`AIGuideKit/` | `资源哈希配置JSON规范.md :: generatedTime`<br>`AIGuideKit/打包规则.md` | `资源哈希配置JSON规范.md` |

---

## 3. 常用命令与检索工作流

### 3.1 根目录常用命令
- `npm run build:tscore` — 日常 `TSCore` 源码改动快速验证闭环（产出 `TSCore/bin/tsCore.js/.min.js/.d.ts`）。
- `npm run build:gamelib` — 构建 `GameLib`（**顺序敏感：依赖 `TSCore/bin/*.d.ts`，必须先跑 `build:tscore`**）。
- `npm run build` — 完整发布链：`clean` → `tscore` → `gamelib` → `packResources`（刷新根 `bin/`、`dist/`、`docs/`）。
- `npm run pack` — 执行完整 `build` 并运行 `npm pack`。
- `npm run schema:uifactory` — 从 `TSCore/src/com/uifactory/config/I*Config.ts` 生成 `AIGuideKit/uifactory-layout.schema.json` 并校验 demo 布局。
- `npm run validate:layouts` — 校验 UIFactory Demo 布局 JSON（`demo/uifactory/validate-layouts.js`，支持 `--file` / `--dir` / `--no-typo` 等参数）。
- `npm run build:demo` — 构建 `demo/` 示例工程。

### 3.2 渐进式代码检索工作流
1. **Layer 1 定位**：先查 `REPO_MAP.md` 确定目标所属子域与子地图指针，避开 `bin/`、`dist/`、`docs/` 等产物区。
2. **Layer 2 导航**：读取对应 `maps/*.md`（如 `maps/tscore.md`、`maps/gamelib.md`、`maps/uifactory.md`、`maps/toolchain.md`），锁定具体文件路径与精确符号名。
3. **实时精确检索**：使用 `grep` / `glob` 在锁定文件或子目录中定位最新实现与实时行号，再按需 `read`。

### 3.3 验证与维护约定
- **构建顺序与刷新**：改动 `TSCore/src/` 后，先执行 `npm run build:tscore` 验证；若需同步刷新根 `bin/tsCore.d.ts` 或继续构建 `GameLib`，须依次执行 `build:gamelib` 或完整 `npm run build`。
- **验证基线**：以构建零报错为闭环标准（`build:tscore` 输出 127 js / 127 dts）；既有循环依赖警告为历史噪音，非阻断错误。
- **CI 发布触发**：仅 `v*` tag 触发 `.github/workflows/publish.yml`；改动根目录 `package.json` 依赖后须本地运行 `pnpm install` 同步更新 `pnpm-lock.yaml`。
- **低摩擦同步**：仅当新增/删除/拆分顶层目录、变更模块职责或重命名已登记核心入口符号时更新本图与 `maps/*.md`；日常内部微调免改地图。
- **Web 测试红线**：Demo 页面测试统一复用 IDEA 内置 Web 服务（`http://localhost:63342/TypeScriptLib/<相对路径>`），严禁私起临时静态 HTTP 服务。
