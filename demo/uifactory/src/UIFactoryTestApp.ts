import GRoot = fgui.GRoot;
import UIFactory = tsCore.UIFactory;
import ShaderCompiler = tsCore.ShaderCompiler;

import { MainView } from "./MainView";
import flowVs from "../res/shaders/flow_light.vs";
import flowFs from "../res/shaders/flow_light.fs";
import gridFs from "../res/shaders/cyber_grid.fs";
import haloFs from "../res/shaders/halo.fs";
import gradientFs from "../res/shaders/gradient.fs";

/**
 * UIFactory 纯代码引擎 — 官方全特性交互验证工作台 (主启动入口)
 *
 * 核心规范：
 * 1. 通过 `@AppMain` + `tsCore.App.run` + `runApplication()` 驱动全量装饰器生命周期；
 * 2. `@UIBindView` 自动注册各界面布局映射，`@Component({ createUi })` 在资源预加载完成后自动实例化 `MainView`；
 * 3. 入口类通过 `@Resource` 注入根界面、`@Ready` 完成挂载、`@OnResize` 响应窗口尺寸变化，零手动组件拼装。
 */
@AppMain
export class UIFactoryTestApp implements IRunApplication {

    @Resource
    private mainView!: MainView;

    public start(): void {
        console.log("[UIFactoryTestApp] @AppMain start() 执行完成");
    }

    @OnResize
    protected onStageResize(): void {
        if (this.mainView && !this.mainView.isDisposed) {
            this.mainView.makeFullScreen();
        }
    }

    @Ready
    protected onAppReady(): void {
        if (this.mainView) {
            GRoot.inst.addChild(this.mainView);
            this.mainView.makeFullScreen();
            console.log("[UIFactoryTestApp] 主界面与全量 Tab 扩展类全自动构建并就绪！");
        }
    }
}

tsCore.App.run({
    onEngine: async () => {
        console.log("[UIFactoryTestApp] 初始化 LayaAir 2.x 画布与 FGUI 底座...");
        ShaderCompiler.registerSources({
            "res/shaders/flow_light.vs": flowVs,
            "res/shaders/flow_light.fs": flowFs,
            "res/shaders/cyber_grid.fs": gridFs,
            "res/shaders/halo.fs": haloFs,
            "res/shaders/gradient.fs": gradientFs
        });
        Laya.stage.scaleMode = Laya.Stage.SCALE_SHOWALL;
        Laya.stage.alignH = Laya.Stage.ALIGN_CENTER;
        Laya.stage.alignV = Laya.Stage.ALIGN_MIDDLE;
        Laya.stage.bgColor = "#0f172a";
        fgui.UIConfig.defaultFont = "Microsoft YaHei, PingFang SC, sans-serif";
        // 当 demo/uifactory/build.js 的 UI_PACK_CONFIG.mode 设为 "bundle" 时使用 "res/ui_bundle.bin"；设为 "single" 时使用单页入口 "res/layout/mainView"
        await UIFactory.loadBundle("res/layout/mainView");
    },
    onEnd: () => {
        runApplication();
    }
}, {
    laya: { width: 1280, height: 720 }
});
