import GComponent = fgui.GComponent;
import GButton = fgui.GButton;
import IPanelConfig = tsCore.IPanelConfig;
import IFlexBoxConfig = tsCore.IFlexBoxConfig;
import UIFactory = tsCore.UIFactory;
import View = tsCore.View;

/**
 * Tab 5: Flexbox 弹性排版与自适应流式折行检视面板
 *
 * 遵循官方规范：继承 tsCore.View，通过 `@UIBindView` + `@Fgui` + `@ClickOn` 自闭环完成所有逻辑绑定。
 */
@UIBindView("res/layout/flexboxWorkbench.json")
export class FlexboxWorkbench extends View {

    private static readonly JUSTIFY_LIST: ("flex-start" | "center" | "flex-end" | "space-between" | "space-around")[] = [
        "flex-start", "center", "flex-end", "space-between", "space-around"
    ];
    private static readonly ALIGN_LIST: ("flex-start" | "center" | "flex-end")[] = ["center", "flex-start", "flex-end"];
    private static readonly GAP_LIST = [12, 16, 24, 8];

    @Fgui("controlToolbar")
    private controlToolbar!: GComponent;
    @Fgui("flexPreviewBox")
    private _flexPreviewBox!: GComponent;

    @Fgui("controlToolbar.btnToggleWrap")
    private btnToggleWrap!: GButton;
    @Fgui("controlToolbar.btnJustify")
    private btnJustify!: GButton;
    @Fgui("controlToolbar.btnAlign")
    private btnAlign!: GButton;
    @Fgui("controlToolbar.btnGap")
    private btnGap!: GButton;

    private _dynamicFlex!: GComponent;
    private _baseFlexConfig!: IFlexBoxConfig;
    private _subButtons: GButton[] = [];
    private _justifyIdx: number = 0;
    private _alignIdx: number = 0;
    private _gapIdx: number = 0;

    private _flexState = {
        flexWrap: true,
        justifyContent: "flex-start" as "flex-start" | "center" | "flex-end" | "space-between" | "space-around",
        alignItems: "center" as "flex-start" | "center" | "flex-end",
        gap: 12
    };

    protected override onConstruct(): void {
        super.onConstruct();

        if (!this.controlToolbar || !this._flexPreviewBox) {
            console.warn("[FlexboxWorkbench] 未找到 controlToolbar 或 flexPreviewBox 容器！");
            return;
        }

        this._dynamicFlex = this._flexPreviewBox.getChild("dynamicFlex") as GComponent;

        // 1. 精确定位 dynamicFlex 的原始配置结构模板（源自独立子布局 flexPreviewBox.json）
        const previewBoxConf = UIFactory.getConfig<IPanelConfig>("res/layout/flexPreviewBox.json");
        if (previewBoxConf && previewBoxConf.elements) {
            const found = previewBoxConf.elements.find(e => e.name === "dynamicFlex") as IFlexBoxConfig;
            if (found) {
                this._baseFlexConfig = found;
            }
        }

        this._subButtons = [this.btnJustify, this.btnAlign, this.btnGap].filter(Boolean);
        this._updateSubButtonsState(!this._flexState.flexWrap);
    }

    @ClickOn("controlToolbar.btnToggleWrap")
    protected onToggleWrapClick(): void {
        if (!this.btnToggleWrap) return;
        this._flexState.flexWrap = this.btnToggleWrap.selected;
        this._updateSubButtonsState(!this._flexState.flexWrap);
        this._reapplyFlexLayout();
    }

    @ClickOn("controlToolbar.btnJustify")
    protected onJustifyClick(): void {
        if (this._flexState.flexWrap || !this.btnJustify) return;
        this._justifyIdx = (this._justifyIdx + 1) % FlexboxWorkbench.JUSTIFY_LIST.length;
        this._flexState.justifyContent = FlexboxWorkbench.JUSTIFY_LIST[this._justifyIdx];
        this.btnJustify.title = `主轴: ${this._flexState.justifyContent}`;
        this._reapplyFlexLayout();
    }

    @ClickOn("controlToolbar.btnAlign")
    protected onAlignClick(): void {
        if (this._flexState.flexWrap || !this.btnAlign) return;
        this._alignIdx = (this._alignIdx + 1) % FlexboxWorkbench.ALIGN_LIST.length;
        this._flexState.alignItems = FlexboxWorkbench.ALIGN_LIST[this._alignIdx];
        this.btnAlign.title = `交叉轴: ${this._flexState.alignItems}`;
        this._reapplyFlexLayout();
    }

    @ClickOn("controlToolbar.btnGap")
    protected onGapClick(): void {
        if (this._flexState.flexWrap || !this.btnGap) return;
        this._gapIdx = (this._gapIdx + 1) % FlexboxWorkbench.GAP_LIST.length;
        this._flexState.gap = FlexboxWorkbench.GAP_LIST[this._gapIdx];
        this.btnGap.title = `间距: ${this._flexState.gap}px`;
        this._reapplyFlexLayout();
    }

    private _updateSubButtonsState(enabled: boolean): void {
        for (const btn of this._subButtons) {
            btn.touchable = enabled;
            btn.grayed = !enabled;
            btn.alpha = enabled ? 1.0 : 0.45;
        }
    }

    private _reapplyFlexLayout(): void {
        if (!this._baseFlexConfig || !this._dynamicFlex) return;

        const dynamicConfig: IFlexBoxConfig = {
            ...this._baseFlexConfig,
            flexWrap: this._flexState.flexWrap,
            justifyContent: this._flexState.flexWrap ? "flex-start" : this._flexState.justifyContent,
            alignItems: this._flexState.flexWrap ? "center" : this._flexState.alignItems,
            gap: this._flexState.flexWrap ? 12 : this._flexState.gap,
            elements: this._flexState.flexWrap
                ? this._baseFlexConfig.elements
                : (this._baseFlexConfig.elements || []).slice(0, 4)
        };

        const oldX = this._dynamicFlex.x;
        const oldY = this._dynamicFlex.y;
        this._dynamicFlex.removeFromParent();
        this._dynamicFlex.dispose();

        this._dynamicFlex = UIFactory.createFlexBox(dynamicConfig, this._flexPreviewBox.width - 32, this._flexPreviewBox.height - 32);
        this._dynamicFlex.x = oldX;
        this._dynamicFlex.y = oldY;
        this._flexPreviewBox.addChild(this._dynamicFlex);
    }
}
