---
description: "UIFactory 引擎维护约定、Schema 自动生成与 AIGuideKit 双向同步规范"
keywords: [UIFactory, AIGuideKit, schema, I*Config.ts, gen-uifactory-schema]
globs: ["TSCore/src/com/uifactory/**", "AIGuideKit/**", "scripts/gen-uifactory-schema.js"]
---

# UIFactory 模块维护与规范同步

## 按需必读规范索引（命中触发条件时强制 `read`）

| 触发场景 | 必读规范文件 | 执行要求 |
|---|---|---|
| 使用 `UIFactory` 创建、重构或修改任何 UI 界面（含布局 JSON 与视图控制器 `.ts`） | `AIGuideKit/UIFactory_AI_UI_Creation_Guide.md` & `AIGuideKit/uifactory-layout.schema.json` | 动手设计或编写代码前**必须先完整读取**，严格遵守 JSON 声明式优先与 FGUI 能力最大化原则 |

## UIFactory 模块维护约定

- **管辖目录与文档**：
  1. 底层代码：`TSCore/src/com/uifactory/` 全目录代码（包含逻辑与排版实现模块及全部 `I*Config.ts` 协议文件）；
  2. 规范矩阵：`AIGuideKit/` 目录核心事实源文档与 Schema（`uifactory-layout.schema.json`、`UIFactory_AI_UI_Creation_Guide.md`、`UIFactory_Engine_Dev_Spec.md`、`UIFactory_Architecture_Philosophy_And_Advantages.md`）。
  3. **产物目录隔离提示**：`docs/` 为构建产物目录（`npm run clean` 会删除重建），规范源以 `AIGuideKit/` 为准，严禁将规范或内部文档写入 `docs/`。

- **`uifactory-layout.schema.json` 与 `UIFactory_AI_UI_Creation_Guide.md` 维护方略**：
  1. **职责正交划分**：
     - **`AIGuideKit/uifactory-layout.schema.json`（结构与枚举唯一事实源）**：由 `TSCore/src/com/uifactory/config/I*Config.ts` 通过 `npm run schema:uifactory`（即 `node scripts/gen-uifactory-schema.js`）自动生成，负责精确约束全部字段名、必填项、类型及合法枚举；
     - **`AIGuideKit/UIFactory_AI_UI_Creation_Guide.md`（语义与架构实战手册）**：聚焦 Schema 无法表达的架构选型（`GGraph` vs `GGroup` vs `Panel`）、跨字段因果关系（`GSlider` 满宽/反向对齐、`GList` `autoResizeItem`）、无动态 API 时的 JSON 重建范式及 TS/LayaAir 运行期集成边界，避免与 Schema 重复罗列冗余枚举表。
  2. **正向内容覆盖与持续沉淀**：凡新增/变更 `TSCore/src/com/uifactory/config/I*Config.ts` 协议，必须执行 `npm run schema:uifactory` 刷新并校验 Schema；凡在开发中暴露出新型运行时或跨字段边界问题，抽象为通用架构契约同步更新至 `UIFactory_AI_UI_Creation_Guide.md`（剥离偶发 Bug 复盘废话）。

- **双向同步与闭环验证要求**：
  1. 规范双向同步：代码变更或实战避坑约束沉淀必须同步更新到 `AIGuideKit/` 对应规范文档；

- **`v2.7.3` 运行时与打包工具维护检查要点**：
  1. **键名归一化**：涉及布局注册、查询或扩展时统一走 `UIFactory.normalizeConfigKey`（业务与示例推荐无后缀路径，保留 `ui://` 前缀）；
  2. **加载器格式与扩展名**：`UIFactoryLoader.parsePayload` 按字节内容识别 4 种格式（明文 JSON / 仅 deflate-raw / AES+deflate-raw / 仅 AES），默认扩展名 `"bin"`，严禁回退至 `fgui.UIConfig.packageFileExtension`；
  3. **依赖递归键**：若新增可引用外部子布局的配置字段，同步更新 `UIFactoryLoader.DEPENDENCY_KEYS`（当前含 `src`、`vtScrollBar`、`hzScrollBar`、`scrollBar`、`dropdown`、`defaultItem`）；
  4. **打包工具向后兼容**：修改 `lib/bundle-layouts.js` 时保留 `bundleLayouts` 默认 `{ mode: "bundle", compress: true, encrypt: true }` 契约及 `encodePayload` / `deriveKey` 导出。
