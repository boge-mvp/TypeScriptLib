---
description: 构建工具链、Rollup 插件、AST 转换、发包/Schema/DTS 脚本、WebP 工具与 Demo 工程地图
keywords: [toolchain, rollup, ast, buildLibrary, rollupPack, compile, bundleLayouts, webp, demo, dts]
status: active
---

# 工具链与 Demo 地图 (`maps/toolchain.md`)

> 符号定位统一采用 `文件路径 :: 精确符号名`，不记录物理行号。

## 1. `index.js` 导出入口与 Rollup 插件

- `index.js` — 工具链主入口，汇总导出 26 个 API（打包、插件、管线原子能力、布局校验与辅助工具）
  - 打包入口：`buildLibrary`、`rollupPack`、`compile`、`bundleLayouts`
  - 插件与 AST：`rollupRename`、`generics`、`decorators`、`addMetadata`、`createNamespaceTransformer`、`scanNode`
  - 管线原子：`buildPolyfillBundle`、`buildTslibHelpers`、`concatSource`、`namespaceAssign`、`namespaceConverge`、`astDependencies`
  - 布局校验：`createValidator`、`LayoutValidator`
  - 辅助工具：`webp`、`clean`、`log`、`writeFile`、`createDirectory`、`findFilesSync`、`expandGlobSync`、`globMatch`
- `rollup-plugin-rename.js :: rollupRename` — Rollup 产物重命名插件
- `rollup-plugin-generics.js :: parseGenerics` — 泛型元信息提取插件（`index.js` 导出名 `generics`）
- `rollup-plugin-decorators.js :: analyzeAndProcessDecorators` — 装饰器依赖扫描与入口注入插件（`index.js` 导出名 `decorators`）
- `typescript-parse.js :: addMetadata, createNamespaceTransformer, scanNode` — TypeScript AST 转换器（命名空间重写、元数据注入与节点扫描）

## 2. `lib/` 自举构建管线

- `lib/build-library.js :: buildLibrary` — 库自举构建主编排（TS 编译 → 依赖排序 → 拼接 → 命名空间包裹 → Polyfill/tslib → 压缩）
- `lib/rollup-pack.js :: rollupPack, defaults, outSource` — 基于 Rollup 的应用/模块打包入口
- `lib/ts-compile.js :: compile` — TypeScript 编译封装（输出内存 JS / `.d.ts`）
- `lib/bundle-layouts.js :: bundleLayouts, encodePayload, deriveKey, validateLayout` — UIFactory JSON 布局扫描、结构校验与二进制资源打包（支持 `mode: "bundle" | "single"`、`compress`、`encrypt`、`extension`、`key`、`outputJson`、`outputBinary` 配置，默认 `{ mode: "bundle", compress: true, encrypt: true }`）
- `lib/layout-validator.js :: LayoutValidator, createValidator, parseJsonWithLoc` — UIFactory 布局多维静态语义校验器（行列号定位、Typo/编辑距离提示、ID唯一性、层级拓扑与生命周期校验）
- `lib/polyfill-plugin.js :: buildPolyfillBundle, babelPolyfillInject, corejsResolve` — Babel 语法降级与 core-js Polyfill 注入
- `lib/tslib-plugin.js :: buildTslibHelpers` — tslib 运行时辅助函数提取与内联
- `lib/concat-source.js :: concatSource, isGlobalSource` — 模块源码/声明合并与 Shader 内联
- `lib/namespace-wrap.js :: namespaceAssign, namespaceVerify, namespaceConverge` — `window.<ns>` IIFE 与 `declare namespace` 包裹
- `lib/ast-dependencies.js :: sortFilesByDependencies, analyzeDependencies, analyzeInheritance, clearCache` — 基于 AST 的文件拓扑排序（默认导出函数被 `index.js` 命名为 `astDependencies`）
- `lib/util.js :: clean, expandGlobSync, globMatch, findFilesSync, writeFile, createDirectory, log` — 文件、Glob 与日志基础工具

## 3. `scripts/` 与 `webp/` 工具

- `scripts/packNpmLib.js :: removeTemp, packResources` — npm 发布前资源打包（刷新根 `bin/`、`dist/`、`docs/`）与临时目录清理
- `scripts/gen-uifactory-schema.js :: typeNodeToSchema, collectAllMembers, validateValue, validatePanelLayoutSemantics` — 从 `TSCore/src/com/uifactory/config/I*Config.ts`（含 `TSCore/src/entity.d.ts`）生成 `AIGuideKit/uifactory-layout.schema.json` 并校验 Demo 布局 JSON
- `scripts/dts-transformer.js :: transformDts, findTargets, computeEditsForRule` — 声明文件 AST 级补丁转换器
- `scripts/dts-patches.js` — 第三方/引擎 `.d.ts` 补丁规则映射表（供 `packNpmLib.js` 调用）
- `webp/ToWebp.js :: Webp` — libwebp v1.3.0 多平台二进制封装（`cwebp`、`str2webpstr`、`buffer2webpbuffer`、`grant_permission`）

## 4. `demo/` 示例工程与构建

- `demo/build.js :: main` — 示例工程总构建入口，依次串联以下子构建：
  - `demo/slot/build.js :: buildSlot` — Slot 示例打包
  - `demo/loader/build.js :: buildLoader` — Loader 示例打包
  - `demo/uifactory/build.js :: buildUIFactory` — UIFactory 示例布局打包与代码编译（通过顶部 `UI_PACK_CONFIG` 集中配置打包与加密模式，当前默认 `mode: "single"` 产出独立 `.bin`，无散装 `.json`）
  - `demo/uifactory/validate-layouts.js` — UIFactory Demo 布局 CLI 校验脚本（支持 `--file`、`--dir`、`--schema`、`--no-typo`、`--strict-int` 等参数）
  - `demo/decorators/build.js :: buildDecorators` — 装饰器全量实验台打包（生成轻量 `res/source_manifest.json` 工程清单、布局打包与 Prism.js 工作台组装）
- `demo/loader/src/LoaderTestApp.ts :: LoaderTestApp` — 资源加载器测试台入口
- `demo/slot/src/SlotTestApp.ts :: SlotTestApp` — 老虎机滚动策略与连线测试台入口
- `demo/uifactory/src/UIFactoryTestApp.ts :: UIFactoryTestApp` — UIFactory 全功能交互检视测试台入口（开发与实机测试规范见 `demo/uifactory/README.md`）
- `demo/decorators/src/DecoratorTestApp.ts :: DecoratorTestApp` — TSCore 装饰器全量实验台入口（HTML5 工作台外壳 + `460×492` Laya/FGUI 沙盒 + Prism.js 源码跳转 + 3 模板 50 条虚拟异构列表演示）
