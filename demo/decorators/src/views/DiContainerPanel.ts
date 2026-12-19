import App = tsCore.App;
import View = tsCore.View;

import { KeyedCacheService } from "../services/KeyedCacheService";
import {
    ManualWidgetService
} from "../services/ManualWidgetService";
import {
    SingletonCounterService
} from "../services/SingletonCounterService";

/**
 * Tab 5：@Component 与 @Resource 依赖注入及容器生命周期面板
 */
@UIBindView("res/layout/diContainerPanel.json")
export class DiContainerPanel extends View {

    @Resource
    private singletonCounterService!: SingletonCounterService;

    @Resource("SingletonCounterService")
    private singletonUpper?: SingletonCounterService;

    @Resource("singletonCounterService")
    private singletonLower?: SingletonCounterService;

    @Resource("customKeyService")
    private keyedOk!: KeyedCacheService;

    @Resource("CustomKeyService")
    private keyedWrong?: KeyedCacheService;

    @Fgui("diStatusText")
    private diStatusText!: fgui.GTextField;

    private _lastSerialNo: number = 0;

    protected override onConstruct(): void {
        super.onConstruct();
    }

    @ClickOn("btnVerifyDi")
    protected onVerifyDiClick(): void {
        const s0 = this.singletonCounterService;
        const s1 = this.singletonUpper;
        const s2 = this.singletonLower;
        const byCls = getBean(SingletonCounterService);
        const byLow = getBean<SingletonCounterService>(
            "singletonCounterService"
        );
        const sameInst = Boolean(
            s0 && s0 === s1 && s0 === s2 &&
            s0 === byCls && s0 === byLow
        );
        const visits = s0 ? s0.incVisit() : 0;
        const instId = s0 ? s0.instanceId : -1;

        const keyHit = Boolean(this.keyedOk && this.keyedOk.serviceTag);
        const wrongUndef = this.keyedWrong === undefined;
        const passed = sameInst && keyHit && wrongUndef;
        const tag = this.keyedOk?.serviceTag ?? "null";

        if (this.diStatusText) {
            this.diStatusText.text = [
                "[1] @Component 默认单例与双 key 注入校验",
                `- @Resource 无参 === Upper === lower: ${sameInst}`,
                `- Singleton 实例 id=${instId}, visits=${visits}`,
                "",
                "[2] keyIgnoreCase: false 精准 key 校验",
                `- @Resource("customKeyService") 命中: ${keyHit}`,
                `  tag: ${tag}`,
                `- @Resource("CustomKeyService") === undefined: ` +
                    `${wrongUndef}`,
                "",
                `结论: ${passed ? "PASS 全部断言通过" : "FAIL"}`
            ].join("\n");
        }

        const msg = `DI=${passed} | same=${sameInst}` +
            ` | key=${keyHit} | wrongUndef=${wrongUndef}`;
        App.inst.sendAction(
            "DEMO_LOG",
            "@Resource",
            msg,
            passed ? "ok" : "warn"
        );
    }

    @ClickOn("btnSpawnManual")
    protected onSpawnManualClick(): void {
        const widget = new ManualWidgetService();
        const serialInc = widget.serialNo > this._lastSerialNo;
        this._lastSerialNo = widget.serialNo;

        const inPool = App.inst.hasBean("ManualWidgetService") ||
            App.inst.hasBean("manualWidgetService");
        const notInPool = !inPool;

        const ping = `ping-${widget.serialNo}`;
        App.inst.sendAction("DEMO_MANUAL_PING", ping);
        const aliveOk = widget.lastPingPayload === ping;

        widget.dispose();
        App.inst.sendAction("DEMO_MANUAL_PING", "after-dispose");
        const disposedOk = widget.disposed &&
            widget.lastPingPayload === ping;

        const passed = serialInc && notInPool &&
            aliveOk && disposedOk;

        if (this.diStatusText) {
            this.diStatusText.text = [
                "[3] @Component(false) 非入池代理生命周期校验",
                `- 新建实例 serialNo=#${widget.serialNo}` +
                    ` (递增: ${serialInc})`,
                `- hasBean("ManualWidgetService")===false: ` +
                    `${notInPool}`,
                `- 存活期 sendAction 命中 @Actions: ${aliveOk}` +
                    ` (${widget.lastPingPayload})`,
                `- dispose() 后自动注销 @Actions: ${disposedOk}` +
                    ` (忽略 "after-dispose")`,
                "",
                `结论: ${passed ? "PASS 生命周期闭环" : "FAIL"}`
            ].join("\n");
        }

        const msg = `Manual#${widget.serialNo} | notInPool=` +
            `${notInPool} | alive=${aliveOk} | off=${disposedOk}`;
        App.inst.sendAction(
            "DEMO_LOG",
            "@Component(false)",
            msg,
            passed ? "ok" : "warn"
        );
    }
}
