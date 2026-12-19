import App = tsCore.App;
import View = tsCore.View;

/**
 * Tab 6：@Lazy 惰性求值与 @BindThis 上下文锁定验证面板
 */
@UIBindView("res/layout/propertyMethodPanel.json")
export class PropertyMethodPanel extends View {

    @Fgui("lazyStatusText")
    private lazyStatusText!: fgui.GTextField;

    @Fgui("bindStatusText")
    private bindStatusText!: fgui.GTextField;

    private _lazyEvalCount: number = 0;
    private _bindCallCount: number = 0;
    private _lastSelf: Nullable<PropertyMethodPanel> = null;
    private readonly _panelTag: string = "PropertyMethodPanel#1";

    @Lazy(function (this: PropertyMethodPanel): string {
        this._lazyEvalCount += 1;
        const ts = Date.now() % 100000;
        return `LAZY#${this._lazyEvalCount}@${ts}`;
    })
    private readonly lazyToken!: string;

    protected override onConstruct(): void {
        super.onConstruct();
    }

    @BindThis
    protected readBoundIdentity(tag: string): string {
        this._bindCallCount += 1;
        this._lastSelf = this;
        const count = this._bindCallCount;
        return `[${this._panelTag}] tag=${tag} #${count}`;
    }

    @ClickOn("btnVerifyLazy")
    protected onVerifyLazyClick(): void {
        const samples: string[] = [];
        for (let i = 0; i < 5; i++) {
            samples.push(this.lazyToken);
        }
        const allSame = samples.every(v => v === samples[0]);
        const evalOnce = this._lazyEvalCount === 1;
        const passed = allSame && evalOnce;

        if (this.lazyStatusText) {
            this.lazyStatusText.text = [
                "[@Lazy 惰性求值断言]",
                `- 连续读取 5 次完全一致: ${allSame}`,
                `- 实际回调求值次数 (_lazyEvalCount): ` +
                    `${this._lazyEvalCount}`,
                `- 固化值 (lazyToken): ${samples[0]}`,
                `- 结论: ${passed ? "PASS 单次求值固化" : "FAIL"}`
            ].join("\n");
        }

        const msg = `reads=5, allSame=${allSame}, ` +
            `evalCount=${this._lazyEvalCount}, val=${samples[0]}`;
        App.inst.sendAction(
            "DEMO_LOG",
            "@Lazy",
            msg,
            passed ? "ok" : "warn"
        );
    }

    @ClickOn("btnVerifyBindThis")
    protected onVerifyBindThisClick(): void {
        const fn = this.readBoundIdentity;
        const directRes = this.readBoundIdentity("direct");
        const detachedRes = fn("detached");
        const sameInst = this._lastSelf === this;
        const sameRef = fn === this.readBoundIdentity;
        const passed = sameInst && sameRef &&
            detachedRes.indexOf(this._panelTag) >= 0;

        if (this.bindStatusText) {
            this.bindStatusText.text = [
                "[@BindThis 上下文锁定断言]",
                `- 直接调用: ${directRes}`,
                `- 解构裸调 fn("detached"): ${detachedRes}`,
                `- 裸调内部 this === panel 实例: ${sameInst}`,
                `- 实例方法引用已固化: ${sameRef}`,
                `- 结论: ${passed ? "PASS 上下文锁定" : "FAIL"}`
            ].join("\n");
        }

        const msg = `sameInst=${sameInst}, sameRef=${sameRef}` +
            ` -> ${detachedRes}`;
        App.inst.sendAction(
            "DEMO_LOG",
            "@BindThis",
            msg,
            passed ? "ok" : "warn"
        );
    }
}
