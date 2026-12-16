# AGENTS.md

## 工作区定位

- **场景类型**：代码开发与工程构建。
- **架构概况**：LayaAir 游戏开发框架（npm 包 `@boge-mvp/game-lib`，发布于 GitHub Packages），采用 pnpm workspace 三包自举架构：根构建工具链（`lib/` + `index.js` 导出 26 个 API）+ `TSCore/`（核心框架）+ `GameLib/`（业务与 Slot 库）。

## 首查指针（强制）

1. 任何检索或开发任务开始前，**必须先读取 `REPO_MAP.md`** 获取顶层目录拓扑与领域直达表。
2. 按需读取 `maps/*.md` 定位模块入口符号与核心职责，再使用 `grep` / `glob` 获取实时行号与实现细节（地图严禁硬编码物理行号）。

## 全域普适原则

- **TS 源码约束**：`TSCore` 启用 `strict: true`（`Nullable<T>` 全量标注）与 `composite`，包含 `../libs` + `src`；产物命名空间为 `tsCore` / `gameLib`，`.d.ts` 全局注入 `define.d.ts` / `entity.d.ts`。
- **构建顺序敏感**：`npm run build:gamelib` 依赖 `TSCore/bin/*.d.ts`，**必须先执行 `npm run build:tscore`**；修改 `TSCore` 源码后，根目录 `bin/tsCore.d.ts` 需执行完整 `npm run build`（`packResources` 阶段）才会刷新。
- **Web 测试红线**：严禁私起临时 HTTP 服务（如 `http-server` / Python）；Demo 页面测试强制复用 IDEA 内置服务（端口 `63342`）：`http://localhost:63342/TypeScriptLib/<相对路径>`。
- **Git 提交约定**：源码改动默认保持未提交，由维护者决定提交时机；提交仅纳入任务相关文件，严禁混入 `index.js`、`README.md` 等无关本地改动。
- **产物目录隔离**：严禁在 `docs/` 下存放手写内部地图或规范文档（`npm run clean` 会清空重建）。

## 常用命令速查（根目录执行）

- `npm run build:tscore` — 日常 TSCore 源码快速验证闭环（产物 `TSCore/bin/tsCore.js/.min.js/.d.ts`）
- `npm run build:gamelib` — 构建业务库（前置依赖 `build:tscore`）
- `npm run build` — 完整发布链：`clean` → `tscore` → `gamelib` → `packResources`（刷新根 `bin/ dist/ docs/`）
- `npm run pack` — 完整构建并执行 `npm pack`
- `npm run schema:uifactory` — 从 `TSCore/src/com/uifactory/config/I*Config.ts` 生成 Schema 并校验 demo 布局 JSON
- `npm run validate:layouts` — 校验 UIFactory Demo 布局 JSON（`demo/uifactory/validate-layouts.js`，支持 `--file` / `--dir` / `--no-typo` 等参数）
- `npm run build:demo` — 构建 demo 示例工程

## 关键目录速览

- `lib/` — 构建工具链实现（被 `TSCore`/`GameLib` 的 `build.js` require）
- `template/` — LayaAir/FGUI/Spine 引擎运行时模板库（随包分发）
- `webp/` — `libwebp` v1.3.0 多平台二进制
- `AIGuideKit/` — UIFactory 唯一事实源规范与 Schema 目录（`docs/` 为构建产物，禁止存放手写文档）

## 按需路由索引表（触发场景 ➔ 必读文件）

| 触发场景 | 必读文件 |
|---|---|
| `TSCore` 底层源码检索 | `maps/tscore.md` |
| `GameLib` 业务与 Slot 源码检索 | `maps/gamelib.md` |
| 构建工具链 / `index.js` / `scripts` / `demo` | `maps/toolchain.md` |
| `UIFactory` 使用或内核开发 | `maps/uifactory.md`、`AIGuideKit/UIFactory_AI_UI_Creation_Guide.md`、`AIGuideKit/uifactory-layout.schema.json`、`.opencode/rules/uifactory-maintenance.md` |
| CI 发布 / Demo 页面测试 / 构建基线 | `.opencode/rules/ci-release-and-testing.md` |
| 资源版本哈希 JSON 规范 | `资源哈希配置JSON规范.md` |

## 低摩擦同步契约

- 仅在新增/删除/拆分顶层模块、变更目录职责或重命名已登记核心入口符号时，同步更新 `REPO_MAP.md` 与对应 `maps/*.md`。
- 日常单文件增删、内部实现重构或局部逻辑微调，**免改地图**，保持零维护负担。
