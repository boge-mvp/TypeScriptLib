import EView = tsCore.EView;

import { WorkbenchBridge } from "../bridge/WorkbenchBridge";
import { SingletonCounterService } from "../services/SingletonCounterService";

/**
 * 装饰器验证工作台纯净 Laya/FGUI 沙盒主视图
 */
@Component({ createUi: "res/layout/mainView.json" })
export class MainView extends EView {

    @Fgui("tabCtrl")
    private tabCtrl!: fgui.Controller;

    @Resource
    private singletonCounterService!: SingletonCounterService;

    @Lazy(function (this: MainView): string {
        const id = this.singletonCounterService ? this.singletonCounterService.instanceId : 0;
        return `MainView#DI-${id}`;
    })
    private readonly viewIdentity!: string;

    private _bridge: Nullable<WorkbenchBridge> = null;

    public attachBridge(bridge: WorkbenchBridge): void {
        this._bridge = bridge;
        if (this.tabCtrl) {
            this._bridge.syncTabState(this.tabCtrl.selectedIndex);
        }
        if (this.singletonCounterService) {
            this._bridge.syncLogs(this.singletonCounterService.logHistory);
        }
    }

    public selectTab(index: number): void {
        if (!this.tabCtrl) return;
        const maxIdx = Math.max(0, this.tabCtrl.pageCount - 1);
        const target = Math.max(0, Math.min(index, maxIdx));
        if (this.tabCtrl.selectedIndex !== target) {
            this.tabCtrl.selectedIndex = target;
        } else {
            this._bridge?.syncTabState(target);
        }
    }

    protected override onConstruct(): void {
        super.onConstruct();
        this.applyInitialTabFromUrl();
    }

    @OnState("tabCtrl")
    protected onTabStateChanged(): void {
        this.syncTabToUrl();
        if (this.tabCtrl && this.singletonCounterService) {
            const total = Math.max(1, this.tabCtrl.pageCount);
            const current = this.tabCtrl.selectedIndex + 1;
            this.singletonCounterService.incVisit();
            this.singletonCounterService.appendLog(
                "@OnState",
                `tabCtrl 切换至 TAB ${current}/${total} (${this.viewIdentity})`,
                "info"
            );
            this._bridge?.syncTabState(this.tabCtrl.selectedIndex);
            this._bridge?.syncLogs(this.singletonCounterService.logHistory);
        }
    }

    @Actions("DEMO_LOG")
    protected onDemoLog(tag: string, message: string, level: string = "info"): void {
        if (!this.singletonCounterService) return;
        this.singletonCounterService.appendLog(tag, message, level);
        this._bridge?.syncLogs(this.singletonCounterService.logHistory);
    }

    @Actions("DEMO_STAGE_RESIZE")
    protected onDemoStageResize(width: number, height: number): void {
        if (!this.singletonCounterService) return;
        this.singletonCounterService.appendLog("@OnResize", `Stage 尺寸变更 ${width}x${height}`, "warn");
        this._bridge?.syncStageSize(width, height);
        this._bridge?.syncLogs(this.singletonCounterService.logHistory);
    }

    @BindThis
    public getActiveTabIndex(): number {
        return this.tabCtrl ? this.tabCtrl.selectedIndex : 0;
    }

    private applyInitialTabFromUrl(): void {
        if (!this.tabCtrl || typeof window === "undefined" || !window.location) {
            return;
        }
        try {
            const params = new URLSearchParams(window.location.search);
            const rawTab = params.get("tab");
            if (!rawTab) return;
            const parsed = Number.parseInt(rawTab, 10);
            if (!Number.isFinite(parsed)) return;
            const maxPage = Math.max(1, this.tabCtrl.pageCount);
            const clamped = Math.min(Math.max(1, parsed), maxPage);
            this.tabCtrl.selectedIndex = clamped - 1;
        } catch {
            // 忽略非标准浏览器环境下的 URL 解析异常
        }
    }

    private syncTabToUrl(): void {
        if (!this.tabCtrl || typeof window === "undefined" || !window.location || !window.history || typeof window.history.replaceState !== "function") {
            return;
        }
        try {
            const url = new URL(window.location.href);
            url.searchParams.set("tab", String(this.tabCtrl.selectedIndex + 1));
            window.history.replaceState(null, "", url.toString());
        } catch {
            // 忽略受限上下文下的 history 更新异常
        }
    }
}
