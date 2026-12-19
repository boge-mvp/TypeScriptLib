import App = tsCore.App;
import View = tsCore.View;

/**
 * Tab 1：@OnState 状态监听与谓词过滤演示面板
 */
@UIBindView("res/layout/onStateDemoPanel.json")
export class OnStateDemoPanel extends View {

    @Fgui("modeCtrl")
    private modeCtrl!: fgui.Controller;

    @Fgui("chkAutoFilter")
    private chkAutoFilter!: fgui.GButton;

    @Fgui("nestedBox.subCtrl")
    private subCtrl!: fgui.Controller;

    @Fgui("nestedBox.subLabel")
    private subLabel!: fgui.GTextField;

    @Fgui("stateStatusText")
    private stateStatusText!: fgui.GTextField;

    private _allowNested: boolean = true;
    private _anyModeCount: number = 0;
    private _pageOneCount: number = 0;
    private _autoOnCount: number = 0;
    private _nestedPredCount: number = 0;
    private _lastNote: string = "点击上方模式、开关或嵌套区测试";

    protected override onConstruct(): void {
        super.onConstruct();
        this.refreshStatus();
    }

    @OnState("modeCtrl")
    protected onModeChanged(): void {
        this._anyModeCount += 1;
        const idx = this.modeCtrl
            ? this.modeCtrl.selectedIndex
            : -1;
        this._lastNote = `@OnState("modeCtrl") -> 页 ${idx}`;
        this.refreshStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnState",
            `modeCtrl 切页 -> index=${idx}`,
            "info"
        );
    }

    @OnState("modeCtrl", 1)
    protected onModePageOne(): void {
        this._pageOneCount += 1;
        this._lastNote = `@OnState("modeCtrl", 1) 命中精选页`;
        this.refreshStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnState(1)",
            "数字过滤精确命中 modeCtrl 页 1",
            "info"
        );
    }

    @OnState("chkAutoFilter", true)
    protected onAutoFilterChecked(): void {
        this._autoOnCount += 1;
        this._lastNote = `@OnState("chkAutoFilter", true) ON`;
        this.refreshStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnState(true)",
            "chkAutoFilter 勾选为 ON (selected=true)",
            "info"
        );
    }

    @OnState(
        "nestedBox.subCtrl",
        function (
            this: OnStateDemoPanel,
            ctrl: fgui.Controller | fgui.GObject
        ): boolean {
            return (
                this._allowNested &&
                ctrl instanceof fgui.Controller &&
                ctrl.selectedIndex === 1
            );
        }
    )
    protected onNestedPredicateMatched(): void {
        this._nestedPredCount += 1;
        const idx = this.subCtrl ? this.subCtrl.selectedIndex : -1;
        const tip = `nestedBox.subCtrl 谓词命中 (idx=${idx})`;
        if (this.subLabel) {
            this.subLabel.text = tip;
        }
        this._lastNote = tip;
        this.refreshStatus();
        App.inst.sendAction("DEMO_LOG", "@OnState", tip, "info");
    }

    @ClickOn("nestedBox.nestedBtn")
    protected onNestedBtnClick(evt?: Laya.Event): void {
        evt?.stopPropagation();
        this._allowNested = !this._allowNested;
        const gate = this._allowNested ? "允许" : "拦截";
        const tip = `嵌套谓词门控已切换: ${gate}`;
        if (this.subLabel) {
            this.subLabel.text = tip;
        }
        this._lastNote = tip;
        this.refreshStatus();
        App.inst.sendAction("DEMO_LOG", "@OnState", tip, "info");
    }

    private refreshStatus(): void {
        if (!this.stateStatusText) return;
        const modeIdx = this.modeCtrl
            ? this.modeCtrl.selectedIndex
            : 0;
        const chkOn = Boolean(
            this.chkAutoFilter && this.chkAutoFilter.selected
        );
        const subIdx = this.subCtrl
            ? this.subCtrl.selectedIndex
            : 0;
        const gate = this._allowNested ? "允许" : "拦截";
        const c1 = this._anyModeCount;
        const c2 = this._pageOneCount;
        const c3 = this._autoOnCount;
        const c4 = this._nestedPredCount;
        this.stateStatusText.text = [
            `1) @OnState("modeCtrl"): ${c1} 次`,
            `2) @OnState("modeCtrl", 1): ${c2} 次`,
            `3) @OnState("chkAutoFilter", true): ${c3} 次`,
            `4) @OnState("nestedBox.subCtrl", fn): ${c4} 次`,
            `状态: mode=${modeIdx} chk=${chkOn} sub=${subIdx}(${gate})`,
            `最近触发: ${this._lastNote}`
        ].join("\n");
    }
}
