---
description: "TSCore 核心框架子地图（TSCore/src/）：覆盖全局类型注解、应用内核、扩展组件、工具套件、网络、运行时与辅助模块。"
keywords: ["TSCore", "App", "View", "Proxys", "ELoader", "ConfigKit", "Annotations", "UIFactory"]
status: active
---

# TSCore 核心框架子地图 (`TSCore/src/`)

`TSCore` 为底层核心框架（`strict: true`，命名空间 `tsCore`），编译产物为 `TSCore/bin/tsCore.js/.min.js/.d.ts`。
> **UIFactory 专项指针**：`TSCore/src/com/uifactory/`（含 `UIFactory.ts :: UIFactory`、`EPanel.ts`、`EFlexBox.ts`、`ShaderGraph.ts`、`I*Config.ts` 及 `shader/`）完整索引见 `maps/uifactory.md`。

## 1. 全局类型、扩展与注解 (`TSCore/src/global/` & `TSCore/src/*.d.ts`)
- **全局声明**：`TSCore/src/define.d.ts`、`TSCore/src/entity.d.ts :: ComponentData, ActionsData, ClickOnData, EventOnData, EventData, StateFilter, ListRendererData`（构建时注入全局 `.d.ts`）
- **类型与基础原型增强**：`TSCore/src/global/Types.ts :: Nullable, runFun, createUI`、`TSCore/src/global/Strings.ts`、`TSCore/src/global/Arrays.ts`、`TSCore/src/global/Maps.ts`、`TSCore/src/global/Numbers.ts`
- **IOC / 事件 / 定时器注解**：
  - `TSCore/src/global/annotation/Annotations.ts :: getMetaClassName, getBean, Lazy, CallLater, CallDelay, CallDelayByFrame, AppMain, Component, Resource, BindThis, Ready, Bean, Actions, OnResize, ClickOn, EventOn, runApplication`（含 `bindUIFactoryNodeEvents`、`bindPrototypeListRenderers` 与 `registerInstanceDisposeCleanup`：`@ListProvider` 先于 `@ListRenderer` 绑定，`dispose()` 自动置空并回收 `Laya.Handler`）
  - `TSCore/src/global/annotation/FGUIAnnotations.ts :: Fgui, TimerLoop, TimerFrameLoop, RandomTimer, RandomTimerSingle, UIBindView, OnState, ListProvider, ListRenderer, OnListItemClick`

## 2. 应用入口与内核 (`TSCore/src/com/` & `TSCore/src/com/core/`)
- **核心入口**：`TSCore/src/com/App.ts :: App`、`TSCore/src/com/Log.ts :: Log`、`TSCore/src/com/Path.ts :: Path`、`TSCore/src/com/DefineConfig.ts :: DefineConfig`
- **MVC 与事件/碰撞内核 (`com/core/`)**：`TSCore/src/com/core/View.ts :: View`、`TSCore/src/com/core/Proxys.ts :: Proxys`、`TSCore/src/com/core/EventController.ts :: EventController`、`TSCore/src/com/core/OBB.ts :: OBB`
- **Mixins / 行为块 (`com/block/`)**：`TSCore/src/com/block/ViewProxy.ts :: ViewProxy`、`TSCore/src/com/block/ViewBlock.ts :: ViewBlock`、`TSCore/src/com/block/StringBlock.ts :: StringBlock`、`TSCore/src/com/block/ProxyBlock.ts :: ProxyBlock`、`TSCore/src/com/block/BezierCurves.ts :: BezierCurves`、`TSCore/src/com/block/ActionEvent.ts :: ActionEvent`

## 3. FGUI 扩展与自定义视图 (`com/extends/` & `com/view/`)
- **FGUI/Laya 扩展 (`com/extends/`)**：`ELoader.ts :: ELoader`、`EView.ts :: EView`、`EWindow.ts :: EWindow`、`EButton.ts :: EButton`、`ELabel.ts :: ELabel`、`EComboBox.ts :: EComboBox`、`EProxy.ts :: EProxy`、`ESocket.ts :: ESocket`、`ESkeleton.ts :: ESkeleton`、`EResInfo.ts :: EResInfo`、`EDrawTextureCmd.ts :: EDrawTextureCmd`（均位于 `TSCore/src/com/extends/`）
- **通用 UI 组件 (`com/view/`)**：`GSkeleton.ts :: GSkeleton`、`GSpineSkeleton.ts :: GSpineSkeleton`、`GLoader3D.ts :: GLoader3D`、`GGraphicsAni.ts :: GGraphicsAni`、`ProgressBar.ts :: ProgressBar`、`NumButton.ts :: NumButton`、`MessageTip.ts :: MessageTip`、`GamePopupMenu.ts :: GamePopupMenu`、`SkeletonWindow.ts :: SkeletonWindow`、`Upload.ts :: Upload`（均位于 `TSCore/src/com/view/`）

## 4. 网络、工具套件与管理器 (`com/net/`, `com/kit/`, `com/manager/`)
- **网络通信 (`com/net/`)**：`TSCore/src/com/net/AjaxRequest.ts :: AjaxRequest`、`TSCore/src/com/net/SocketClient.ts :: SocketClient`
- **工具套件 (`com/kit/`)**：`ConfigKit.ts :: ConfigKit`、`TimerKit.ts :: TimerKit`、`ScaleKit.ts :: ScaleKit`、`SystemKit.ts :: SystemKit`、`UtilKit.ts :: UtilKit`、`MathKit.ts :: MathKit`、`BindInputKit.ts :: BindInputKit`、`EdgeFloatKit.ts :: EdgeFloatKit`、`LongPressKit.ts :: LongPressKit`（均位于 `TSCore/src/com/kit/`）
- **历史管理 (`com/manager/`)**：`TSCore/src/com/manager/HistoryManager.ts :: HistoryManager`

## 5. 接口契约、运行时与通用工具 (`com/interfaces/`, `com/runtime/`, `com/ranges/`, `com/utils/`)
- **核心接口 (`com/interfaces/`)**：`IView.ts`、`ISkeleton.ts`、`IHttpFilter.ts`、`IFormatPath.ts`、`IController.ts`、`ICommon.ts`、`IAppRunListener.ts`、`IAction.ts`（均位于 `TSCore/src/com/interfaces/`）
- **原生运行时 (`com/runtime/`)**：`TSCore/src/com/runtime/NativeUtils.ts :: NativeUtils`；平台接口 `TSCore/src/com/runtime/interfaces/`（`IMarket.ts`、`IPlatform.ts`、`IPlatformClass.ts`、`ICPlatformClass.ts`、`IConchRenderObject.ts`）
- **范围模型 (`com/ranges/`)**：`TSCore/src/com/ranges/Range.ts :: Range`
- **通用工具 (`com/utils/`)**：`DateUtils.ts`、`HTTPUtils.ts`、`LanguageUtils.ts`、`NumberTween.ts`、`SoundUtils.ts`、`SpineUtils.ts`、`StringUtil.ts`、`TextAniUtils.ts`、`TwinkleAniUtils.ts`、`ValueSwitcher.ts`、`VerifyUtil.ts`（均位于 `TSCore/src/com/utils/`）
