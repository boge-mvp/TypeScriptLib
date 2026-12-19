import App = tsCore.App;
import View = tsCore.View;

/**
 * Tab 8：@Actions 消息总线优先级与 @OnResize 舞台适配
 */
@UIBindView("res/layout/actionsResizePanel.json")
@Component(false)
export class ActionsResizePanel extends View {

    @Fgui("actionStatusText")
    private actionStatusText!: fgui.GTextField;

    private _orderTrace: string[] = [];
    private _dispatchCount: number = 0;
    private _resizeCount: number = 0;
    private _lastSize: string =
        `${Laya.stage.width}x${Laya.stage.height}`;

    protected override onConstruct(): void {
        super.onConstruct();
        this.refreshStatusText();
    }

    @ClickOn("btnSendPriorityAction")
    protected onSendPriorityClick(): void {
        this._orderTrace = [];
        this._dispatchCount += 1;
        App.inst.sendAction("DEMO_PRIORITY_EVENT", Date.now());
    }

    @Actions("DEMO_PRIORITY_EVENT", { order: 100, defer: false })
    protected onPriorityFirst(ts: number): void {
        this._orderTrace.push(`1.order=100(${ts % 1000})`);
        this.refreshStatusText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@Actions(100)",
            `先执行 | ${this._orderTrace.join(" -> ")}`,
            "ok"
        );
    }

    @Actions("DEMO_PRIORITY_EVENT", { order: 200, defer: false })
    protected onPrioritySecond(ts: number): void {
        this._orderTrace.push(`2.order=200(${ts % 1000})`);
        this.refreshStatusText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@Actions(200)",
            `后执行 | ${this._orderTrace.join(" -> ")}`,
            "info"
        );
    }

    @Actions("DEMO_PRIORITY_EVENT", {
        group: "defer",
        order: 50,
        defer: true
    })
    protected onPriorityDeferred(ts: number): void {
        const ready = !this.isDisposed;
        this._orderTrace.push(
            `3.defer(ok=${ready},${ts % 1000})`
        );
        this.refreshStatusText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@Actions(defer)",
            `UI就绪后最终执行 | ${this._orderTrace.join(" -> ")}`,
            "ok"
        );
    }

    @ClickOn("btnSimulateResize")
    protected onSimulateResizeClick(): void {
        App.inst.onResize();
    }

    @OnResize
    protected onPanelResize(): void {
        this._resizeCount += 1;
        const w = Laya.stage.width;
        const h = Laya.stage.height;
        this._lastSize = `${w}x${h}`;
        this.refreshStatusText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnResize",
            `Panel 响应 #${this._resizeCount} (${this._lastSize})`,
            "info"
        );
    }

    private refreshStatusText(): void {
        if (!this.actionStatusText) return;
        const trace = this._orderTrace.length > 0
            ? this._orderTrace.join("\n  -> ")
            : "等待点击派发 DEMO_PRIORITY_EVENT...";
        this.actionStatusText.text = [
            `事件派发次数: ${this._dispatchCount}`,
            "@Actions 执行轨迹:",
            `  -> ${trace}`,
            "",
            `@OnResize 响应次数: ${this._resizeCount}`,
            `当前 Stage 尺寸: ${this._lastSize}`,
            "说明: @Component(false) 确保 dispose 自动注销监听"
        ].join("\n");
    }
}
