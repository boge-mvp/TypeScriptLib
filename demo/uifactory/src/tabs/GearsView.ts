import GComponent = fgui.GComponent;
import GGraph = fgui.GGraph;
import GTextField = fgui.GTextField;

/**
 * Tab 1: 10 大 Gears 状态机与齿轮矩阵检视面板
 *
 * 遵循官方规范：继承 fgui.GComponent，通过 `@UIBindView` + `@Fgui` + `@EventOn` / `@ClickOn` 自闭环完成所有逻辑绑定。
 */
@UIBindView("res/layout/gearsPanel.json")
export class GearsView extends GComponent {

    @Fgui("gearCtrl")
    private gearCtrl!: fgui.Controller;
    @Fgui("condCtrl")
    private condCtrl!: fgui.Controller;
    @Fgui("lookCtrl")
    private lookCtrl!: fgui.Controller;
    @Fgui("scaleCtrl")
    private scaleCtrl!: fgui.Controller;
    @Fgui("colorCtrl")
    private colorCtrl!: fgui.Controller;

    @Fgui("badgeBg")
    private badgeBg!: GGraph;
    @Fgui("inspectorLog")
    private inspectorLog!: GTextField;
    @Fgui("condTip")
    private condTip!: GTextField;

    protected override onConstruct(): void {
        super.onConstruct();
        this.updateCondTip();
    }

    private updateCondTip(): void {
        if (this.condTip && this.gearCtrl && this.condCtrl) {
            const isAMet = this.gearCtrl.selectedPage === "stateB";
            const isBMet = this.condCtrl.selectedPage === "c2";
            this.condTip.text = `A=${this.gearCtrl.selectedPage}${isAMet ? "✅" : "❌"} B=${this.condCtrl.selectedPage}${isBMet ? "✅" : "❌"}\n门控: ${isAMet || isBMet ? "显现 ✅" : "隐藏 ❌"}`;
        }
    }

    @EventOn(fgui.Events.STATE_CHANGED, "gearCtrl")
    protected onGearCtrlChanged(): void {
        this.updateCondTip();
        if (this.inspectorLog && this.gearCtrl) {
            this.inspectorLog.text = `[官方控制器驱动] 条件 A 迁移至: ${this.gearCtrl.selectedPage}，左侧10大Gears图元原生自适应！`;
        }
    }

    @EventOn(fgui.Events.STATE_CHANGED, "condCtrl")
    protected onCondCtrlChanged(): void {
        this.updateCondTip();
        if (this.inspectorLog && this.condCtrl) {
            this.inspectorLog.text = `[官方控制器驱动] 条件 B 迁移至: ${this.condCtrl.selectedPage}，双条件门控原生求值！`;
        }
    }

    @EventOn(fgui.Events.STATE_CHANGED, "lookCtrl")
    protected onLookCtrlChanged(): void {
        if (this.inspectorLog && this.lookCtrl && this.badgeBg) {
            this.inspectorLog.text = `[官方GearLook纯配置驱动] lookCtrl 切至: ${this.lookCtrl.selectedPage} -> 置灰=${this.badgeBg.grayed}, 触控=${this.badgeBg.touchable}, 旋转=${this.badgeBg.rotation}°, 透明度=${this.badgeBg.alpha}`;
        }
    }

    @EventOn(fgui.Events.STATE_CHANGED, "scaleCtrl")
    protected onScaleCtrlChanged(): void {
        if (this.inspectorLog && this.scaleCtrl) {
            this.inspectorLog.text = `[官方GearSize驱动] scaleCtrl 切至: ${this.scaleCtrl.selectedPage}，FGUI 原生等比缩放目标元件！`;
        }
    }

    @EventOn(fgui.Events.STATE_CHANGED, "colorCtrl")
    protected onColorCtrlChanged(): void {
        if (this.inspectorLog && this.colorCtrl) {
            this.inspectorLog.text = `[官方GearColor驱动] colorCtrl 切至: ${this.colorCtrl.selectedPage}，矢量填充色平滑迁移！`;
        }
    }

    @ClickOn("badgeBg")
    protected onBadgeBgClick(): void {
        if (this.inspectorLog && this.badgeBg) {
            this.inspectorLog.text = `[触控命中验证] 🎯 成功点击了测试徽章目标！(当前 touchable=${this.badgeBg.touchable})`;
        }
    }
}
