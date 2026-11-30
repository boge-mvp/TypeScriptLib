# AGENTS.md

## 仓库定位

LayaAir 游戏开发框架（npm 包 `@boge-mvp/game-lib`，发布于 GitHub Packages），pnpm workspace 三包：根（构建工具链 + 发布）、`TSCore/`（核心框架源码）、`GameLib/`（业务库源码）。

自举架构：根 `lib/` 的 `buildLibrary` 工具链（Rollup 管线）构建 TSCore/GameLib 自身；`index.js` 导出 22 个 API（buildLibrary / rollupPack / compile / webp / rollup 插件等）供下游游戏项目使用。

## 常用命令（根目录执行）

- `npm run build:tscore` — 日常源码改动的快速验证闭环（产物 `TSCore/bin/tsCore.js/.min.js/.d.ts`）
- `npm run build:gamelib` — 依赖 `TSCore/bin/*.d.ts`，**必须先跑 build:tscore（顺序敏感）**
- `npm run build` — 完整发布链 clean → tscore → gamelib → packResources（刷新根 `bin/ dist/ webp/ assets/`，即 npm 包内容物）
- `npm run pack` — build + npm pack；`npm run build:demo` — demo 示例工程
- `npm run schema:uifactory` — 从 `TSCore/src/com/uifactory/I*Config.ts` 生成 `AIGuideKit/uifactory-layout.schema.json` 并校验 demo 布局 JSON
- 改 TSCore 源码后根目录 `bin/tsCore.d.ts` 不会立即刷新，需完整 `npm run build`（packResources 阶段）

## Demo 与 Web 页面测试约定

- **严禁私起外部 HTTP 服务**：禁止编写或通过终端拉起临时 Node.js / Python 等静态服务（如 `http-server`）。
- **强制复用 IDEA 内置 Web 服务**：Demo HTML 页面（如 `demo/loader/bin/index.html` 或 `demo/slot/bin/index.html`）的测试与浏览器访问，必须 100% 依托 IntelliJ IDEA 原生内置 Web 服务（端口 `63342`），测试链接统一规范为：
  `http://localhost:63342/TypeScriptLib/<相对路径>`（例如 `http://localhost:63342/TypeScriptLib/demo/loader/bin/index.html`）。
- **IDE 源码打开**：优先通过 IDEA 原生打开功能（或 MCP `open_file_in_editor`）直接调起编辑器查看。

## 验证基线

- 无独立测试套件；**构建成功即唯一闭环标准**（`build:tscore` 输出 117 js / 117 dts 零报错为基线）
- 构建日志的循环依赖警告（eloader↔log↔configkit、uifactory 配置组、app↔eventcontroller）为既有噪音，非错误，无需修复

## 发布（CI）

- 仅 `v*` tag 触发 `.github/workflows/publish.yml`；**push master 不触发任何 CI**
- tag 去 `v` 前缀作为版本号；版本含 `-` 发 `beta` tag，否则 `latest`
- `package.json` 的 `version` 字段是过时的（CI 用 tag 覆盖），不要手动同步它
- CI 环境：pnpm 10 + Node 24 + `pnpm install --frozen-lockfile` —— **改动根 package.json 依赖后必须本地 `pnpm install` 重新生成 `pnpm-lock.yaml` 并一并提交，否则 CI 必挂 `ERR_PNPM_OUTDATED_LOCKFILE`**
- 最新 tag：`git tag --sort=-v:refname`

## 源码约定

- TSCore `strict: true`（`Nullable<T>` 全量标注）、`composite`、include `../libs` + `src`
- 产物命名空间 `tsCore` / `gameLib`；dts 全局注入 `define.d.ts` / `entity.d.ts`
- 源码改动默认保持未提交，由维护者决定提交时机；提交只纳入任务相关文件（`index.js`、`README.md` 等本地改动不得混入任务提交）

## 关键目录

- `lib/` — 构建工具链实现（被 TSCore/GameLib 的 build.js require）
- `template/` — LayaAir/FGUI/Spine 引擎运行时模板库（随包分发）
- `webp/` — libwebp v1.3.0 多平台二进制

## 按需必读规范索引（命中触发条件时强制 `read`）

| 触发场景 | 必读规范文件 | 执行要求 |
|---|---|---|
| 使用 `UIFactory` 创建、重构或修改任何 UI 界面（含布局 JSON 与视图控制器 `.ts`） | `AIGuideKit/UIFactory_AI_UI_Creation_Guide.md` & `AIGuideKit/uifactory-layout.schema.json` | 动手设计或编写代码前**必须先完整读取**，严格遵守 JSON 声明式优先与 FGUI 能力最大化原则 |

## UIFactory 模块维护约定

- **管辖目录与文档**：
  1. 底层代码：`TSCore/src/com/uifactory/` 全目录代码（包含逻辑与排版实现模块及全部 `I*Config.ts` 协议文件）；
  2. 规范矩阵：`AIGuideKit/` 目录核心事实源文档与 Schema（`uifactory-layout.schema.json`、`UIFactory_AI_UI_Creation_Guide.md`、`UIFactory_Engine_Dev_Spec.md`、`UIFactory_Architecture_Philosophy_And_Advantages.md`）。
- **`uifactory-layout.schema.json` 与 `UIFactory_AI_UI_Creation_Guide.md` 维护方略**：
  1. **职责正交划分**：
     - **`AIGuideKit/uifactory-layout.schema.json`（结构与枚举唯一事实源）**：由 `TSCore/src/com/uifactory/I*Config.ts` 通过 `npm run schema:uifactory`（即 `node scripts/gen-uifactory-schema.js`）自动生成，负责精确约束全部字段名、必填项、类型及合法枚举；
     - **`AIGuideKit/UIFactory_AI_UI_Creation_Guide.md`（语义与架构实战手册）**：聚焦 Schema 无法表达的架构选型（`GGraph` vs `GGroup` vs `Panel`）、跨字段因果关系（`GSlider` 满宽/反向对齐、`GList` `autoResizeItem`）、无动态 API 时的 JSON 重建范式及 TS/LayaAir 运行期集成边界，避免与 Schema 重复罗列冗余枚举表。
  2. **正向内容覆盖与持续沉淀**：凡新增/变更 `TSCore/src/com/uifactory/I*Config.ts` 协议，必须执行 `npm run schema:uifactory` 刷新并校验 Schema；凡在开发中暴露出新型运行时或跨字段边界问题，抽象为通用架构契约同步更新至 `UIFactory_AI_UI_Creation_Guide.md`（剥离偶发 Bug 复盘废话）。
- **双向同步与闭环验证要求**：
  1. 规范双向同步：代码变更或实战避坑约束沉淀必须同步更新到 `AIGuideKit/` 对应规范文档；
