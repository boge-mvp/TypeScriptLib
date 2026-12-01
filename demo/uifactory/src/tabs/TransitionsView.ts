import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;

/**
 * Tab 2: 声明式 Transition 动效与缓动定制检视面板
 *
 * 遵循官方规范：继承 fgui.GComponent，通过 `@UIBindView` + `@Fgui` + `@EventOn` / `@ClickOn` 自闭环完成所有逻辑绑定。
 */
@UIBindView("res/layout/transitionsPanel.json")
export class TransitionsView extends GComponent {

    @Fgui("transLog")
    private transLog!: GTextField;
    @Fgui("slideCardContainer.transPageCtrl")
    private pageCtrl!: fgui.Controller;

    @Fgui("easeCtrl")
    private easeCtrl!: fgui.Controller;
    @Fgui("actionCtrl")
    private actionCtrl!: fgui.Controller;
    @Fgui("durationCtrl")
    private durationCtrl!: fgui.Controller;

    private appendLog(msg: string): void {
        if (!this.transLog) return;
        const t = new Date().toLocaleTimeString();
        const prev = this.transLog.text || "";
        this.transLog.text = `[${t}] ${msg}\n` + prev.slice(0, 800);
    }

    @EventOn(fgui.Events.STATE_CHANGED, "easeCtrl")
    protected onEaseCtrlChanged(): void {
        if (!this.easeCtrl) return;
        const easeMap = fgui.EaseType as unknown as Record<string, number>;
        this.appendLog(`[Radio驱动] 缓动曲线选中: ${this.easeCtrl.selectedPage} (EaseType=${easeMap[this.easeCtrl.selectedPage]})`);
    }

    @EventOn(fgui.Events.STATE_CHANGED, "actionCtrl")
    protected onActionCtrlChanged(): void {
        if (!this.actionCtrl) return;
        this.appendLog(`[Radio驱动] 动效动作选中: ${this.actionCtrl.selectedPage}`);
    }

    @EventOn(fgui.Events.STATE_CHANGED, "durationCtrl")
    protected onDurationCtrlChanged(): void {
        if (!this.durationCtrl) return;
        this.appendLog(`[Radio驱动] 动效时长选中: ${this.durationCtrl.selectedPage}`);
    }

    @EventOn(fgui.Events.STATE_CHANGED, "slideCardContainer.transPageCtrl")
    protected onPageCtrlChanged(): void {
        if (!this.pageCtrl) return;
        this.appendLog(`[动效切页] 卡片状态迁移至: ${this.pageCtrl.selectedPage}，FGUI 原生触发挂载的 Transition！`);
    }

    @ClickOn("btnPlayCustom")
    protected onPlayCustomClick(): void {
        const act = this.actionCtrl?.selectedPage || "scale";
        const dur = Number(this.durationCtrl?.selectedPage || "0.5") || 0.5;
        const easeName = this.easeCtrl?.selectedPage || "QuadOut";
        const trans = this.getTransition(`trans_${act}`);
        if (trans) {
            trans.stop(true);
            trans.timeScale = 0.5 / dur;
            const easeEnum = (fgui.EaseType as unknown as Record<string, number>)[easeName];
            const items = trans["_items"] as Array<{ tweenConfig?: { easeType: number } }> | undefined;
            if (items && easeEnum !== undefined) {
                for (const item of items) {
                    if (item.tweenConfig) item.tweenConfig.easeType = easeEnum;
                }
            }
            trans.play();
            this.appendLog(`[动效触发] 播放 trans_${act} | 缓动=${easeName} | 时长=${dur}s`);
        } else {
            this.appendLog(`[动效警告] 未找到 trans_${act}`);
        }
    }

    @ClickOn("btnTriggerPageTrans")
    protected onTriggerPageTransClick(): void {
        if (!this.pageCtrl) return;
        const nextIdx = (this.pageCtrl.selectedIndex + 1) % this.pageCtrl.pageCount;
        this.pageCtrl.selectedIndex = nextIdx;
    }
}
