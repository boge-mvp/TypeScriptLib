---
description: 面向 AI 智能体与开发者的 UIFactory 纯代码 UI 构建、声明式 JSON 布局与多端自适应实战指南
keywords: [UIFactory, FGUI, JSON布局, 多端自适应, Gears, Transitions]
status: active
---

# UIFactory 纯代码 UI 构建与多端自适应指南 (面向 AI 界面构建与代码生成)

> **文档性质**：面向代码生成智能体（AI Agent）及开发者的 **UIFactory 架构与语义契约实战指南**。
> **JSON Schema 单一字段事实源**：同级目录下的 [`uifactory-layout.schema.json`](./uifactory-layout.schema.json)（发布包中位于 `docs/uifactory-layout.schema.json`；框架源码仓库中位于 `AIGuideKit/uifactory-layout.schema.json`，由 `TSCore/src/com/uifactory/config/I*Config.ts` 通过 `node scripts/gen-uifactory-schema.js` 自动生成）。所有组件字段名、必填项、数字/字符串枚举值以该 Schema 为唯一事实源，本文档聚焦 **Schema 无法表达的架构选型、标准构建流水线与运行期契约**。
> **命名空间约定**：纯代码工厂入口在全局或框架中以 `UIFactory` 命名暴露，本文示例直接以 `UIFactory.xxx` 语法示范。

---

## 一、 核心定位、标准流水线与职责边界 (Scope, Pipeline & Selection)

### 1.1 职责正交与单一事实源

使用 `UIFactory` 构建或维护界面时，遵循**“声明式 JSON 主导视图与状态、TypeScript 极简绑定数据与交互”**的正交分工模型：

1. **JSON 布局层（静态配置边界）**：所有 UI 布局树存放于独立的静态 JSON 文件（如 `res/layout/*.json`），完整承载以下声明式能力：
   - **状态联动与属性切换（10 大 Gears）**：通过 `gearText`、`gearColor`、`gearDisplay` / `gearDisplay2`、`gearXY` / `gearSize`、`gearLook`、`gearAnimation`、`gearIcon`、`gearFontSize` 随控制器切页自动驱动；
   - **交互组件原生状态与互斥**：通过 `GButton` 的 `mode: "Check" / "Radio"`、`title` / `selectedTitle`、`relatedController` + `pageId`、`downEffect` 实现多态与互斥；
   - **控制器双向联动**：在 `GList` / `GComboBox` 声明 `selectionController`，在滚动容器声明 `pageController`，由 FGUI 底层自动同步选中状态与控制器页；
   - **自适应排版与相对约束**：通过 `relations` 相对关联、`flexbox` 流式布局与 `layout` 百分比对齐响应尺寸变化；
   - **补间与切页动效**：通过 `transitions` 与控制器 `actions`（`playTransition`）声明式配置动画。
2. **TypeScript 视图层（最小化运行期边界）**：`.ts` 视图控制器仅承担三类职责：
   - 纯交互事件订阅（如按钮点击、控制器 `STATE_CHANGED`）；
   - 动态业务数据填充（如 `GList.itemRenderer`、文本/进度数值更新）；
   - 构造期静态参数的运行期变更（按 3.2.6 节执行“克隆修改 JSON ➔ 重建实例”）。
   - 构造期静态不变性配置（如按钮 `opaque: true`、固定节点的 `touchable: false` / `grayed`）须 100% 声明于 JSON 布局中，严禁在 `itemRenderer` 或 `onConstruct` 对固定不变属性重复赋值。

### 1.2 AI 标准串行构建流水线 (Standard Build Pipeline)

生成或重构任何界面时，按以下四阶段串行推进，确保输出收敛且符合 Schema：

1. **Phase 1 — 选型与组件拆分**：按 1.3 节与 2.3 节确定组件类型（`graph` / `group` / `panel` / `flexbox`），将拥有独立状态机或动效的子模块拆分为独立 JSON 文件。
2. **Phase 2 — 静态 JSON 声明**：编写 `res/layout/*.json`，同步补齐 `relations`（含 4.4 节文本关联）、`controllers`、`transitions` 与几何轴心点。
3. **Phase 3 — Schema 与语义静态校验**：对照同级目录的 [`uifactory-layout.schema.json`](./uifactory-layout.schema.json) 验证字段名、必填项与枚举合法性；业务工程引入 `@boge-mvp/game-lib` 后，可直接在本地调用 `const { createValidator } = require("@boge-mvp/game-lib"); createValidator().validateDirectory("./res/layout")` 进行离线行列定位与语义防呆校验（框架源码仓库内可直接执行 `npm run validate:layouts` 或 `npm run schema:uifactory`）。注意：校验工具（`LayoutValidator` / `createValidator`）与合包转换工具（`bundleLayouts`）默认开启 `forceInteger: true`（在校验/转换时对坐标、宽高、字体大小的小数部分强制抹去并转为整型，同时产生警告；若显式传入 `forceInteger: false` 或 CLI `--strict-int`，发现非整数配置将直接报错/抛错阻断）。
4. **Phase 4 — TS 极简绑定**：挂载布局后绑定交互事件与 `itemRenderer`，遵守第七章运行期类型契约。

### 1.3 三级技术选型与渲染树准入契约

所有应用界面均位于 FGUI `GRoot` 统一的自适应视口与事件树内（底层原生显示对象如 `Laya.Sprite` / `Text` / `Image` 脱离 `GRoot` 缩放与 `ScrollPane` 裁剪体系，非内置原生对象须按第七章通过 `GGraph.setNativeObject` 桥接）：

```
                            需要创建 UI 元素 / 组件
                                       │
          ┌───────────────────────────┴───────────────────────────┐
  ① 优先命中：UIFactory 支持的 19 类组件与声明式控制器/动效？       ② 兜底：自定义原生显示对象（粒子/自定义 Sprite）？
          │                                                       │
          ▼                                                       ▼
   【使用 UIFactory 工厂配置化创建】                          【GGraph.setNativeObject 桥接挂载】
   UIFactory.createElement / createPanel / createFlexBox     在 JSON 中声明 graph 占位，运行期创建原生对象并桥接
   （标准容器单遍定位；flexbox 自动执行两遍流式排版）              （保持在 FGUI 命名空间，与工厂产物无缝混排）
```

### 1.4 渲染载体封闭性与外部 DOM 授权准入契约 (Rendering Boundary & External DOM Gate)

1. **框架 API 与依赖库封闭边界**：所有界面结构、图形绘制、渐变与视觉特效，统一依托框架提供的声明式与运行期 API（`UIFactory`、`fgui`、`Laya`、自定义 2D Shader）及项目既定依赖库完成，确保渲染对象全部纳入引擎显示树、视口缩放体系与跨端管线（同步兼容 H5/WebGL 与 LayaNative2.0）。
2. **标准内置替代路径**：常规图形与动态绘制优先采用 `GGraph` 或 `ShaderGraph`（`addShader` / `setShader` 原生混合着色器方案）实现，不依赖浏览器原生 DOM 节点或自建 `<canvas>`（`document.createElement("canvas")`、`Laya.HTMLCanvas` 等会脱离引擎树与视口缩放并在原生端受限）。
3. **外部原生 DOM 显式授权门禁**：若遇到框架 API 与既定依赖库无法覆盖、确需借助原生 DOM 或自建 `<canvas>` 实现的功能，**实施前须先向用户发出明确提示（说明框架能力边界、跨端兼容影响与改动范围），待获得显式授权后再进行原生 DOM 实现**；未经授权不擅自引入原生 DOM 或自建 Canvas 方案。

---

## 二、 响应式与人机工程学排版契约 (Responsive & Ergonomic Spec)

### 2.1 响应式自适应与容器尺寸前置条件

1. **整型像素值硬约束（坐标、宽高、字号）**：
   - **默认 UI 配置文件（`res/layout/*.json`）中，组件的坐标（`x` / `y`、`layout.offsetX` / `layout.offsetY`、`gearXY` 像素坐标）、宽高（`width` / `height`、`gearSize` 宽高）以及文字字体大小（`fontSize`、`titleFontSize`、`gearFontSize`）必须为整数（整型像素值）**，不写带小数的像素值；
   - 百分比自适应定位与比例适配统一使用 `layout`（`leftPercent` / `rightPercent` / `topPercent` / `bottomPercent`，取值 `0~1`）或 `relations`（`usePercent: true`），不在 `width` / `height` 中填小数。
2. **相对定位与百分比优先**：
   - 优先通过 `layout: { alignX: "center", alignY: "middle" }` 或 `leftPercent / rightPercent / topPercent / bottomPercent`（`0~1` 比例值）进行弹性定位；普通 `panel` 使用依赖父宽高的 `layout` 时，父容器须显式定义整型 `width` / `height`（`validateLayoutConfig` 阶段执行预处理转换并校验）；
   - 绝对坐标 `x / y` 作为辅助微调手段使用，且须为整数。
3. **自适应尺寸与流式折行尺寸前置条件**：
   - 容器与面板如需随父容器按比例自适应拉伸或定位，统一通过 `layout`（`leftPercent` / `rightPercent` / `topPercent` / `bottomPercent`，取值 `0~1`）或 `relations`（`usePercent: true`）实现，而组件自身的 `width` / `height` 保持整型像素值；
   - **流式换行前置条件**：配置 `type: "flexbox"` 且 `layoutType: "horizontal"`、`flexWrap: true` 时，**父容器必须显式声明整型 `width`**（物理像素），以便引擎推算单行折行阈值并自动撑开总高度。
4. **1:1 视口布局与独立工厂定位契约**：
   - 面板容器直接按目标视口 `1:1` 布局（包含 `GComboBox` 等弹窗组件的面板若使用 `scaleX/scaleY` 缩放，会导致挂载于 `GRoot` 的下拉弹窗宽度失配，仅缩放测试靶子本身按需配置 `scale`）；
   - `UIFactoryPipeline.setup_beforeAdd` 与 `createPanel` / `createFlexBox` 已自动应用 `elData.x` / `elData.y`；若调用方未传 `x/y` 或需相对容器重排，挂载前可按需调用 `inst.setXY(...)`。

### 2.2 人机工程学空间网格与触控交互规范

1. **8pt / 4pt 空间度量网格**：间距（`gap`）、内边距（`padding`）、组件高度遵循 8pt / 4pt 网格阶梯（`4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64`）。
2. **触控与光标交互热区标准**：
   - 移动端单个交互目标物理点击热区推荐 $\ge 44 \times 44\text{pt}$ / $48 \times 48\text{dp}$；
   - 小图标（如 `16x16px` / `20x20px`）通过外层容器或透明内边距扩展 Hitbox；相邻可点击元素外间距保持 $\ge 8\text{px}$（推荐 $12\text{px} \sim 16\text{px}$）。
3. **父子嵌套圆角曲率守恒定律**：
   $$R_{\text{outer}} = R_{\text{inner}} + \text{Padding}$$
4. **60-30-10 空间调色与视觉对比度**：
   - **60% 基础主基调色**（大面积背景，如 `#0B0F19` / `#0F172A`）、**30% 结构层级色**（卡片底板与分割线，如 `#1E293B` / `#334155`）、**10% 焦点强调色**（CTA 按钮与选中态，如 `#16A34A` / `#38BDF8`）；常规文本与背景对比度推荐符合 WCAG 2.2（$\ge 4.5:1$）。

### 2.3 组件角色正交划分与 GGraph / ShaderGraph 选型编码规范

1. **GGraph 与 ShaderGraph 的职责边界与选型法则（强制规范）**：
   - **传统绘制与基础几何 ➔ 依旧使用 `GGraph` (`fgui.GGraph`)**：
     - 适用场景：常规线框、卡片底板、面板背景框、纯色多边形、分割线、普通几何图元及原生 Sprite 占位（`setNativeObject`）；
     - 优势：保持 FGUI 原生轻量开销与纯净渲染流，无额外着色器编译损耗。
   - **多 Pass 着色器与自定义渲染顺序 ➔ 选型使用 `ShaderGraph` (`type: "shadergraph"`)**：
     - 适用场景：需要调用 GPU 2D 着色器（如 `addShader` / `setShader` 渲染渐变、流动光效、全息光斑、赛博网格等），或**涉及动态调整 Draw 绘制顺序、将原生矢量与多个着色器层叠穿插编排或需要精细控制单个渲染图层显隐**的场景；
     - 底层机理：由 `ShaderSprite2D` 彻底接管全部光栅化管线，外部引擎不插手默认绘制，渲染队列由 `renderQueue` 全权自主驱动；
     - 容错机制：UIFactory 管线统一执行 `toLowerCase()`，无论配置 `shadergraph`、`shaderGraph` 还是 `ShaderGraph` 均无缝兼容解析。
2. **同页面功能区域划分 ➔ `type: "group"` (`GGroup`)**：同一界面内划分卡片区、检视器区、按钮组时，所有子元件平铺挂载在 Root 根节点下并声明 `"group": "groupName"`，保持单页面层级深度为 `1`。
3. **独立容器与组件解耦边界**：需要视口裁剪（`ScrollPane`）或独立显示矩阵变换（旋转、缩放）时，使用子 `panel` 承载；若子模块需要独立控制器或动效，将其抽离为独立 JSON 文件（磁盘源文件 `res/layout/*.json`）并通过 `"src": "res/layout/xxx"` 外部引用（遵守第五章 5.1 节 Root-Only 作用域契约）。

### 2.4 FGUI `GGroup` 特性与选型决策

1. **原生联动能力（源码级保障）**：
   - **位移联动广播 (`moveChildren`)**：`fairygui.js` 在 `GGroup` 的 `x` / `y` 变更（含 `Transition` XY 动作或 `GearXY`）时自动同步组内全部子图元坐标；
   - **透明度联动广播 (`handleAlphaChanged`)**：`GGroup` 的 `alpha` 变更（含 `Transition` Alpha 动作）时自动同步组内全部子图元透明度。
2. **同页面滑入淡入范式**：仅涉及位移（`xy`）与淡入（`alpha`）时，直接在当前页面用 `GGroup` 拍平包裹：
   ```json
   {
     "transitions": [
       {
         "name": "cardSlideIn",
         "items": [
           { "type": "xy", "target": "cardGroup", "startValue": [450, 0], "endValue": [0, 0], "duration": 0.45, "easeType": 5 },
           { "type": "alpha", "target": "cardGroup", "startValue": 0, "endValue": 1, "duration": 0.3 }
         ]
       }
     ],
     "elements": [
       { "type": "group", "name": "cardGroup", "gearDisplay": { "controller": "pageCtrl", "pages": ["pageA"] } },
       { "type": "graph", "name": "cardBg", "width": 520, "height": 120, "fillColor": "#1e293b", "cornerRadius": 8, "group": "cardGroup" },
       { "type": "text", "text": "卡片标题", "x": 16, "y": 16, "group": "cardGroup" },
       { "type": "button", "name": "btnAction", "x": 380, "y": 36, "opaque": true, "group": "cardGroup" }
     ]
   }
   ```
3. **能力边界表**：

   | 功能特性 | `GGroup` 支持 | 底层机理与载体选择 |
   | :--- | :---: | :--- |
   | **位移联动 (`XY`) / 淡入淡出 (`Alpha`) / 显隐 (`Visible`) / 流式排版 (`Layout`)** | ✅ 支持 | 底层 `moveChildren`、`handleAlphaChanged`、`internalVisible` 与原生 `layoutType` |
   | **等比缩放 (`Scale`) / 旋转 (`Rotation`) / 视口滚动 (`Scroll`)** | ❌ 不支持 | `GGroup` 为逻辑包围盒无独立显示矩阵与 `ScrollPane`，此类场景选用 `panel` (`GComponent`) |

---

## 三、 声明式组件模型与运行时契约 (Declarative Component Model)

### 3.1 元素多态路由表 (19 类组件 / 20 种实例化路由)

| `type` 配置值 | 产出 FGUI 对象 | 创建函数 | 典型适用场景 |
|---|---|---|---|
| `"text"` | `fgui.GBasicTextField` | `createText` | 普通文本展示 |
| `"text"` + `isUbb: true` | `fgui.GRichTextField` | `createRichTextField` | 带颜色/加粗/超链接标签的 UBB 富文本 |
| `"input"` | `fgui.GTextInput` | `createTextInput` | 交互式单行/多行文本输入框（`IInputConfig`，继承自 `ITextConfig`，默认单行；`singleLine: false` 且声明有效 `width` 时自动开启多行折行，支持 `promptText` / `promptColor` 等） |
| `"icon"` | `fgui.GLoader` | `createIcon` | 远程/本地图片与图标装载 |
| `"graph"` | `fgui.GGraph` | `createGraph` | 传统线框/纯色底板/几何图形（保持原生轻量渲染） |
| `"shadergraph"` | `ShaderGraph` (`fgui.GGraph`) | `createShaderGraph` | 多 Pass 着色器复合渲染与自定义 Draw 顺序/显隐编排（支持大小写容错） |
| `"panel"` | `EPanel` (`EView` ➔ `GComponent`) | `createPanel` | 标准 FGUI 容器面板（单遍绝对定位与 Relations 关联） |
| `"flexbox"` | `EFlexBox` (`EView` ➔ `GComponent`) | `createFlexBox` | 独立弹性流式布局容器（支持 `layoutType` / `flexWrap` / `alignItems` / `justifyContent` / `gap`） |
| `"list"` | `PureList` (`GList`) | `createList` | 虚拟化无限循环滚动列表/网格（支持 `selectionController`） |
| `"button"` | `fgui.GButton` | `createButton` | 具有按压反馈、`Check` 勾选或 `Radio` 单选能力的按钮 |
| `"slider"` | `fgui.GSlider` | `createSlider` | 原生滑动条（`bar` + `grip` 拖拽手柄 + `title`） |
| `"progressbar"` | `fgui.GProgressBar` | `createProgressBar` | 原生进度指示条（`bar` + `title`） |
| `"group"` | `fgui.GGroup` | `createGroup` | 逻辑与排版分组，子元件配置 `group` 自动归属 |
| `"label"` | `fgui.GLabel` | `createLabel` | 官方标准复合标签，支持内置 `title` 与 `icon` |
| `"combobox"` | `fgui.GComboBox` | `createComboBox` | 原生下拉菜单选框，支持双向绑定 `selectionController` |
| `"scrollbar"` | `fgui.GScrollBar` | `createScrollBar` | 原生独立滚动条（`grip` + `bar` + `arrow1`/`arrow2`） |
| `"tree"` | `PureTree` (`fgui.GTree`) | `createTree` | 原生树形组件（继承 `GList`，支持多级缩进与展开折叠） |
| `"movieclip"` | `fgui.GMovieClip` | `createMovieClip` | 原生序列帧动画播放组件（`frame`/`timeScale`/`playing`） |
| `"spine"` | `GSpineSkeleton` | `createSpine` | Spine 骨骼动画渲染器（支持多格式 `play`、换肤与倍速控制） |
| `"image"` | `fgui.GImage` | `createImage` | 原生静态图片组件（支持九宫格 `scale9Grid` / 平铺 `scaleByTile` / 翻转 / 裁剪填充） |

> **组件必填 `id` 与容器继承边界**：
> - **唯一物理 `id` 必填约定**：所有元素（含根节点与 `elements` 子节点）均必须声明唯一的 `id`（对齐官方 `GObject._id`）；规范要求使用 `"n0"`、`"btn_ok"` 等**非纯数字语义 ID**，以天然避开官方自增计数器 `_gInstanceCounter++`（`"0"`, `"1"`, ...），且引擎会在容器构建期自动消解同级自增冲突；节点引用（`relations[].target`、`group`、`mask`、`transitions[].items[].targetId/target`、`actions[].objectId`）均优先按 `id` 寻址并兼容 `name` / 路径。
> - **容器继承与 `IContainerConfig` 边界**：`IButtonConfig`、`ILabelConfig`、`IListConfig`、`IFlexBoxConfig`、`IComboBoxConfig`、`IProgressBarConfig`、`IScrollBarConfig`、`ISliderConfig`、`ISpineConfig` 均通过 `Omit<IPanelConfig, "type">` 继承完整容器能力（`elements`、`overflow`、`mask`、`scrollBar*`、`layout` 等）；上述容器类型统一汇总为联合类型 `IContainerConfig`，并作为 `IListConfig.elements` 的标准子项类型。

### 3.2 原生扩展部件语义与构造期前置条件（字段详情见 `uifactory-layout.schema.json`）

1. **`GButton` (`button`)**：
   - **强制配置铁律（`opaque: true` + 内聚构建）**：所有 `type: "button"` 在布局 JSON 与纯代码配置中**必须显式声明 `"opaque": true`**（引擎虽对纯代码无 `skin` 按钮内置 `opaque = true` 兜底，但开发规范强制要求显式配置以保证契约自明，仅确需空白穿透时显式设为 `false`）；背景底图与标题必须内聚于 `button.elements` 内部，严禁拆壳为“外置底图/文本 + 透明空按钮”。
   - 内置 `"button"` 控制器页面名固定为 `["up", "down", "over", "selectedOver"]`，`gearColor` 描边色字段为 `"strokeColor"`。
   - `downEffect: 2, downEffectValue: 0.92` 为中心向心缩放（自动设置 `pivot = 0.5`）。
   - `mode: "Check"` 内部勾选图元绑定 `gearDisplay: { controller: "button", pages: ["down", "selectedOver"] }`；选中自动改文案直接配 `title` + `selectedTitle`（注：`btn.title` getter 永远返回 `_title`，实际显示文本在 `btn.getChild("title").text`）。
   - `mode: "Radio"` 配合 `relatedController` + `pageId` 由 Root 根节点控制器自动互斥；中间包裹单选按钮的水平/垂直容器仅作排版使用。
2. **`GProgressBar` / `GSlider`**：
   - 子元件标准命名：`"bar"` / `"bar_v"`（填充条）、`"title"`（文本）、`"grip"`（`GSlider` 手柄）及建议透明全高热区 `"bg"`（`fillColor: null` + `changeOnClick: true`）。
   - **满宽关联前置条件**：`GSlider` 的 `grip` 依托 `Relations` 跟随 `bar` 位移，须在 `bar` 处于设计满宽（`_barMaxWidth`）状态下建立关联后再设置 `value`：正向滑块 `grip` 初始置于 `bar` **右/底端**；`reverse: true` 时 `grip` 初始置于 `bar` **左/顶端**（引擎绑定 `Left_Left` / `Top_Top`）。
   - `GProgressBar` 运行期通过 `progress.tweenValue(val, duration)` 触发平滑过渡。
3. **`GImage` vs `GLoader`**：
   - `GImage` (`"image"`) 与 `GLoader` (`"icon"`) 均使用 `url`（枚举以 `uifactory-layout.schema.json` 为准；`GImage` 的 `flip` 与 `fillMethod` 同时兼容数字与语义字符串；`GLoader` 静态图标应声明 `url`，作为运行期动态赋值的占位图元时支持省略 `url`）。
   - **`GImage` 九宫格与平铺**：`scale9Grid` 对齐官方 `PackageItem.scale9Grid`（`Laya.Rectangle`），语义为 `[x, y, width, height]` 中心可拉伸区域（`x/y` 为左/上保留角宽，`width/height` 为中间可拉伸宽高）；`tileGridIndice`（非 `0` 时将边/心由拉伸切换为重复平铺）依赖 `scale9Grid` 生效；整图无缝重复平铺使用 `scaleByTile: true`。
   - **`GImage` 原尺寸同步与重建**：省略 `width` 或 `height` 时，管线在纹理就绪后自动同步 `sourceWidth / sourceHeight / initWidth / initHeight` 并补齐；因原生 `GImage` 无运行期 `url` / `icon` 属性，运行期需动态更换贴图时使用 `GLoader` (`"icon"`)，或按 3.2.6 节克隆 `IImageConfig` 后调用 `UIFactory.createImage` 重建替换。
   - **静态色彩与亮度滤镜 (`colorFilter` vs `color` vs `grayed`)**：
     - `color` 属于 RGB 乘性染色（仅能偏色或变暗，无法将原图提亮）；
     - 需调节亮度、对比度、饱和度、色相或对图标做高亮发光时，在任意图元声明通用 `colorFilter`：`[brightness, contrast, saturation, hue]` 四元组或 `{ brightness, contrast, saturation, hue }` 对象（各分量范围 `[-1, 1]`，例如 `[0.35, 0, 0, 0]` 提亮，`[-0.35, 0, 0, 0]` 变暗）；
     - **`grayed` 与 `colorFilter` 互斥**：`grayed: true` 会应用官方置灰矩阵并覆盖 `colorFilter`；仅当 `!grayed` 时静态 `colorFilter` 生效。
4. **`GList` / `GComboBox` / `ScrollPane` / `GScrollBar` / `GTree`**：
   - **`ScrollPane` 容器边界与子级定位**：官方 FGUI 体系中仅容器组件（`panel` / `list` / `tree` / `flexbox` 等 `GComponent` 子类）原生支持 `ScrollPane` 与 `overflow: "scroll"`；让文本或大图支持滚动时，由外层 `panel`（配置 `overflow: "scroll"` 与滚动条）包裹。**滚动容器的直接子节点使用流式布局（`flexbox` `layoutType: "vertical"`）或纯绝对坐标（`x/y`）**，避免与 `ScrollPane` 视口偏移发生 `Center_Center` 关联拉扯；局部居中元素包裹在内层定宽定高容器中完成。
   - **`GList` (`"list"`) 静态/动态子项与自适应**：行卡片需随滚动条占位/悬浮自适应宽度时，使用 `type: "list"` + `autoResizeItem: true` 并配合行模板内部 `relations`。静态固定列表项直接声明在 `elements: IContainerConfig[]` 中（由构建器实例化并 `addChild`）；动态数据列表则使用 `defaultItem` + `PureList` 对象池（已移除未使用的旧版 `items` 字段）。
   - **`GComboBox` (`"combobox"`)**：`dropdown` 内 `list` 与 `defaultItem` 宽度须与主按钮一致。
   - **`ScrollPane` 与 `GScrollBar`**：滚动容器直接配置 `vtScrollBar` / `hzScrollBar` / `scrollBarDisplay`（`visible` / `auto` / `hidden`）/ `scrollBarFloating` / `scrollBarDisplayOnLeft` / `scrollBarMargin`，亦可用独立 `scrollbar` + `target` 同级绑定。
   - **高密度微图元封装**：超过 50 个的密集微小图元（如点阵网格、散落碎片）封装为独立子 `panel`，由局部容器管理显示列表与脏标记。
5. **自定义形状遮罩 (`mask`) 与反向镂空 (`maskInverted`) 交互契约**：
   - 容器（`panel` / `flexbox`）配置 `"mask": "childGraphName"` 时，底层调用 `fgui.GComponent.setMask(maskObj.displayObject, !!maskInverted)`；
   - **反向镂空命中边界**：开启 `"maskInverted": true` 时，FGUI 原生会为容器注册 `ChildHitArea(reversed = true)`，使镂空区域以外的全舞台平面均返回命中 `true`。除全屏模态新手引导聚光灯外，局部反向镂空组件须显式声明 `"touchable": false`（并建议配合 `"overflow": "hidden"`），确保不拦截下层交互。
6. **构造期参数变更：克隆 JSON 重建范式**：
   - `GProgressBar._reverse`、`GSlider._reverse`、`ScrollPane._scrollBarDisplay` 及 `GImage` 网格参数等属性仅在构造期读取，运行期无动态 setter。需要动态切换时，在视图控制器中克隆原始配置 JSON、修改目标字段（如 `reverse`、反向 `grip.x`、`scrollBarDisplay`），`dispose()` 旧实例后通过 `UIFactory.create*` 重新构建并 `addChildAt` 放回原索引。
7. **`GTextInput` (`"input"` / `IInputConfig`)**：
   - 支持通过 `promptText`（支持 UBB 格式）与 `promptColor` 配置占位提示文本及颜色：`promptColor` 会直写 `node.nativeInput.promptColor`；未配置 `promptColor` 时，若存在 UBB 解析产生的 `lastColor` 则自动兜底。

### 3.3 交互热区、`opaque` 与组件默认 `touchable` 契约

1. **组件默认 `touchable` / `mouseEnabled` 矩阵（严禁冗余声明 `"touchable": true`）**：

   | `type` / FGUI 类 | 默认 `_touchable` | 底层 `mouseEnabled` / `opaque` | 交互声明约束 |
   |---|---|---|---|
   | `"text"`（`GBasicTextField`） / `"image"`（`GImage`） / `"movieclip"`（`GMovieClip`） | `true`（仅字段值） | **`mouseEnabled = false`**（`set touchable` 对其跳过，不响应指针事件） | **严禁声明 `"touchable": true`**；需整块可点时使用 `"button"` 或外层容器 `"opaque": true` |
   | `"text"` + `isUbb`、`"input"`（`GTextInput`）、`icon`（`GLoader`） | `true` | `mouseEnabled = true`（原生可点） | **严禁冗余声明 `"touchable": true`**；仅在需禁用点击时声明 `"touchable": false` |
   | `"graph"` / `"shadergraph"` | `true` | 非 `"none"` 形状绘制后 `mouseEnabled = true`；`"none"` 为 `false` | 不得将透明 `"#00000001"` 图元当作容器点击垫片 |
   | `"button"`（`GButton`） | `true` | 引擎对无 `skin` 纯代码按钮默认 `opaque = true`（`mouseThrough = false`） | **强制在 JSON/配置中显式设置 `"opaque": true`**；禁止冗余写 `"touchable": true` |
   | `"list"`（`GList`） / `"tree"`（`GTree`） | `true` | 默认 `opaque = true`（`mouseThrough = false`） | 仅按需通过 `"opaque": false` 或 `"touchable": false` 关闭 |
   | `"panel"` / `"flexbox"`（`GComponent`） | `true` | 默认 **`opaque = false`**（`mouseThrough = true`，空白处点击穿透） | **仅布局容器保持默认不写 `opaque`；整卡/整行可点击容器须显式设 `"opaque": true`** |

2. **`touchable` 与 `opaque` 职责边界**：
   - `touchable` 控制节点及其底层是否允许接收事件（默认即为 `true`，仅拦截屏蔽点击或 3.2.5 节局部 `maskInverted: true` 容器时才写 `"touchable": false`）；
   - `opaque` 控制 `GComponent` 容器自身是否在 `(0, 0, width, height)` 建立矩形命中区并关闭 `mouseThrough`（阻止空白穿透）。当容器（如整行可点击 `panel` 或由 `image`+`text` 组成的 `button`）内部没有可命中子图元时，**必须依赖 `"opaque": true` 承接点击，严禁使用 `#00000001` 半透明图元充当热区垫片**。
3. **复合按钮内聚铁律（严禁拆壳）**：
   - 按钮背景（`graph` / `image` / `icon`）与标题（`text`）必须内聚于 `type: "button"` 的 `elements` 内部，严禁将按钮拆分为“外部底图/文本 + 透明空按钮壳”；
   - 禁用、置灰或不可点击状态统一通过按钮自身的 `btn.enabled = false` / `btn.grayed = true` 或内部 `gearLook` / `gearColor` / `gearDisplay` 驱动，禁止在外部同步多个散落节点状态。
4. **静态不变属性与 TS 运行期边界**：
   - 按钮的 `"opaque": true`、静态图元的 `"touchable": false` 等构造期固定属性必须声明在 JSON 布局中，**严禁在 `GList.itemRenderer` 或 `onConstruct` 中对每项重复编写 `item.touchable = true; item.opaque = true;` 等冗余静态赋值**。

---

## 四、 关联系统 (Relations) — 多端自适应与元件联动核心

关联系统（`relations`）是 FairyGUI 实现自动布局的核心技术，能够定义**当前容器内任意两个兄弟元件之间，或元件与父容器（`target: ""`）之间**的多维动态联动。

### 4.1 作用与底层核心机理

1. **维持变化后的相对差值（而非设置初始位置）**：
   - 假设自己是 `A`，目标元件是 `T`。关联系统不负责设置 `A` 的初始坐标或初始大小（初始位置/尺寸仍由设计稿声明），它仅在 **`T` 的位置或尺寸发生改变**，或者 **`A` 自身尺寸发生改变**时，维持双方预先确立的像素距离或百分比比例。
   - 与父容器（`target: ""`）建立 `Left_Left` 或 `Top_Top` 关联属于冗余配置，因为父容器自身坐标移动时内部子元件默认随父容器整体平移。
2. **自适应尺寸自发变化时的反向位置补偿（`applyOnSelfResized`）**：
   - 在 FGUI 底层 `RelationItem.applyOnSelfResized(dWidth, dHeight)` 中，当元件 **`A` 自身尺寸变化**（例如自适应文本因不同环境字体渲染导致 `dWidth` / `dHeight` 变化）时，若 `A` 绑定了 `Center_Center` / `Right_*` / `Middle_Middle` / `Bottom_*`，底层会自动反向补偿 `A.x` / `A.y`（例如 `Middle_Middle` 自动执行 `y -= 0.5 * dHeight`，`Bottom_Bottom` 执行 `y -= dHeight`），保证 `A` 始终锚定在原设计中心或对齐边缘。
3. **跨字段能力边界**：
   - 保持图片等比缩放使用 `type: "icon"`（`GLoader`）配合 `fill` 模式，而非 `relations`；
   - 目标变化触发关联系统修改元件坐标时，FGUI 自动同步更新该元件在 `gearXY` 各页面保存的坐标基准值。

### 4.2 使用环境与选型边界

| 适用场景 | 推荐方案 | 说明 |
|---|---|---|
| **多端全屏/局部面板拉伸适配** | `relations`（`Size` / 四角对齐 / `usePercent: true`） | 容器宽高随舞台或父级变化时，内部元件按固定边距或百分比等比跟随 |
| **跨环境字体尺寸差异防偏移** | 文本自身配置 `relations`（对齐父容器或参照物） | 确保自适应宽高/高度文本在各 OS/浏览器字体渲染差异下保持设计锚点 |
| **动态文案撑开容器 / 推开下方组件** | 文本对下方组件用 `Top_Bottom`；容器对文本用 `RightExt_Right` / `BottomExt_Bottom` | 无需在 TS 中监听文本变化手算高度或重排坐标 |
| **多元素等距流式排列 / 自动折行** | 优先 `type: "flexbox"` | 流式行列排布、折行与均分优先用 Flexbox；精确锚点与跨兄弟联动用 `relations` |

### 4.3 如何在 JSON 与运行期中使用

1. **JSON 声明格式**（完整 `RelationType` 枚举严格遵循 `uifactory-layout.schema.json` `IBaseElementConfig.relations`）：
   ```json
   "relations": [
     { "target": "", "type": "Center_Center" },
     { "target": "bgBox", "type": "Width", "usePercent": false }
   ]
   ```
   - `target`：`""`（空字符串）表示关联**直接父容器**；填写节点 `name` 表示关联**同级兄弟元件**。
   - `type`：三大语义分类：
     - **位置对齐**：`Left_Left` / `Left_Center` / `Left_Right` / `Center_Center` / `Right_Left` / `Right_Center` / `Right_Right`（横向）；`Top_Top` / `Top_Middle` / `Top_Bottom` / `Middle_Middle` / `Bottom_Top` / `Bottom_Middle` / `Bottom_Bottom`（纵向）。
     - **边缘延展（单边固定、对边随目标拉伸）**：`LeftExt_Left` / `LeftExt_Right` / `RightExt_Left` / `RightExt_Right` / `TopExt_Top` / `TopExt_Bottom` / `BottomExt_Top` / `BottomExt_Bottom`（如父容器对子文本设置 `RightExt_Right` 可让容器随文本自动加宽）。
     - **尺寸同步**：`Width`、`Height`、`Size`（等价于 `Width` + `Height`）。
   - `usePercent`：设为 `true` 时维持**比例距离**而非绝对像素差（如在 `200px` 宽容器 `x=50` 处绑定 `Left_Center` + `usePercent: true`，容器拉宽至 `400px` 时自动保持在 `1/4` 处即 `x=100`）。
2. **运行期动态 API**（如根面板全屏自适应）：
   ```typescript
   panel.setSize(fgui.GRoot.inst.width, fgui.GRoot.inst.height);
   panel.addRelation(fgui.GRoot.inst, fgui.RelationType.Size); // 先 setSize 再绑定 Size 关联
   // 移除关联：panel.removeRelation(target, fgui.RelationType.Size); 或 panel.relations.clearFor(target);
   ```

### 4.4 文本自适应与参照物关联契约

不同运行环境（OS、浏览器、字体回退、DPI）下相同 `fontSize` 渲染出的文本实际像素宽高存在差异；同时无显式 `width` 时文本为 `AutoSizeType.Both`（单行向右延展），多行提示、段落文本或多行输入框（`type: "input"` 且 `singleLine: false`）**须显式声明 `width`** 切换为 `AutoSizeType.Height`/`None` 以启用 `wordWrap` 自动折行。文本关联绑定遵循以下两项契约：

1. **自适应宽高（未设 `width` 与 `height`，`AutoSizeType.Both`）或自适应高度（仅设 `width`，`AutoSizeType.Height`）文本**：
   - **配置 `relations` 锚定设计基准位置**（关联父容器 `""` 或参照物）；仅当文本默认左上角对齐父容器且无需跟随拉伸宽度（例如由下方元件通过 `Top_Bottom` 跟随其底部的自然流式段落）时可省略。
   - 具体锚定方式：居中文本绑定 `Center_Center` + `Middle_Middle`（仅垂直居中绑 `Middle_Middle`）；靠右/靠底对齐文本绑定 `Right_Right` / `Bottom_Bottom`；定宽自适应高度文本且宽度需随参照物自适应变化时额外绑定 `Width`。
2. **固定宽高（`width` 与 `height` 均显式指定，`AutoSizeType.None`）且有参照物的文本**：
   - 当固定宽高文本存在明确参照物时（例如文本宽高与当前父容器一致，或与按钮/卡片底板 `"bg"` 宽高一致），**配置 `relations` 绑定参照物的 `Size`（或 `Width` + `Height`）以及对应的对齐位置关联**（父容器用 `target: ""`，兄弟底板用 `target: "bg"`），保证参照物尺寸变化时文本宽高与对齐区域同步变动。

### 4.5 官方经典案例解析

1. **案例一：自适应文本居中防偏移 & 兄弟图标跟随（金钱数量展示）**
   ```json
   {
     "type": "panel",
     "name": "coinBar",
     "width": 220,
     "height": 44,
     "elements": [
       { "type": "graph", "name": "bg", "width": 220, "height": 44, "fillColor": "#1e293b", "cornerRadius": 8, "relations": [{ "target": "", "type": "Size" }] },
       {
         "type": "text", "name": "amountText", "text": "99,999", "x": 96, "y": 10, "fontSize": 18, "color": "#fbbf24",
         "relations": [
           { "target": "", "type": "Center_Center" },
           { "target": "", "type": "Middle_Middle" }
         ]
       },
       {
         "type": "icon", "name": "coinIcon", "url": "res/icon/coin.png", "x": 64, "y": 10, "width": 24, "height": 24,
         "relations": [
           { "target": "amountText", "type": "Right_Left" },
           { "target": "amountText", "type": "Middle_Middle" }
         ]
       }
     ]
   }
   ```
2. **案例二：动态高度简介文本下推下方列表（NPC 信息页）**
   ```json
   { "type": "text", "name": "npcDesc", "x": 20, "y": 20, "width": 320, "fontSize": 14, "text": "..." },
   {
     "type": "list", "name": "rewardList", "x": 20, "y": 90, "width": 320, "height": 200,
     "relations": [{ "target": "npcDesc", "type": "Top_Bottom" }]
   }
   ```
3. **案例三：固定宽高文本与参照物宽高一致（按钮/卡片标题）**
   ```json
   { "type": "graph", "name": "bg", "width": 220, "height": 44, "relations": [{ "target": "", "type": "Size" }] },
   { "type": "text", "name": "title", "width": 220, "height": 44, "align": "center", "valign": "middle", "relations": [{ "target": "bg", "type": "Size" }] }
   ```

---

## 五、 控制器与齿轮系统 (Controllers & Gears) — 状态机驱动核心

控制器（`Controller`）是 FairyGUI 实现分页切换、按钮多态、组件多形态的核心状态机引擎。

### 5.1 Root-Only 作用域契约

1. **单页面根节点唯一性**：在单个 JSON 页面配置文件中，`controllers` 仅在 Root 根节点声明（根节点支持任意业务命名，如 `"tab1Panel"`、`"settingDialog"`）。
2. **独立子状态机解耦**：子模块需要拥有独立控制器（如独立单选组或子状态机）时，抽离为独立 JSON 文件（磁盘源文件 `res/layout/*.json`）并在父页面通过 `"src": "res/layout/xxx"` 外部引用；页面内部的子节点（子 `panel`、流式容器、`group`）作为纯排版容器挂载，不内联声明 `controllers`。
3. **单层派发原则**：控制器切页通过 `parent.applyController(c) -> child.handleControllerChanged(c)` 仅向下派发一层，齿轮通过 `controller` 名称绑定直属父容器控制器。

### 5.2 控制器属性与联动动作 (`actions`)

- **核心字段**：`name`（同组件唯一）、`pages`（页面名数组）、`selectedIndex`（默认初始页索引，默认为 `0`）、`autoRadioGroupDepth`（`true` 时自动将选中单选按钮置顶）。
- **控制器动作 (`actions`)**：支持在切页时自动触发动效（`playTransition`）或联动切换其他控制器页面（`changePage`）：
  ```json
  "controllers": [
    {
      "name": "pageCtrl",
      "pages": ["hidden", "shown"],
      "selectedIndex": 0,
      "actions": [
        { "type": "playTransition", "fromPage": ["hidden"], "toPage": ["shown"], "transitionName": "enterAnim", "playTimes": 1, "delay": 0 },
        { "type": "changePage", "fromPage": ["hidden"], "toPage": ["shown"], "objectId": "n_subPanel", "controllerName": "tab", "targetPage": "~2" }
      ]
    }
  ]
  ```

### 5.3 全系 10 大 Gears 状态机详解

每个子元件均可在配置中声明以下齿轮，随控制器切页自动执行状态迁移（`gearDisplay` 不可见时仅跳过渲染开销，仍保留于显示列表并可通过 `getChild` 访问）：

| 齿轮属性 | FGUI 原生类 | 功能说明与支持范围 | 关键配置参数范例（类型遵循 Schema） |
|---|---|---|---|
| `gearDisplay` | GearDisplay (0) | 页面显隐控制（与节点自身 `visible` 为“与”逻辑，零渲染开销） | `gearDisplay: { controller: "modeCtrl", pages: ["viewA"] }` |
| `gearXY` | GearXY (1) | 双轴坐标平滑移动，支持缓动与 `usePercent`（页面值为 `{ x, y }` 对象） | `gearXY: { controller: "modeCtrl", tween: true, duration: 0.4, pages: { viewA: { x: 10, y: 20 }, viewB: { x: 80, y: 100 } } }` |
| `gearSize` | GearSize (2) | 宽高与缩放平滑过渡（页面值为 `{ width, height, scaleX?, scaleY? }` 对象） | `gearSize: { controller: "modeCtrl", tween: true, duration: 0.4, pages: { viewA: { width: 60, height: 60, scaleX: 1.0, scaleY: 1.0 }, viewB: { width: 90, height: 90, scaleX: 1.2, scaleY: 1.2 } } }` |
| `gearLook` | GearLook (3) | 透明度、旋转、置灰(`grayed`)、可触控(`touchable`) 4 维联动（仅 `alpha`/`rotation` 参与缓动） | `gearLook: { controller: "modeCtrl", tween: true, duration: 0.4, pages: { viewA: { alpha: 1.0, rotation: 0 }, viewB: { alpha: 0.5, rotation: 45 } } }` |
| `gearColor` | GearColor (4) | 文本、图片、装载器、矢量图形的颜色切换（支持 `strokeColor`） | `gearColor: { controller: "modeCtrl", pages: { viewA: { color: "#2563eb" }, viewB: { color: "#dc2626" } } }` |
| `gearAnimation`| GearAnimation (5) | 序列帧动画与装载器的 `playing` / `frame` 控制 | `gearAnimation: { controller: "modeCtrl", pages: { viewA: { playing: true }, viewB: { playing: false, frame: 0 } } }` |
| `gearText` | GearText (6) | 文本、富文本、标签、按钮、下拉框的文本/标题映射 | `gearText: { controller: "modeCtrl", pages: { viewA: "状态正常", viewB: "紧急警告" } }` |
| `gearIcon` | GearIcon (7) | 装载器、标签、按钮的图标 URL 映射（`GImage` 不支持） | `gearIcon: { controller: "modeCtrl", pages: { viewA: "icon_a.png", viewB: "icon_b.png" } }` |
| `gearDisplay2` | GearDisplay2 (8) | 搭配 `gearDisplay` 实现双控制器布尔逻辑求值（`1=OR`, `0=AND`） | `gearDisplay2: { controller: "subCtrl", pages: ["page1"], condition: 1 }` |
| `gearFontSize` | GearFontSize (9) | 文本、富文本、标签、按钮的字号跨阶跳变 | `gearFontSize: { controller: "modeCtrl", pages: { viewA: 14, viewB: 20 } }` |

### 5.4 四大原生组件双向联动

1. **与按钮联动**：按钮配置 `relatedController` + `pageId`（`Common` 点击跳转；`Radio` 自动互斥单选组；`Check` 在指定页与另一页间双向切换）。
2. **与列表联动**：`GList` 配置 `selectionController`，点击列表项自动切换控制器页，切页亦反向选中对应索引列表项。
3. **与分页滚动联动**：开启 `pageMode: true` 的滚动容器或列表配置 `pageController`，翻页滚动与控制器切页双向自动同步。
4. **与下拉框联动**：`GComboBox` 配置 `selectionController`，下拉选择与控制器页面双向同步。

### 5.5 运行期 API

```typescript
const ctrl = panel.getController("pageCtrl");
ctrl.selectedIndex = 1;                 // 切页并触发 STATE_CHANGED 事件
ctrl.setSelectedIndex(1);               // 静默切页，不触发事件
ctrl.selectedPage = "shown";            // 按页面名切页
ctrl.on(fgui.Events.STATE_CHANGED, this, this.onPageChanged);
obj.on(fgui.Events.GEAR_STOP, this, this.onGearTweenStop); // 监听齿轮缓动结束
```

---

## 六、 动效系统 (Transitions) — 时间轴与关键帧补间引擎

动效（`Transition`）用于驱动组件内任意元素的多时间轴补间动画，替代手写 `Laya.Tween` 胶水代码。

### 6.1 核心概念与使用边界

1. **Root-Only 声明**：与 `controllers` 相同，`transitions` 仅在页面或独立组件 JSON 根节点声明。
2. **载体与轴心点前置条件**：
   - `GGroup` 仅支持**位移（`xy`）与透明度（`alpha`）**联动广播；
   - 涉及**缩放（`scale`）、旋转（`rotation`）、倾斜（`skew`）、大小（`size`）或颜色滤镜（`colorFilter`）**的动效目标，须使用 `panel`（`GComponent`）或具体图元，并显式配置几何中心轴心点 `pivotX: 0.5, pivotY: 0.5, asAnchor: true`，确保缩放/旋转围绕中心点执行。
3. **常用 `easeType`**：`0: Linear`、`5: QuadOut`、`23: ElasticOut`、`26: BackOut`、`29: BounceOut`（完整 `items[].type` 枚举见 Schema `ITransitionItemConfig`）。
4. **全量 16 种动作类型与参数格式**（严格对齐官方 `fgui.Transition.decodeValue / applyValue`）：
   - **补间数值类**（支持 `tween: true` / `duration` + `startValue` / `endValue`）：
     - `xy`：`[x, y]` 或 `{ x, y, percent? }`（`percent: true` 启用百分比坐标，可选 `path: ITransitionPathPointConfig[]` 贝塞尔路径动画）；
     - `size`：`[w, h]` 或 `{ width, height }`；`scale`：`[sx, sy]` 或单数字；`pivot`：`[px, py]`；`skew`：`[kx, ky]` 或 `{ skewX, skewY }`；
     - `alpha` / `rotation`：单数字（如 `0` → `1`、`-90` → `0`）；
     - `color`：十六进制颜色字符串（如 `"#ffffff"` → `"#ff0000"`）或 32 位颜色整数；
     - `colorFilter`：`[brightness, contrast, saturation, hue]` 四元组或 `{ brightness, contrast, saturation, hue }` 对象（如 `[0, 0, 0, 0]` → `[0.45, 0.1, 0, 0]`）。
   - **单帧指令与震动类**（使用 `value` 或 `shake`）：
     - `visible`：`boolean`；`text` / `icon`：`string`；
     - `animation`：`{ playing: boolean, frame: number }`；`sound`：`{ sound: string, volume?: number }`；
     - `transition`（嵌套播放子动效）：`{ transName: string, playTimes?: number, stopTime?: number }`；
     - `shake`：通过 `shake: { amplitude, duration }` 配置振幅与持续时长。

### 6.2 JSON 声明式范例

```json
{
  "transitions": [
    {
      "name": "enterAnim",
      "options": 0,
      "autoPlay": false,
      "autoPlayTimes": 1,
      "autoPlayDelay": 0,
      "items": [
        { "time": 0, "label": "fadeIn", "type": "alpha", "target": "cardBox", "tween": true, "duration": 0.35, "startValue": 0, "endValue": 1, "easeType": 5 },
        { "time": 0, "type": "scale", "target": "cardBox", "tween": true, "duration": 0.4, "startValue": [0.85, 0.85], "endValue": [1, 1], "easeType": 26, "endLabel": "scaleDone" },
        { "time": 0.4, "type": "colorFilter", "target": "cardIcon", "tween": true, "duration": 0.3, "startValue": [0, 0, 0, 0], "endValue": [0.35, 0, 0, 0] }
      ]
    }
  ]
}
```

### 6.3 关键帧设计注意事项

1. **播放完毕停留在最后一帧**：UI 动效播完后不会自动复原到初始帧（例如透明度从 `1` 渐变到 `0` 后停留在 `0`）；需要复原时在时间轴末尾追加关键帧重设目标属性。
2. **往返循环 (`yoyo`)**：设置循环播放（`repeat: -1`）并开启 `yoyo: true` 实现起点↔终点平滑往返，无需手写正反两段关键帧。
3. **显示控制器与播放选项 (`options`)**：支持配置 `options` 位掩码（`1`: 忽略显示控制器 `OPTION_IGNORE_DISPLAY_CONTROLLER`；`2`: 禁止自动停止；`4`: 结束时自动停止）；默认 `options: 0` 时若动效目标受 `gearDisplay` 控制，需先切换控制器至可见页再播放动效。
4. **标签与回调钩子 (`label` / `endLabel` / `hook` / `endHook`)**：可在 JSON 中声明 `label` / `endLabel` 供运行期 `trans.setHook(...)` / `trans.setValue(...)` 检索，或在 TS 代码创建动效时直接传入 `hook` / `endHook`（支持普通函数或 `Laya.Handler`）。

### 6.4 运行期控制 API

```typescript
const trans = panel.getTransition("enterAnim");
trans.play(Laya.Handler.create(this, onComplete));          // 正向播放并在全部（含循环/嵌套）结束后回调
trans.play(null, 1, 0, 0.5, 1.5);                           // 仅播放 0.5s ~ 1.5s 区间
trans.playReverse();                                        // 反向倒播（需先执行过一次正向播放）
trans.setPaused(true);                                      // 暂停 / false 恢复
trans.stop(true, false);                                    // 停止(setToComplete, processCallback)
trans.timeScale = 0.5;                                      // 独立倍速控制（0.5 倍速）
trans.setValue("tagA", 100, 200);                           // 动态修改带标签关键帧数值
trans.setDuration("tagA", 0.5);                             // 动态修改带标签 Tween 持续时间
trans.setHook("tagA", Laya.Handler.create(this, onHook));   // 到达关键帧标签时触发回调
```

---

## 七、 Spine 骨骼动画、自定义扩展类与 TS 运行期契约

### 7.1 Spine 骨骼动画与自定义原生对象挂载

常规 Spine 3.8 / 4.0 骨骼动画优先在布局 JSON 中使用声明式 `type: "spine"`（`GSpineSkeleton`，支持 `url`、`ver`、`autoSize`、`skinName`/`skinIndex`、`playbackRate`、`playing` 及全部 `play` 入参格式）。挂载 2D 粒子或自定义 `Laya.Sprite` 等非内置原生对象时，使用 `GGraph` 桥接：

```typescript
// 1. JSON 中声明占位 graph（例如 name: "hero_spine_holder", width: 200, height: 240）
// 2. 运行期挂接与坐标对齐
const holder = panel.getChild("hero_spine_holder").asGraph;
const spineAnim = new Laya.SpineSkeleton();
spineAnim.load("res/spine/hero.json");
holder.setNativeObject(spineAnim);
spineAnim.x = holder.width / 2;
spineAnim.y = holder.height;
```

#### 图元选型与渐变色/Shader 绘制规范

- **传统图形与多 Pass 着色器严格分流**：
  - 传统绘制（线框、纯色底板、圆角矩形、基础几何图元）**依旧优先使用原生 `GGraph` (`type: "graph"`)**；
  - 涉及 2D GPU 着色器、渐变色渲染、或**需要自由调配 Draw 绘制顺序/显隐**时，**选型使用 `ShaderGraph` (`type: "shadergraph"`)**。
- **禁止使用 Canvas2D 渐变纹理**：框架不提供基于 Canvas2D 生成渐变纹理的 API（Canvas2D 的 `createLinearGradient` / `createRadialGradient` / `createConicGradient` 在 LayaNative2.0 原生环境中不被支持，且会产生易泄漏的动态纹理显存）。
- **统一使用 ShaderGraph 原生着色器管线与纯 JSON 声明式配置**：
  - **独立 `.vs`/`.fs` 文件组织与构建内联（禁止在 `.ts` 中手写 GLSL 字符串常量）**：`@boge-mvp/game-lib` 的构建管线（`buildLibrary` 与 `rollupPack`）已**原生内置 `rollup-plugin-glsl`**，且 `tsCore.d.ts` 已全局提供 `declare module "*.vs"` / `"*.fs"` / `"*.glsl"` 类型声明。下游项目**无需配置任何额外 loader**，直接新建独立 `.vs` / `.fs` 文件并通过 `import` 静态引入 + `tsCore.ShaderCompiler.registerSources(...)` 注册，即可在打包期自动内联压缩进 JS（零运行时网络请求、支持 Tree-Shaking）。
  - **LayaAir 2.x 2D `.vs` 契约与自动注入 `u_rectSize`**：
    - `ShaderSprite2D` 渲染时已自动向着色器注入 **`u_rectSize`**（当前节点的像素宽高 `vec2`），片元着色器做 SDF 圆角裁剪或像素空间计算时**直接声明 `uniform vec2 u_rectSize;` 即可**，无需业务侧再手动传入或同步 `u_size`；
    - 顶点着色器必须遵守 Laya 2.x 2D 管线内置属性与裁剪矩阵（`posuv`、`size`、`WORLDMAT` `mmat`、`clipMatDir`、`clipMatPos`、`cliped`），不得随意精简掉矩阵与裁剪变量（否则在 `ScrollPane` 裁剪或容器缩放时位置将错乱）；片元着色器 `main()` 首行建议保留 `if (cliped.x < 0.0 || cliped.x > 1.0 || cliped.y < 0.0 || cliped.y > 1.0) discard;`。
  - **JSON 声明式配置与运行期分层 API**：
    - 如需绘制线性、径向、圆锥、动态流光等渐变或自定义 2D GPU 着色器，优先在布局 JSON 的 `shadergraph` 节点中直接声明 `vectors`（独立命名矢量分层，按 `shape` 正交配置私有字段：`rect` / `roundRect` / `ellipse` / `regularPolygon` / `polygon` / `line` / `text`）、`shaders`（引用注册键名）及 `renderOrder`（自由编排各矢量层与 ShaderPass 的光栅化顺序）；
    - 代码运行期亦可使用 `drawRect` / `drawRoundRect` / `drawEllipse` / `drawLine` / `drawText` 等原有 API 末尾传入 `layerName` 自动分层，配合 `setLayerEnabled(name, enabled)`、`setShaderEnabled(name, enabled)` 与双模式清理 `clearGraphics(layerName?)` / `clearShaders()` / `clear()`，实现零纹理显存开销、SDF 平滑圆角抗锯齿与全端（H5/WebGL + LayaNative2.0）一致性。

  ```glsl
  // 0. 标准 LayaAir 2.x 2D 顶点着色器模板（保存为独立 *.vs 文件，所有自定义 2D .fs 均可直接复用）
  attribute vec4 posuv;
  attribute vec4 attribColor;
  attribute vec4 attribFlags;

  uniform vec4 clipMatDir;
  uniform vec2 clipMatPos;
  uniform vec2 size;
  uniform vec2 clipOff;
  #ifdef WORLDMAT
      uniform mat4 mmat;
  #endif
  #ifdef MVP3D
      uniform mat4 u_MvpMatrix;
  #endif

  varying vec2 v_uv;
  varying vec2 cliped;

  void main() {
      vec4 pos = vec4(posuv.xy, 0.0, 1.0);
  #ifdef WORLDMAT
      pos = mmat * pos;
  #endif
      vec4 pos1 = vec4((pos.x / size.x - 0.5) * 2.0, (0.5 - pos.y / size.y) * 2.0, 0.0, 1.0);
  #ifdef MVP3D
      gl_Position = u_MvpMatrix * pos1;
  #else
      gl_Position = pos1;
  #endif
      v_uv = posuv.zw;

      float clipw = length(clipMatDir.xy);
      float cliph = length(clipMatDir.zw);
      vec2 clpos = clipMatPos.xy;
  #ifdef WORLDMAT
      if (clipOff[0] > 0.0) {
          clpos.x += mmat[3].x;
          clpos.y += mmat[3].y;
      }
  #endif
      vec2 clippos = pos.xy - clpos;
      if (clipw > 20000.0 && cliph > 20000.0) {
          cliped = vec2(0.5, 0.5);
      } else {
          cliped = vec2(dot(clippos, clipMatDir.xy) / clipw / clipw, dot(clippos, clipMatDir.zw) / cliph / cliph);
      }
  }
  ```

  ```typescript
  // 1. 入口或视图初始化前显式 import 着色器源码并注册（Tree-Shaking 友好，打包期内联进 JS）
  import base2dVs from "../res/shaders/base2d.vs";
  import flowFs from "../res/shaders/flow_light.fs";

  tsCore.ShaderCompiler.registerSources({
      "base2d.vs": base2dVs,
      "flow_light.fs": flowFs
  });
  ```

  2. 布局 JSON 中纯声明式配置多矢量分层 + 多 Pass 着色器 + 自定义光栅化顺序：

  ```json
  {
    "id": "n_heroShaderCard",
    "type": "shadergraph",
    "name": "heroShaderCard",
    "width": 280,
    "height": 110,
    "vectors": [
      {
        "name": "bg",
        "items": [
          { "shape": "roundRect", "lineSize": 2, "lineColor": "#38bdf8", "fillColor": "#0f172a", "cornerRadius": 8 }
        ]
      },
      {
        "name": "title",
        "items": [
          { "shape": "text", "text": "ShaderGraph 纯 JSON 驱动", "x": 140, "y": 46, "fontSize": 13, "bold": true, "color": "#f8fafc", "align": "center", "borderColor": "#020617", "lineWidth": 3 }
        ]
      }
    ],
    "shaders": [
      {
        "name": "flow",
        "vs": "base2d.vs",
        "fs": "flow_light.fs",
        "uniforms": { "u_angle": 0.785, "u_lightColor": [0.22, 0.74, 0.97, 1.0], "u_bandWidth": 0.25 }
      }
    ],
    "renderOrder": ["bg", "flow", "title"]
  }
  ```

#### 线条与描边绘制规范（禁止使用 `1`）

- **禁止使用 `1` 作为线宽或线条厚度**：在任何绘制线条、分割线或为图元添加描边（`lineSize`）的场景下，**严禁将线宽或线条几何厚度设为 `1`**（包括 `lineSize: 1` 及矩形分割线的 `width: 1` / `height: 1`）。在默认非 Retina（`Config.useRetinalCanvas = false`）或舞台等比缩小（如 `SHOW_ALL`）时，`1px` 线条会退化为 `< 1px` 亚像素，导致 WebGL 光栅化出现断线、闪烁、斜边严重锯齿甚至消失。
- **合法取值契约**：不需要描边时显式设为 `0`（或省略）；需要绘制线条、分割线或描边时，**`lineSize` 及线条厚度统一 `>= 2`**（推荐 `2` 起步）。
- **极细线视觉替代方案**：若视觉上需要纤细分割线或微弱边框，统一采用 **`2px` 线宽/厚度 + 低透明度颜色**（如 `#FFFFFF26` / `alpha 0.15~0.3`）模拟细线质感，确保在各种缩放比例下稳定覆盖物理像素。

### 7.2 自定义扩展类绑定 (`userClass` 与 `setExtension`)

`userClass`、`UIFactory.setExtension` 与 `@UIBindView` **仅支持继承自 `fgui.GComponent` 及其子类的复合/容器组件**（包括 `tsCore.View`、`tsCore.EView`、`gameLib.BaseView`、`EWindow` / `BaseWindow`、`fgui.GButton`、`fgui.GLabel`、`fgui.GComboBox`、`fgui.GProgressBar`、`fgui.GSlider`、`fgui.GScrollBar`、`PureList` / `fgui.GList`、`PureTree` / `fgui.GTree`、`GSpineSkeleton` 等），支持 `createFromConfig`、`createPanel`、`createFlexBox`、`createElement` 以及复合容器 `create*` 快捷方法（等价于官方 `UIObjectFactory.setExtension`）。

> **非容器原子节点不接受 `userClass`**：9 个非 `fgui.GComponent` 原子节点快捷方法（`createText`、`createRichTextField`、`createTextInput`、`createIcon`、`createGraph`、`createShaderGraph`、`createGroup`、`createMovieClip`、`createImage`）**不接受 `userClass` 参数**，仅通过配置对象实例化内置组件。

1. **单次显式传入 `userClass`（最高优先级，仅限 `fgui.GComponent` 及其子类）**：
   ```typescript
   class HeroButton extends fgui.GButton {
       protected onConstruct(): void {
           super.onConstruct();
           // 此时子元件、控制器与扩展映射已全部就绪
       }
   }

   class MainView extends tsCore.EView {
       protected onInit(): void {
           // 独立通用页面（引入 GameLib 时可继承 gameLib.BaseView）
       }
   }

   class TabPanel extends tsCore.View {
       // 局部子视图、Tab 面板或复合扩展组件
   }

   const btn = UIFactory.createButton(btnConfig, HeroButton);
   const view = UIFactory.createFromConfig("res/layout/mainView", undefined, 0, 0, MainView);
   const panel = UIFactory.createFromConfig("res/layout/tabPanel", undefined, 0, 0, TabPanel);
   const list = UIFactory.createList(listConfig, 0, 0, CustomList);
   ```
2. **全局映射注册 `UIFactory.setExtension(pathKeyOrName, ExtensionClass)`**（或类装饰器 `@UIBindView(pathKeyOrName)`）：同样仅作用于 `fgui.GComponent` 及其子类，按 `src` 相对路径（如 `"res/layout/header"`）或元素 `name` 自动匹配；优先级为 `显式 userClass` > `UIFactory.setExtension` > `UIFactory.registerCreator` > `内置默认实例化`。磁盘源文件仍为 `res/layout/*.json`，`UIFactory.normalizeConfigKey` 会自动归一化键名，因此 `loadBundle`、`@Component({ createUi })`、`@UIBindView`、`getConfig`、`registerConfig` 等统一推荐无后缀写法（如 `"res/layout/mainView"`）。
3. **继承与生命周期约束（三级视图基类选型契约）**：
   - **普通页面与复合容器扩展类**：统一根据职责与包依赖选用框架二次封装的三级视图基类（不使用裸 `fgui.GComponent`）：
     - **`tsCore.View`**：局部子视图、Tab 面板、列表项组件及复合扩展组件（混入 `ActionEvent`、`ViewBlock`、`StringBlock`、`IKey`，`dispose()` 自动移除视图引用并解绑全部事件）；
     - **`tsCore.EView`**：仅依赖 `TSCore` 时的独立完整页面、主视图或需 `onInit()` / `autoSetupRelation` / `HistoryManager` 历史记录与 `dispose()` 自动清理 `Laya.CallLater` 及历史栈的通用页面（`EPanel` 与 `EFlexBox` 亦继承自 `EView`）；
     - **`gameLib.BaseView`**：引入 `GameLib` 业务层的普通游戏页面与功能模块页面（继承 `tsCore.EView` 并补充 `backHandler()` 返回栈导航；游戏主场景继承 `BaseScene`）。
   - **正交专职基类**：弹窗（`EWindow` / `BaseWindow`）、按钮（`fgui.GButton` / `EButton`）、列表（`PureList` / `fgui.GList`）、树（`PureTree` / `fgui.GTree`）、骨骼（`GSpineSkeleton`）按对应控件语义继承。
   - **构建与释放时序**：容器与复合组件在子元件、控制器、关联与齿轮装配完成后触发 `onConstruct()`（`EView` 及其子类在 `onConstruct()` 内自动触发 `onInit()`）并随后触发 `UIFactory.onNodeConstructed`（自动激活 `@ClickOn` / `@EventOn` 事件绑定，支持直接子节点名与 `"."` 分隔嵌套路径；非复合叶子节点在 `createElement` 收尾时触发）；继承 `GSpineSkeleton` 时配置中的 `ver` 会在 `setup_afterAdd` 调用 `node.load(..., ver)` 前自动生效。

### 7.3 TypeScript 运行期严格类型契约

- `GTextField.align` / `valign` 类型为字符串字面量 `"left" | "center" | "right"` 与 `"top" | "middle" | "bottom"`（对应 FGUI 运行期类型定义，不使用 `fgui.AlignType` 枚举值）；
- 虚拟列表 `GList.itemRenderer` 使用 `Laya.Handler.create(this, fn, undefined, false)`（`once = false` 保证每次复用回调有效）。

---

## 八、 装饰器驱动架构与方法修饰符契约 (Decorator Architecture & Method Visibility)

基于 7.2 节的自定义扩展类机制，视图控制器与入口类支持通过声明式装饰器完成类注册、子节点注入、事件代理与帧循环调度。

### 8.1 运行期前置条件与构建管线契约

1. **元数据与编译器前提**：宿主工程的 `tsconfig.json` 启用 `experimentalDecorators: true` 与 `emitDecoratorMetadata: true`，并在 `index.html` 中按顺序先加载 `reflect.min.js`（提供全局 `Reflect.getMetadata`），再加载框架库与业务脚本。同时，构建插件（`typescript-parse.js`）会在编译期为 `@Component` / `@UIBindView` / `@FguiBindView` / `@AppMain` 自动注入静态唯一属性 `[Symbol.for("tsCore:className")]`，确保 `@Actions`、`@OnResize` 与 Bean 注册在代码混淆压缩后仍保持类隔离与精确匹配（不依赖易碰撞的 `Function.name`）。
2. **异步预加载与启动时序**：`App.run` 遵循 `onRun` ➔ `Laya.init` ➔ `onEngine`（执行 `await UIFactory.loadBundle("res/ui_bundle")` 或通过 `UIFactory.registerConfig("res/layout/mainView", cfg)` 预注册配置）➔ `onEnd`（执行 `runApplication()`）的启动序列。确保所有 `@Component({ createUi: "res/layout/mainView" })` 声明的布局资源在 `onEngine` 阶段就绪后再进入 Bean 装配。注意：`UIFactoryLoader` 通过 `parsePayload` 按字节内容自动识别 4 种格式（明文 JSON / 仅 deflate-raw / AES+deflate-raw / 仅 AES），默认扩展名为 `"bin"`；`extractMissingDependencies` 会按 `DEPENDENCY_KEYS`（`src`、`vtScrollBar`、`hzScrollBar`、`scrollBar`、`dropdown`、`defaultItem`）递归扫描嵌套子树并自动补载依赖。`UIFactory.normalizeConfigKey` 会自动归一化键名，推荐无后缀写法（如 `res/layout/mainView`）。

#### 内嵌图集（`atlas`）唯一格式与运行时加载契约

- **声明与自动注册**：在合包 `IUILayoutBundle` 或单页布局配置根节点添加可选 `atlas?: IAtlasMap` 字段；只要根节点存在 `atlas`，`UIFactoryLoader` / `UIFactory` 在加载或注册配置时即自动解析并注册图集映射。
- **唯一数据格式**：采用「大图文件名 → 子图名 → 标准帧对象」三层映射 `Record<string, Record<string, IAtlasFrame>>`，完整保留 `frame`（`{ x, y, w, h }`）、`rotated?`、`trimmed?`、`spriteSourceSize?`（`{ x, y, w, h }`）、`sourceSize?`（`{ w, h }`）标准属性；未裁切时可省略 `spriteSourceSize` 与 `sourceSize` 以节省体积：
  ```json
  {
    "atlas": {
      "res/atlas/ui_common.png": {
        "res/icon/coin.png": {
          "frame": { "x": 2, "y": 2, "w": 40, "h": 40 },
          "rotated": false,
          "trimmed": true,
          "spriteSourceSize": { "x": 4, "y": 4, "w": 40, "h": 40 },
          "sourceSize": { "w": 48, "h": 48 }
        },
        "res/icon/bg_btn.png": {
          "frame": { "x": 46, "y": 2, "w": 120, "h": 44 }
        }
      }
    }
  }
  ```
- **运行时切片与回退契约**：对齐 FairyGUI 官方 `.fui` 机制，切片统一通过 `Laya.Texture.create(baseTex, frame.x, frame.y, frame.w, frame.h, ox, oy, sw, sh)` 还原 `trimmed` 偏移（`ox`、`oy`）与原始尺寸 `sourceSize`（`sw`、`sh`）；`rotated` 属性在格式中保留但运行时暂不执行旋转变换；资源路径未命中已注册图集时无缝回退散图加载。

### 8.2 视图类与入口生命周期选型矩阵

| 角色定位 | 推荐视图基类 | 必需类装饰器组合 | 实例化与生命周期归属 |
|---|---|---|---|
| **应用主入口** | 实现 `IRunApplication`（非视图类） | `@AppMain`（实现 `IRunApplication`） | `runApplication()` 自动实例化并执行 `start()` 与 `@Ready` 方法，注入 `@Resource` 根界面后挂载至 `GRoot.inst` |
| **全局根界面 Bean / 独立通用页面** | `tsCore.EView`（引入 `GameLib` 业务工程选用 `gameLib.BaseView`） | `@UIBindView(pathKey)` + `@Component({ createUi: pathKey })` | 启动期由框架按 `createUi` 创建单例并注册 Bean 池（目标布局须已完成预加载，否则抛出异常） |
| **局部子面板 / Tab 页 / 复合扩展组件** | `tsCore.View`（需要 `onInit()` / 历史栈时升格用 `EView` / `BaseView`） | `@UIBindView(pathKey)` | 由父布局或列表按需实例化（`UIFactory` 自动匹配扩展类） |
| **含实例调度的子组件** | `tsCore.View`（需要 `onInit()` / 历史栈时升格用 `EView` / `BaseView`） | `@UIBindView(pathKey)` + `@Component(false)` | 在保持延迟按需实例化的同时，接入实例构造与 `dispose()` 清理钩子（用于 `@TimerLoop` / `@TimerFrameLoop` / `@Actions` / `@OnResize`） |
| **弹窗 / 专用控件** | `EWindow` / `BaseWindow` 或对应专用控件基类（`fgui.GButton` / `EButton` / `PureList` / `PureTree` / `GSpineSkeleton` 等） | `@UIBindView(pathKey)`（按需搭配 `@Component(false)`） | 按窗口或专用控件语义由弹窗管理器 / 父布局按需实例化并管理生命周期 |

### 8.3 节点注入、事件代理与调度边界

1. **`@Fgui(path)` 静态节点只读契约**：
   - 支持直属子元件、控制器、动效及 `"."` 分隔嵌套路径（如 `@Fgui("header.statusHint")`、`@Fgui("slideCardContainer.transPageCtrl")`）。
   - 首次访问时通过 `Object.defineProperty(..., { writable: false })` 缓存只读引用；因此仅用于生命周期内固定存在的静态节点。遵循 3.2.6 节在运行期 `dispose()` 并重建的动态节点（如反转重构的滑块、进度条、动态流式容器），直接通过成员字段与 `getChild` 维护引用。
2. **`@ClickOn` / `@EventOn` 事件代理**：
   - `UIFactory.onNodeConstructed` 在组件构建收尾后自动触发原型链事件绑定，支持宿主自身（省略路径）、直属子节点/控制器及 `"."` 分隔嵌套子节点/控制器路径（如 `@EventOn(fgui.Events.STATE_CHANGED, "tabCtrl")`、`@ClickOn("controlToolbar.btnToggleWrap")`），允许多个事件装饰器叠加到同一处理方法。
3. **`@OnState(targetPath?, filter?)` 状态切换监听与过滤**：
   - 底层订阅 `fgui.Events.STATE_CHANGED`，支持 `Controller`（单选/Tab/齿轮切换）与 `GButton`（`Check`/`Radio` 开关）两种目标，可选第二参数 `filter` 进行前置过滤：
     - `number`：仅当目标（`GController` / 控件）`selectedIndex === filter` 时触发；
     - `boolean`：仅当 `GButton.selected === filter` 时触发；
     - `(target, ...eventArgs) => boolean`：自定义谓词函数（以当前视图实例为 `this` 执行）。
   - **参数差异与冒泡注意**：FairyGUI 对 `Controller` 派发 `STATE_CHANGED` 时回调参数为 `(controller)`，对 `GButton` 派发时仅传 `(event)`（不含按钮引用本身）。若列表子项内部按钮（如 `btnSwitch`）使用 `@OnState` 或 `@ClickOn`，需在 `@ClickOn` 中调用 `evt?.stopPropagation()` 防止点击穿透触发列表的 `@OnListItemClick`。
4. **`@ListProvider` / `@ListRenderer` / `@OnListItemClick` 列表装饰器与虚拟列表实现逻辑**：
   - **`@ListProvider(listPath?)`（可选，多模板异构路由）**：绑定至 `GList.itemProvider`，按索引返回对应子项布局路径（如 `"res/layout/listCardItem"`）；若列表全为同构模板，可省略此装饰器并在布局 JSON 中直接配置 `defaultItem`。
   - **`@ListRenderer(listPath?)`（项渲染器）**：绑定至 `GList.itemRenderer`，回调签名 `(index: number, item: fgui.GObject) => void`。
   - **`@OnListItemClick(listPath?)`（列表项点击）**：订阅 `fgui.Events.CLICK_ITEM`，回调签名 `(item: fgui.GObject, evt?: Laya.Event) => void`。
   - **底层绑定顺序与生命周期清理**：`onNodeConstructed` 阶段按原型链顺序绑定，框架保证 **`@ListProvider` 永远先于 `@ListRenderer` 挂载**；若非虚拟列表且当前 `numItems > 0`，框架会自动执行先归零再还原 `numItems` 触发重新构建；当宿主组件 `dispose()` 时，自动置空 `itemProvider` / `itemRenderer` 并 `recover()` 对应 `Laya.Handler`，防止悬空回调泄漏。
   - **虚拟列表 `setVirtual()` 调用时机红线**：由于 `@ListRenderer` 是在 `onConstruct()` **之后**的 `onNodeConstructed` 阶段才完成挂载，**严禁在 `onConstruct()` 内直接调用 `list.setVirtual()`**（会触发 FairyGUI `Error: set itemRenderer first!`）。必须在组件构建挂载完成后（例如外部调用 `initVirtualData()` 或 `@CallLater` 下一帧中确认 `list.itemRenderer` 已就绪后）再调用 `list.setVirtual()` 并设置 `list.numItems`。
   - **`PureList` 纯 JSON 路径异构虚拟复用原理**：`PureList` 替换了原生 `_pool` 为 `PureCodeItemPool`。因原生 `fgui.UIPackage.normalizeURL()` 会将无 `"//"` 的纯 JSON 路径（如 `"res/layout/listCardItem"`）抹为 `null`，且纯 JSON 实例缺少 `packageItem` 导致 `resourceURL` 默认返回 `null`；`PureList.itemProvider` setter 会透明将纯路径编码为 `"pure://" + encodeURIComponent(raw)`，再由 `PureCodeItemPool.getObject()` 解码调用 `UIFactory.createFromConfig()` 并为实例定义 `resourceURL` getter 返回池键，从而 100% 兼容 FairyGUI 虚拟列表的同构复用与异构分桶回收。
5. **`@TimerLoop` / `@TimerFrameLoop` 可见性自动门控**：
   - 调度器自动依据组件是否位于显示树且 `alpha > 0`、`internalVisible2 === true` 决定是否执行（`gearDisplay` 切页隐藏时自动休眠）；条件分支判断在方法体内通过 `this` 实例属性完成，不依赖装饰器参数闭包传递 `this`。
6. **`@Actions` 广播事件与 UI 延迟注册边界**：
   - 依赖所在类被 `@Component`（含 `@Component(false)`）或 `@AppMain` 管理；默认在 `initBean` 时（自动实例化后或代理类 `constructor` 内）立即注册到 `App.inst`。
   - 对继承自 `fgui.GObject` 的 UI 组件，若回调内需访问子节点/控制器等 UI 数据，应显式传入 `{ defer: true }`（如 `@Actions("eventName", { defer: true })` 或第 4 参数 `true`），将注册延后至 UI 构建完成（`constructFromResource` / `Window.onInit` / `UIFactory.onNodeConstructed`）后幂等执行，并在 `destroy()` / `dispose()` 时自动注销。
7. **`@OnResize` 屏幕自适应回调**：
   - 依赖所在类被 `@Component`（含 `@Component(false)`）或 `@AppMain` 管理；在实例销毁（`destroy()` / `dispose()`）时由代理层自动从 `App.inst` 注销。
8. **`@Ready`、`@Resource` 与 `@BindThis` 作用域边界**：
   - **`@Ready`**：仅在框架自动实例化的 `@Component` 单例或 `@AppMain` 主类上生效，于 `runApplication()` 完成所有 Bean 装配后统一调用一次；`@Component(false)` 手动实例化组件不会触发 `@Ready`。
   - **`@Resource`**：依赖编译期 `design:type` 元数据，首次访问属性时从全局 Bean 池惰性解析并固化到当前实例。
   - **`@BindThis`**：首次访问方法时将 `this` 绑定到当前实例并固化，适合作为回调直接传递而不丢失上下文。

### 8.4 装饰器修饰方法可见性与物理红线 (Method Visibility Contract)

1. **正向继承多态契约**：凡由装饰器修饰的方法（涵盖 `@ClickOn`、`@EventOn`、`@TimerLoop`、`@TimerFrameLoop`、`@Actions`、`@OnResize`、`@Ready`、`@BindThis` 等），统一声明为 **`protected`**（或按需声明为 `public`）访问修饰符。开放原型链可见性可确保装饰器元数据代理、运行时事件/定时器反射绑定以及子类 `super.method()` 覆写扩展在 TypeScript 严格模式下语义一致。
2. **物理红线**：**严禁在装饰器修饰的方法上使用 `private` 修饰符**——`private` 会封闭子类扩展链路并在强类型/继承校验场景阻断对回调方法的安全覆写，所有装饰器修饰方法须统一使用 `protected` 替代 `private`。

---

## 九、 确定性通用范式 (通用设置弹窗实战)

以下范例兼具多端弹性自适应、Root-Only 控制器、单选互斥与 8pt/圆角守恒规范：

```typescript
const settingDialogConfig: IFlexBoxConfig = {
    type: "flexbox",
    name: "settingDialog",
    width: 0.85,  // 占屏幕宽 85%，多端自适应
    height: 0.75, // 占屏幕高 75%
    background: {
        type: "graph",
        fillColor: "#0f172a",
        lineColor: "#334155",
        lineSize: 2,
        cornerRadius: 16 // 外层圆角示例 16（若内层圆角为 8、内边距为 8，满足 R_outer = R_inner + Padding = 16）
    },
    controllers: [
        { name: "radioCtrl", pages: ["speedFast", "speedNormal"], selectedIndex: 0 }
    ],
    layoutType: "vertical",
    alignItems: "center",
    padding: { top: 24, bottom: 24, left: 32, right: 32 },
    gap: 16,
    elements: [
        {
            type: "text",
            name: "dialogTitle",
            text: "系统通用设置中心",
            fontSize: 24,
            bold: true,
            color: "#38bdf8"
        },
        {
            type: "group",
            name: "radioGroupRow"
        },
        {
            type: "button",
            name: "btnFast",
            group: "radioGroupRow",
            width: 220,
            height: 44, // 满足触控最小尺寸标准 >= 44pt
            opaque: true,
            mode: "Radio",
            relatedController: "radioCtrl",
            pageId: "speedFast",
            elements: [
                { type: "graph", name: "bg", width: 220, height: 44, fillColor: "#1e293b", cornerRadius: 8 },
                { type: "text", name: "title", text: "高速模式 (Fast)", align: "center", valign: "middle", width: 220, height: 44, color: "#ffffff", relations: [{ target: "bg", type: "Size" }] }
            ]
        },
        {
            type: "button",
            name: "btnNormal",
            group: "radioGroupRow",
            width: 220,
            height: 44,
            opaque: true,
            mode: "Radio",
            relatedController: "radioCtrl",
            pageId: "speedNormal",
            elements: [
                { type: "graph", name: "bg", width: 220, height: 44, fillColor: "#1e293b", cornerRadius: 8 },
                { type: "text", name: "title", text: "常规模式 (Normal)", align: "center", valign: "middle", width: 220, height: 44, color: "#ffffff", relations: [{ target: "bg", type: "Size" }] }
            ]
        },
        {
            type: "button",
            name: "btnConfirm",
            width: 260,
            height: 52,
            opaque: true,
            downEffect: 2,
            downEffectValue: 0.92,
            elements: [
                { type: "graph", name: "bg", width: 260, height: 52, fillColor: "#16a34a", cornerRadius: 8 },
                { type: "text", name: "title", text: "保存并应用配置", fontSize: 16, bold: true, color: "#ffffff", align: "center", valign: "middle", width: 260, height: 52, relations: [{ target: "bg", type: "Size" }] }
            ]
        }
    ]
};

const settingDialog = UIFactory.createFlexBox(settingDialogConfig, 0, 0);
fgui.GRoot.inst.addChild(settingDialog);
```
