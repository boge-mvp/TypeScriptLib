import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;
import GLoader = fgui.GLoader;
import GButton = fgui.GButton;

/**
 * 3. 装载器与填充对齐工作台交互控制器 (fgui.GLoader Full Spec)
 */
export class LoaderImageView extends GComponent {

    private _iconIdx: number = 1;

    protected override onConstruct(): void {
        super.onConstruct();

        const loaderNames = ["loaderNone", "loaderScale", "loaderScaleFree", "loaderMatchH", "loaderMatchW", "loaderTintSample"];
        const loaders: GLoader[] = [];
        for (let i = 0; i < loaderNames.length; i++) {
            const node = this.getChild(loaderNames[i]);
            if (node instanceof GLoader) {
                loaders.push(node);
            }
        }

        const noBorderWrap = this.getChild("noBorderClipBox") as Nullable<GComponent>;
        const noBorderLoader = noBorderWrap ? (noBorderWrap.getChild("innerLoader") as Nullable<GLoader>) : null;
        if (noBorderLoader) {
            loaders.push(noBorderLoader);
        }

        const shrinkLoader = this.getChild("loaderShrinkTest") as Nullable<GLoader>;
        const btnToggleShrink = this.getChild("btnToggleShrink") as Nullable<GButton>;
        const loaderStatus = this.getChild("txtLoaderStatus") as Nullable<GTextField>;

        const syncStatus = (): void => {
            if (!loaderStatus) return;
            const shrinkOn = btnToggleShrink ? btnToggleShrink.selected : true;
            loaderStatus.text = `当前资源: item_${this._iconIdx}.png\nshrinkOnly: ${shrinkOn} (${shrinkOn ? "小图保持原始锐利不放大" : "强制等比放大至铺满容器"})`;
        };

        const btnSwap = this.getChild("btnSwapIcon") as Nullable<GButton>;
        btnSwap?.onClick(this, () => {
            this._iconIdx = (this._iconIdx % 8) + 1;
            const url = `res/symbols/item_${this._iconIdx}.png`;
            for (let i = 0; i < loaders.length; i++) {
                loaders[i].url = url;
            }
            syncStatus();
        });

        btnToggleShrink?.on(fgui.Events.STATE_CHANGED, this, () => {
            if (shrinkLoader) {
                shrinkLoader.shrinkOnly = btnToggleShrink.selected;
            }
            syncStatus();
        });

        // 3.2 9 宫方位对齐矩阵联动
        const alignCtrl = this.getController("alignCtrl");
        const alignLoader = this.getChild("loaderAlignTarget") as Nullable<GLoader>;
        const alignReadout = this.getChild("txtAlignCurrent") as Nullable<GTextField>;
        const hMap: ReadonlyArray<string> = ["left", "center", "right"];
        const vMap: ReadonlyArray<string> = ["top", "middle", "bottom"];

        const syncAlignment = (): void => {
            if (!alignCtrl || !alignLoader) return;
            const idx = alignCtrl.selectedIndex;
            const h = hMap[idx % 3] ?? "center";
            const v = vMap[Math.floor(idx / 3)] ?? "middle";
            alignLoader.align = h;
            alignLoader.verticalAlign = v;
            if (alignReadout) {
                alignReadout.text = `当前对齐: align="${h}" | valign="${v}"`;
            }
        };

        if (alignCtrl) {
            alignCtrl.selectedIndex = 4;
            alignCtrl.on(fgui.Events.STATE_CHANGED, this, syncAlignment);
            syncAlignment();
        }
        syncStatus();
    }
}
