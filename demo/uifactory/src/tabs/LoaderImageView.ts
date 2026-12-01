import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;
import GLoader = fgui.GLoader;
import GButton = fgui.GButton;

/**
 * 3. 装载器与填充对齐工作台交互控制器 (fgui.GLoader Full Spec)
 */
@UIBindView("res/layout/loaderImagePanel.json")
export class LoaderImageView extends GComponent {

    private static readonly H_MAP: ReadonlyArray<string> = ["left", "center", "right"];
    private static readonly V_MAP: ReadonlyArray<string> = ["top", "middle", "bottom"];

    @Fgui("loaderNone")
    private loaderNone!: GLoader;
    @Fgui("loaderScale")
    private loaderScale!: GLoader;
    @Fgui("loaderScaleFree")
    private loaderScaleFree!: GLoader;
    @Fgui("loaderMatchH")
    private loaderMatchH!: GLoader;
    @Fgui("loaderMatchW")
    private loaderMatchW!: GLoader;
    @Fgui("loaderTintSample")
    private loaderTintSample!: GLoader;
    @Fgui("noBorderClipBox.innerLoader")
    private noBorderInnerLoader!: GLoader;

    @Fgui("loaderShrinkTest")
    private loaderShrinkTest!: GLoader;
    @Fgui("btnToggleShrink")
    private btnToggleShrink!: GButton;
    @Fgui("txtLoaderStatus")
    private txtLoaderStatus!: GTextField;

    @Fgui("alignCtrl")
    private alignCtrl!: fgui.Controller;
    @Fgui("loaderAlignTarget")
    private loaderAlignTarget!: GLoader;
    @Fgui("txtAlignCurrent")
    private txtAlignCurrent!: GTextField;

    private _iconIdx: number = 1;

    protected override onConstruct(): void {
        super.onConstruct();
        if (this.alignCtrl) {
            this.alignCtrl.selectedIndex = 4;
            this.syncAlignment();
        }
        this.syncStatus();
    }

    private syncStatus(): void {
        if (!this.txtLoaderStatus) return;
        const shrinkOn = this.btnToggleShrink ? this.btnToggleShrink.selected : true;
        this.txtLoaderStatus.text = `当前资源: item_${this._iconIdx}.png\nshrinkOnly: ${shrinkOn} (${shrinkOn ? "小图保持原始锐利不放大" : "强制等比放大至铺满容器"})`;
    }

    @ClickOn("btnSwapIcon")
    protected onSwapIconClick(): void {
        this._iconIdx = (this._iconIdx % 8) + 1;
        const url = `res/symbols/item_${this._iconIdx}.png`;
        const loaders = [
            this.loaderNone,
            this.loaderScale,
            this.loaderScaleFree,
            this.loaderMatchH,
            this.loaderMatchW,
            this.loaderTintSample,
            this.noBorderInnerLoader
        ];
        for (let i = 0; i < loaders.length; i++) {
            if (loaders[i]) loaders[i].url = url;
        }
        this.syncStatus();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnToggleShrink")
    protected onToggleShrinkChanged(): void {
        if (this.loaderShrinkTest && this.btnToggleShrink) {
            this.loaderShrinkTest.shrinkOnly = this.btnToggleShrink.selected;
        }
        this.syncStatus();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "alignCtrl")
    protected syncAlignment(): void {
        if (!this.alignCtrl || !this.loaderAlignTarget) return;
        const idx = this.alignCtrl.selectedIndex;
        const h = LoaderImageView.H_MAP[idx % 3] ?? "center";
        const v = LoaderImageView.V_MAP[Math.floor(idx / 3)] ?? "middle";
        this.loaderAlignTarget.align = h;
        this.loaderAlignTarget.verticalAlign = v;
        if (this.txtAlignCurrent) {
            this.txtAlignCurrent.text = `当前对齐: align="${h}" | valign="${v}"`;
        }
    }
}
