import App = tsCore.App;
import GRoot = fgui.GRoot;
import UIFactory = tsCore.UIFactory;

import { WorkbenchBridge } from "./bridge/WorkbenchBridge";
import { applyConfigDecorators } from "./experimental/ConfigAnnotations";
import { AppConfigBean } from "./services/AppConfigBean";
import { DemoNetworkConfig } from "./services/DemoNetworkConfig";
import { ISourceFileManifestEntry } from "./services/ISourceFileEntry";
import { KeyedCacheService } from "./services/KeyedCacheService";
import { PlayerStore } from "./services/PlayerStore";
import { SingletonCounterService } from "./services/SingletonCounterService";
import { SourceCodeService } from "./services/SourceCodeService";
import { UserApiService } from "./services/UserApiService";
import { MainView } from "./views/MainView";

const STAGE_HOST_ID = "laya-stage-host";
let pendingManifest: ISourceFileManifestEntry[] = [];

interface IStageResizeHook {
    _changeCanvasSize?: () => void;
}

function attachLayaToHost(hostId: string): void {
    const host = document.getElementById(hostId);
    if (!host) return;
    Laya.Browser.container = host;
    Object.defineProperty(Laya.Browser, "clientWidth", {
        configurable: true,
        get: () => Math.max(320, host.clientWidth)
    });
    Object.defineProperty(Laya.Browser, "clientHeight", {
        configurable: true,
        get: () => Math.max(320, host.clientHeight)
    });
}

function syncCanvasHostRect(hostId: string): void {
    const host = document.getElementById(hostId);
    const canvas = document.getElementById("layaCanvas");
    if (!host || !canvas) return;
    const rect = host.getBoundingClientRect();
    canvas.style.position = "fixed";
    canvas.style.left = `${Math.round(rect.left)}px`;
    canvas.style.top = `${Math.round(rect.top)}px`;
    const stageHook = Laya.stage as unknown as IStageResizeHook;
    if (typeof stageHook._changeCanvasSize === "function") {
        stageHook._changeCanvasSize();
    }
}

/**
 * TSCore 装饰器实验台应用入口
 */
@AppMain
export class DecoratorTestApp implements IRunApplication {

    @Resource
    private mainView!: MainView;

    @Resource
    private singletonCounterService!: SingletonCounterService;

    @Resource
    private sourceCodeService!: SourceCodeService;

    @Resource("createAppConfigBean")
    private configBean!: AppConfigBean;

    @Resource("customKeyService")
    private keyedCacheService!: KeyedCacheService;

    @Resource("CustomKeyService")
    private wrongCaseKeyedService?: KeyedCacheService;

    private _bridge: Nullable<WorkbenchBridge> = null;

    @Bean
    public createAppConfigBean(): AppConfigBean {
        const bean = new AppConfigBean();
        bean.recordStep("@Bean createAppConfigBean()");
        return bean;
    }

    public start(): void {
        this.configBean.recordStep("@AppMain start()");
    }

    @OnResize
    protected onStageResize(): void {
        if (this.mainView && !this.mainView.isDisposed) {
            this.mainView.makeFullScreen();
        }
        if (this.configBean) {
            const w = Laya.stage.width;
            const h = Laya.stage.height;
            this.configBean.recordStep(`@OnResize (${w}x${h})`);
        }
        App.inst.sendAction(
            "DEMO_STAGE_RESIZE",
            Laya.stage.width,
            Laya.stage.height
        );
    }

    @Ready
    protected onAppReady(): void {
        if (this.mainView) {
            GRoot.inst.addChild(this.mainView);
            this.mainView.makeFullScreen();
        }
        this.configBean.recordStep("@Ready onAppReady()");
        this.singletonCounterService.incVisit();

        const exactOk = Boolean(this.keyedCacheService);
        const caseBlocked = this.wrongCaseKeyedService === undefined;
        if (this.keyedCacheService) {
            this.keyedCacheService.setItem(
                "bootVerified",
                String(exactOk && caseBlocked)
            );
        }

        if (this.singletonCounterService && this.sourceCodeService) {
            this.sourceCodeService.initManifest(pendingManifest);
            this._bridge = WorkbenchBridge.mount(
                this.singletonCounterService,
                this.sourceCodeService,
                (idx: number) => this.mainView?.selectTab(idx),
                () => this.singletonCounterService?.clearLogs(),
                () => syncCanvasHostRect(STAGE_HOST_ID)
            );
            this.mainView?.attachBridge(this._bridge);
            this._bridge.syncStageSize(Laya.stage.width, Laya.stage.height);
        }

        const timeline = this.configBean.bootTimeline.join(" -> ");
        App.inst.sendAction("DEMO_LOG", "@Ready", timeline, "ok");
        syncCanvasHostRect(STAGE_HOST_ID);
    }
}

tsCore.App.run({
    onRun: () => {
        attachLayaToHost(STAGE_HOST_ID);
    },
    onEngine: async () => {
        Laya.stage.scaleMode = Laya.Stage.SCALE_SHOWALL;
        Laya.stage.alignH = Laya.Stage.ALIGN_CENTER;
        Laya.stage.alignV = Laya.Stage.ALIGN_MIDDLE;
        Laya.stage.bgColor = "#0b0f19";
        fgui.UIConfig.defaultFont = "Microsoft YaHei, PingFang SC, sans-serif";

        const host = document.getElementById(STAGE_HOST_ID);
        if (host && typeof ResizeObserver !== "undefined") {
            const observer = new ResizeObserver(() => syncCanvasHostRect(STAGE_HOST_ID));
            observer.observe(host);
        }
        window.addEventListener("resize", () => syncCanvasHostRect(STAGE_HOST_ID));
        window.addEventListener("scroll", () => syncCanvasHostRect(STAGE_HOST_ID), true);

        await UIFactory.loadBundle("res/ui_bundle.bin");
        try {
            const res = await fetch("res/source_manifest.json");
            if (res.ok) {
                const raw: unknown = await res.json();
                if (Array.isArray(raw)) {
                    pendingManifest = raw as ISourceFileManifestEntry[];
                }
            }
        } catch {
            // 忽略受限环境的源码清单加载异常
        }
        syncCanvasHostRect(STAGE_HOST_ID);
    },
    onEnd: () => {
        applyConfigDecorators();
        void DemoNetworkConfig;
        void PlayerStore;
        void UserApiService;
        runApplication();
    }
}, {
    laya: { width: 460, height: 492 }
});
