---
description: UIFactory 全功能交互检视测试台 (demo/uifactory) 的 1280x720 基准测试与 FGUI 官方机制对齐规范
keywords: [demo, uifactory, 测试台, 1280x720, FGUI对齐]
status: active
---

# UIFactory 全功能交互检视测试台 (`demo/uifactory`) 开发与测试规范

为确保 `UIFactory` 纯代码引擎与 Demo 测试台长期保持与 FairyGUI 官方机制 100% 对齐，所有在本目录及 `TSCore/src/com/uifactory/` 下进行的开发与测试必须严格遵守以下规范：

---

## 1. 官方二进制机制 1:1 还原铁律

- **严禁编造非官方挂载逻辑或猴子补丁**：`TSCore/src/com/uifactory/` 中所有组件初始化（如 `GButton`、`GProgressBar`、`GSlider`、`GComboBox`、`GScrollBar`、`ScrollPane`、`Gear*`、`Relations`）必须严格对照 `template/fairygui.js` 的二进制 `setup` / `setup_afterAdd` / `constructExtension` 流程实现。
- **配置字段与内部状态一致**：JSON 布局中声明的官方属性（如 `vtScrollBar`、`hzScrollBar`、`scrollBarDisplay`、`scrollBarFloating`、`reverse`）直接映射至官方 FGUI 对应原生字段与流程，由 `ScrollPane` / `GProgressBar` / `GSlider` 原生自动接管计算。

## 2. 无动态 API 时「改 JSON 重构组件」测试原则

- 当官方 FGUI 组件在运行期**未提供动态 setter/getter**（例如 `GProgressBar._reverse`、`GSlider._reverse` 等仅在构造期读取的属性），而测试台需要提供动态切换测试时：
  - **严禁**在 `TSCore` 中额外强行打补丁或暴露非官方运行时字段；
  - **必须**在 Demo 视图控制器（如 `FormView.ts`）中读取原始构造 JSON，克隆并修改目标属性（如 `reverse`、手柄初始对齐位置等），销毁旧实例后通过 `UIFactory.createSlider` / `UIFactory.createProgressBar` / `UIFactory.createFromConfig` **重新走一遍完整的创建流程**并挂载到原父容器与原位置，真实模拟官方构造行为。

## 3. 声明式布局、基准分辨率与文件命名约定

- **基准分辨率 `1280×720` 与禁止滥用 `scale` 缩放适配**：
  - 测试台舞台固定为 `1280×720`（右侧内容区统一为 `1052×648`），所有模块面板均以 `1:1` 原生尺寸构建与挂载。
  - **除非在专门测试缩放功能（如 `GearSize` / `Transition` 缩放动效靶子）的用例中**，否则严禁对任何面板或容器使用 `scaleX` / `scaleY` 进行缩放适配。
- **按功能语义命名**：布局文件与控制器类按功能职责命名（如 `textPanel.json` / `TextView.ts`、`graphPanel.json` / `GraphView.ts`、`imagePanel.json` / `ImageView.ts`、`formPanel.json` / `FormView.ts`、`flexboxWorkbench.json`、`relationsWorkbench.json`、`showcaseExtensionPanel.json` / `ShowcaseExtensionView.ts`），禁止使用 `tab1` / `tab2` 等序号前缀。
- **Root-Only 与 GGroup 拍平**：`controllers` 与 `transitions` 仅在根面板声明；功能分区使用 `type: "group"` 拍平；`gearColor.pages` 使用内置 `button` 控制器页面名（`"up" | "down" | "over" | "selectedOver"`）及协议字段 `"strokeColor"`。
- **规范同步**：新增或调整 `TSCore/src/com/uifactory/config/I*Config.ts` 配置协议时，必须执行 `npm run schema:uifactory` 刷新 Schema 并校验全量 Demo JSON，同时更新 `AIGuideKit/UIFactory_AI_UI_Creation_Guide.md`。

## 4. 构建与实机验证基线

1. 若修改了 `TSCore/src/com/uifactory/`，必须先在仓库根目录执行 `npm run build:tscore`（确认 `128 js / 128 dts` 零报错）。
2. 执行 `node demo/uifactory/build.js`：通过 `demo/uifactory/build.js` 顶部 `UI_PACK_CONFIG` 可配置打包/加密方式（默认 `mode: "single"` 产出独立 `.bin`，无散装 `.json`），并编译 `bin/uifactoryTestApp.js`（确认 0 报错）。
3. **运行期约定**：`UIFactoryTestApp` / `@Component({ createUi })` 等业务代码统一推荐无后缀路径（如 `res/layout/mainView`），`UIFactoryLoader` 默认扩展名 `"bin"` 并按字节自动识别 4 种格式。
4. 通过 IntelliJ IDEA 内置 Web 服务访问 `http://localhost:63342/TypeScriptLib/demo/uifactory/bin/index.html` 进行实机交互与截图验证（严禁私起外部 HTTP 服务）。
