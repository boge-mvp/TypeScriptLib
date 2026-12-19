import App = tsCore.App;
import View = tsCore.View;

/**
 * Tab 3：@ClickOn 与 @EventOn 交互事件绑定演示面板
 */
@UIBindView("res/layout/eventDemoPanel.json")
export class EventDemoPanel extends View {

    @Fgui("hoverCard.hoverBg")
    private hoverBg!: fgui.GGraph;

    @Fgui("hoverCard.hoverText")
    private hoverText!: fgui.GTextField;

    @Fgui("btnSelfProbe")
    private btnSelfProbe!: fgui.GButton;

    @Fgui("eventStatusText")
    private eventStatusText!: fgui.GTextField;

    private _selfCount: number = 0;
    private _argCount: number = 0;
    private _lastArgs: string = "无";
    private _hoverState: string = "未移入";
    private _hoverCount: number = 0;

    protected override onConstruct(): void {
        super.onConstruct();
        this.refreshStatus();
    }

    @ClickOn()
    protected onHostClick(evt?: Laya.Event): void {
        const target = evt?.target as Nullable<Laya.Node>;
        this._selfCount += 1;
        const source = this.resolveClickSource(target);
        this.refreshStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@ClickOn()",
            `宿主捕获点击 #${this._selfCount} (来源=${source})`,
            "ok"
        );
    }

    @ClickOn("btnNestedArgs", ["VIP", 99])
    protected onArgsBtnClick(
        tag: string,
        code: number,
        evt?: Laya.Event
    ): void {
        evt?.stopPropagation();
        this._argCount += 1;
        this._lastArgs = `["${tag}", ${code}]`;
        this.refreshStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@ClickOn(args)",
            `传参点击 #${this._argCount}: ${this._lastArgs}`,
            "ok"
        );
    }

    @EventOn(Laya.Event.MOUSE_OVER, "hoverCard")
    protected onHoverOver(): void {
        this._hoverCount += 1;
        this._hoverState = "已移入 (MOUSE_OVER)";
        if (this.hoverBg) {
            this.hoverBg.color = "#064e3b";
        }
        if (this.hoverText) {
            this.hoverText.color = "#34d399";
            this.hoverText.text = "MOUSE_OVER 命中！@EventOn 已响应";
        }
        this.refreshStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@EventOn(OVER)",
            `hoverCard 移入 #${this._hoverCount}`,
            "info"
        );
    }

    @EventOn(Laya.Event.MOUSE_OUT, "hoverCard")
    protected onHoverOut(): void {
        this._hoverCount += 1;
        this._hoverState = "已移出 (MOUSE_OUT)";
        if (this.hoverBg) {
            this.hoverBg.color = "#1e293b";
        }
        if (this.hoverText) {
            this.hoverText.color = "#38bdf8";
            this.hoverText.text = "MOUSE_OUT 触发，移入可再次测试";
        }
        this.refreshStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@EventOn(OUT)",
            `hoverCard 移出 #${this._hoverCount}`,
            "info"
        );
    }

    private resolveClickSource(target: Nullable<Laya.Node>): string {
        const probeObj = this.btnSelfProbe?.displayObject;
        if (
            probeObj &&
            target &&
            (target === probeObj || probeObj.contains(target))
        ) {
            return "btnSelfProbe";
        }
        if (target && target !== this.displayObject) {
            return "demoCardBg/child";
        }
        return "panelSelf";
    }

    private refreshStatus(): void {
        if (!this.eventStatusText) {
            return;
        }
        this.eventStatusText.text = [
            `宿主 @ClickOn() 点击次数: ${this._selfCount}`,
            `带参 @ClickOn(args) 次数: ${this._argCount}`,
            `最后接收参数: ${this._lastArgs}`,
            `悬停状态 (@EventOn): ${this._hoverState}`,
            `悬停事件累计次数: ${this._hoverCount}`
        ].join("\n");
    }
}
