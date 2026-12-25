---
description: UIFactory 规范文档、Schema 唯一事实源、核心构建管线、组件渲染与声明式配置协议地图
keywords: [uifactory, schema, AIGuideKit, EPanel, EFlexBox, PureList, ShaderGraph, IElementConfig, IBaseElementConfig]
status: active
---

# UIFactory 领域地图 (`maps/uifactory.md`)

> 符号定位统一采用 `文件路径 :: 精确符号名`，不记录物理行号。

## 1. 规范文档与 Schema 唯一事实源（`AIGuideKit/`）

- `AIGuideKit/uifactory-layout.schema.json` — 由 `npm run schema:uifactory` 自动生成，所有组件字段、类型、必填项与合法枚举的**唯一事实源**
- `AIGuideKit/UIFactory_AI_UI_Creation_Guide.md` — AI 界面构建、跨字段因果约束与多端自适应实战指南
- `AIGuideKit/UIFactory_Engine_Dev_Spec.md` — 底层 6 阶段二进制构建管线（对齐 FairyGUI 官方机制）开发规范
- `AIGuideKit/UIFactory_Architecture_Philosophy_And_Advantages.md` — UIFactory 声明式架构哲学与优势白皮书
- `AIGuideKit/打包规则.md` — UI 布局与资源打包规则说明
- `demo/uifactory/README.md` — UIFactory 1280×720 交互检视测试台开发与 FGUI 对齐测试规范

## 2. 引擎核心管线（`TSCore/src/com/uifactory/`）

### 门面入口与构建管线（`pipeline/`）
- `TSCore/src/com/uifactory/UIFactory.ts :: UIFactory, ElementCreator, normalizeConfigKey` — 工厂总入口与元素创建器注册协议（`normalizeConfigKey` 基于 `Strings.ts` 归一化键名，保留 `ui://` 前缀，推荐业务与配置使用无后缀路径如 `res/layout/mainView`）
- `TSCore/src/com/uifactory/pipeline/UIFactoryPipeline.ts :: UIFactoryPipeline` — 6 阶段构建管线调度核心
- `TSCore/src/com/uifactory/pipeline/UIFactoryLayout.ts :: UIFactoryLayout` — 布局解析、关联关系（Relations）与排版计算
- `TSCore/src/com/uifactory/pipeline/UIFactoryLoader.ts :: UIFactoryLoader, parsePayload, DEPENDENCY_KEYS, extractMissingDependencies` — 布局包（`IUILayoutBundle`）与资源异步加载（`parsePayload` 按实际字节内容自动识别明文 JSON / 仅 deflate-raw / AES+deflate-raw / 仅 AES 共 4 种格式，默认扩展名 `"bin"`，已移除 `fgui.UIConfig.packageFileExtension` 回退；含无后缀去重缓存 `_loadedBundles` / `_loadingMap`、`DEPENDENCY_KEYS`（`src`、`vtScrollBar`、`hzScrollBar`、`scrollBar`、`dropdown`、`defaultItem`）及通用递归 `extractMissingDependencies`）
- `TSCore/src/com/uifactory/pipeline/UIFactoryPanelBuilder.ts :: UIFactoryPanelBuilder` — 面板容器构建与视图装配
- `TSCore/src/com/uifactory/pipeline/UIFactoryFlexBoxBuilder.ts :: UIFactoryFlexBoxBuilder` — 弹性盒容器构建与流式排布
- `TSCore/src/com/uifactory/pipeline/UIFactoryGears.ts :: UIFactoryGears` — 控制器联动齿轮（`Gear*`）装配
- `TSCore/src/com/uifactory/pipeline/UIFactoryTransitions.ts :: UIFactoryTransitions` — 动效时间轴（Transition）装配
- `TSCore/src/com/uifactory/pipeline/UIFactoryExtensions.ts :: UIFactoryExtensions` — 自定义扩展组件注册与桥接
- `TSCore/src/com/uifactory/pipeline/UIFactoryAtlas.ts :: UIFactoryAtlas` — 内嵌图集（`atlas`）解析注册与子图纹理切片还原

### 运行时组件（`components/`）与 Shader 渲染（`shader/`）
- `TSCore/src/com/uifactory/components/EPanel.ts :: EPanel` — 声明式面板视图基类
- `TSCore/src/com/uifactory/components/EFlexBox.ts :: EFlexBox` — 声明式弹性布局容器视图
- `TSCore/src/com/uifactory/components/PureList.ts :: PureCodeItemPool, PureList, PureTree` — 纯代码对象池、虚拟列表与树形列表（`PureList.itemProvider` setter 将纯 JSON 路径透明编码为 `pure://` 以绕过 `UIPackage.normalizeURL` 置空，`PureCodeItemPool` 解码还原并注入 `resourceURL` getter 支持虚拟列表异构模板分桶复用）
- `TSCore/src/com/uifactory/components/ShaderGraph.ts :: ShaderGraph` — 自定义着色器图形节点
- `TSCore/src/com/uifactory/shader/ShaderSprite2D.ts :: ShaderSprite2D, IVectorLayer` — 2D Shader 渲染精灵与矢量图层承载
- `TSCore/src/com/uifactory/shader/ShaderPass.ts :: ShaderPass, IShaderPassOptions` — 多 Pass 着色器管线封装
- `TSCore/src/com/uifactory/shader/ShaderCompiler.ts :: ShaderCompiler` — Shader 源码编译与 Uniform 绑定
- `TSCore/src/com/uifactory/shader/DynamicValue2D.ts :: DynamicValue2D` — 2D 动态着色器参数值容器

## 3. 声明式配置协议（`TSCore/src/com/uifactory/config/`）

> 具体字段、类型与枚举均以 `AIGuideKit/uifactory-layout.schema.json` 为准，此处仅按职责分组索引文件。

- **基础与通用**：
  - `IElementConfig.ts :: IElementConfig`（联合根协议）、`IContainerConfig.ts :: IContainerConfig`
  - `IBaseElementConfig.ts :: IBaseElementConfig`（含 `IGear*Config` 齿轮与 `IColorFilterObjectConfig` 滤镜定义）
  - `IViewConfig.ts :: IViewConfig`、`IPaddingConfig.ts :: IPaddingConfig`
- **容器与布局**：
  - `IPanelConfig.ts :: IPanelConfig`、`IFlexBoxConfig.ts :: IFlexBoxConfig`、`IGroupConfig.ts :: IGroupConfig`
  - `IListConfig.ts :: IListConfig`、`ITreeConfig.ts :: ITreeConfig, ITreeNodeConfig`
  - `ILayoutConfig.ts :: ILayoutConfig`、`IFlowLayoutState.ts :: IFlowLayoutState`
- **基础图形与显示控件**：
  - `ITextConfig.ts :: ITextConfig`、`IInputConfig.ts :: IInputConfig`（继承自 `ITextConfig` 的输入框配置）、`ILabelConfig.ts :: ILabelConfig`
  - `IImageConfig.ts :: IImageConfig`、`IIconConfig.ts :: IIconConfig`
  - `IGraphConfig.ts :: IGraphConfig`、`IGraphicsCmdConfig.ts :: IGraphicsCmdConfig`
  - `IShaderGraphConfig.ts :: IShaderGraphConfig`
- **交互与媒体控件**：
  - `IButtonConfig.ts :: IButtonConfig`、`IComboBoxConfig.ts :: IComboBoxConfig`
  - `ISliderConfig.ts :: ISliderConfig`、`IProgressBarConfig.ts :: IProgressBarConfig`、`IScrollBarConfig.ts :: IScrollBarConfig`
  - `IMovieClipConfig.ts :: IMovieClipConfig`、`ISpineConfig.ts :: ISpineConfig`
- **控制器、动效与打包**：
  - `IControllerConfig.ts :: IControllerConfig, IControllerPageDef, IControllerActionConfig`
  - `ITransitionConfig.ts :: ITransitionConfig, ITransitionItemConfig, ITransitionPathPointConfig, TransitionActionType`
  - `ITransitionTargetValue.ts :: ITransitionTargetValue, IFguiTransitionItem, IFguiTransitionTweenConfig`
  - `IUILayoutBundle.ts :: IUILayoutBundle, IAtlasRect, IAtlasSize, IAtlasFrame, IAtlasMap`
