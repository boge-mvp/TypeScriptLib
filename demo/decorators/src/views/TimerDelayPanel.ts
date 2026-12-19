import App = tsCore.App;
import View = tsCore.View;

/**
 * Tab 7：@TimerLoop / @TimerFrameLoop 与延迟调度演示面板
 */
@UIBindView("res/layout/timerDelayPanel.json")
@Component(false)
export class TimerDelayPanel extends View {

    public static isBoostActive: boolean = false;

    @Fgui("btnToggleBoost")
    private btnToggleBoost!: fgui.GButton;

    @Fgui("timerStatusText")
    private timerStatusText!: fgui.GTextField;

    @Fgui("delayStatusText")
    private delayStatusText!: fgui.GTextField;

    private _timerTicks: number = 0;
    private _frameTicks: number = 0;
    private _laterCalls: number = 0;
    private _laterRuns: number = 0;
    private _delay600Count: number = 0;
    private _delayRandCount: number = 0;
    private _delayFrameCount: number = 0;
    private _lastSummary: string = "等待触发延迟调度...";

    protected override onConstruct(): void {
        super.onConstruct();
        TimerDelayPanel.isBoostActive = Boolean(
            this.btnToggleBoost?.selected
        );
        this.refreshTimerText();
        this.refreshDelayText();
    }

    @OnState("btnToggleBoost")
    protected onBoostChanged(): void {
        const active = Boolean(this.btnToggleBoost?.selected);
        TimerDelayPanel.isBoostActive = active;
        this.refreshTimerText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@TimerFrameLoop",
            `isBoostActive=${active}`,
            active ? "ok" : "info"
        );
    }

    @TimerLoop(500)
    protected onNormalTimerTick(): void {
        if (!this.onStage || this.isDisposed) return;
        this._timerTicks += 1;
        this.refreshTimerText();
    }

    @TimerFrameLoop(30, () => TimerDelayPanel.isBoostActive)
    protected onBoostFrameTick(): void {
        if (!TimerDelayPanel.isBoostActive) return;
        if (!this.onStage || this.isDisposed) return;
        this._frameTicks += 1;
        this.refreshTimerText();
    }

    @ClickOn("btnCallLater")
    protected onCallLaterClick(): void {
        for (let i = 0; i < 5; i++) {
            this._laterCalls += 1;
            this.flushBatchedCall();
        }
        this._lastSummary =
            `连续调用 5 次 (累计 ${this._laterCalls})，帧末合并中`;
        this.refreshDelayText();
    }

    @CallLater
    protected flushBatchedCall(): void {
        this._laterRuns += 1;
        this._lastSummary =
            `@CallLater 合并: ${this._laterCalls} -> ` +
            `${this._laterRuns} 次执行`;
        this.refreshDelayText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@CallLater",
            this._lastSummary,
            "ok"
        );
    }

    @ClickOn("btnCallDelay")
    protected onCallDelayClick(): void {
        const now = Date.now();
        this._lastSummary =
            "已派发 @CallDelay(600) 与 RandomTimer[200,500]...";
        this.refreshDelayText();
        this.onFixedDelayDone(now);
        this.onRandomDelayDone(now);
    }

    @CallDelay(600)
    protected onFixedDelayDone(startMs: number): void {
        this._delay600Count += 1;
        const ms = Date.now() - startMs;
        this._lastSummary =
            `@CallDelay(600) #${this._delay600Count} (${ms}ms)`;
        this.refreshDelayText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@CallDelay",
            this._lastSummary,
            "ok"
        );
    }

    @CallDelay(RandomTimer.create(200, 500))
    protected onRandomDelayDone(startMs: number): void {
        this._delayRandCount += 1;
        const ms = Date.now() - startMs;
        this._lastSummary =
            `RandomTimer[200,500] #${this._delayRandCount} ` +
            `(${ms}ms)`;
        this.refreshDelayText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@CallDelay(Rand)",
            this._lastSummary,
            "info"
        );
    }

    @ClickOn("btnCallFrame")
    protected onCallFrameClick(): void {
        const startFrame = Laya.timer.currFrame;
        this._lastSummary =
            `已派发 @CallDelayByFrame(15)，起始帧=${startFrame}`;
        this.refreshDelayText();
        this.onFrameDelayDone(startFrame);
    }

    @CallDelayByFrame(15)
    protected onFrameDelayDone(startFrame: number): void {
        this._delayFrameCount += 1;
        const curr = Laya.timer.currFrame;
        const delta = curr - startFrame;
        this._lastSummary =
            `@CallDelayByFrame(15) #${this._delayFrameCount} ` +
            `(帧差=${delta})`;
        this.refreshDelayText();
        App.inst.sendAction(
            "DEMO_LOG",
            "@CallDelayByFrame",
            this._lastSummary,
            "ok"
        );
    }

    public override dispose(): void {
        TimerDelayPanel.isBoostActive = false;
        super.dispose();
    }

    private refreshTimerText(): void {
        if (!this.timerStatusText) return;
        const active = TimerDelayPanel.isBoostActive;
        this.timerStatusText.text = [
            `@TimerLoop(500ms) 累积: ${this._timerTicks}`,
            `@TimerFrameLoop(30f, boost=${active}): ` +
                `${this._frameTicks}`,
            "可见性门控：切离当前 Tab 后自动暂停增长",
            "点击上方开关切换 @TimerFrameLoop 条件激活"
        ].join("\n");
    }

    private refreshDelayText(): void {
        if (!this.delayStatusText) return;
        this.delayStatusText.text = [
            `@CallLater: 调用=${this._laterCalls} / ` +
                `执行=${this._laterRuns}`,
            `@CallDelay: 600ms=${this._delay600Count} | ` +
                `Random=${this._delayRandCount}`,
            `@CallDelayByFrame(15): ${this._delayFrameCount} 次`,
            `最近结果: ${this._lastSummary}`
        ].join("\n");
    }
}
