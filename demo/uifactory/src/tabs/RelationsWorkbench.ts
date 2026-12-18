import View = tsCore.View;
import GComponent = fgui.GComponent;
import GButton = fgui.GButton;
import GTextField = fgui.GTextField;

/**
 * Tab 5: 官方 25 项全系 Relations 关联系统检视面板
 *
 * 遵循官方规范：继承 tsCore.View，通过 `@UIBindView` + `@Fgui` + `@ClickOn` / `@EventOn` 自闭环完成所有逻辑绑定。
 */
@UIBindView("res/layout/relationsWorkbench.json")
export class RelationsWorkbench extends View {

    @Fgui("sandboxStage")
    private _sandboxStage!: GComponent;
    @Fgui("sandboxStage.targetBox")
    private _targetBox!: GComponent;
    @Fgui("sandboxStage.followerBox")
    private _followerBox!: GComponent;
    @Fgui("sandboxStage.ghostBox")
    private _ghostBox!: GComponent;
    @Fgui("sandboxStage.targetBox.handlesGroup")
    private _handlesGroup!: fgui.GGroup;
    @Fgui("sandboxStage.targetBox.targetLabel")
    private _targetLabel!: GTextField;
    @Fgui("sandboxStage.followerBox.followerLabel")
    private _followerLabel!: GTextField;
    @Fgui("fguiInspectorBox")
    private _fguiInspectorBox!: GComponent;
    @Fgui("telemetryText")
    private _telemetryText!: GTextField;
    @Fgui("configPreviewText")
    private _configPreviewText!: GTextField;
    @Fgui("layoutModeRow.modeCtrl")
    private _modeCtrl!: fgui.Controller;
    @Fgui("layoutModeRow.btnTogglePivot")
    private _btnTogglePivot!: GButton;

    private _relButtons: Record<string, GButton> = {};
    private _pctButtons: Record<string, GButton> = {};
    private _activeRelations: Map<string, boolean> = new Map();

    private static readonly INITIAL_TARGET_BASELINE = { x: 70, y: 70, width: 160, height: 100 };
    private static readonly INITIAL_FOLLOWER_BASELINE = { x: 250, y: 85, width: 120, height: 60 };

    private static readonly ALL_RELATIONS: Array<{ type: string; label: string; desc: string }> = [
        { type: "Left_Left", label: "左", desc: "跟随目标的左边缘位移" },
        { type: "Left_Center", label: "中", desc: "跟随目标的水平中心位移" },
        { type: "Left_Right", label: "右", desc: "跟随目标的右边缘位移" },
        { type: "Center_Center", label: "中", desc: "与目标水平中心对称保持" },
        { type: "Right_Left", label: "左", desc: "右边缘跟随目标左边缘" },
        { type: "Right_Center", label: "中", desc: "右边缘跟随目标中心" },
        { type: "Right_Right", label: "右", desc: "右边缘跟随目标右边缘" },
        { type: "Top_Top", label: "顶", desc: "跟随目标的顶边缘位移" },
        { type: "Top_Middle", label: "中", desc: "跟随目标的垂直中心位移" },
        { type: "Top_Bottom", label: "底", desc: "跟随目标的底边缘位移" },
        { type: "Middle_Middle", label: "中", desc: "与目标垂直中心对称保持" },
        { type: "Bottom_Top", label: "顶", desc: "底边缘跟随目标顶边缘" },
        { type: "Bottom_Middle", label: "中", desc: "底边缘跟随目标中心" },
        { type: "Bottom_Bottom", label: "底", desc: "底边缘跟随目标底边缘" },
        { type: "Width", label: "宽", desc: "宽度随目标宽度等量/等比变化" },
        { type: "Height", label: "高", desc: "高度随目标高度等量/等比变化" },
        { type: "Size", label: "宽+高(Size)", desc: "宽高同时随目标等量/等比变化" },
        { type: "LeftExt_Left", label: "左", desc: "左边缘随目标左边缘而延展宽度(右边缘不动)" },
        { type: "LeftExt_Right", label: "右", desc: "左边缘随目标右边缘而延展宽度(右边缘不动)" },
        { type: "RightExt_Left", label: "左", desc: "右边缘随目标左边缘而延展宽度(左边缘不动)" },
        { type: "RightExt_Right", label: "右", desc: "右边缘随目标右边缘而延展宽度(左边缘不动)" },
        { type: "TopExt_Top", label: "顶", desc: "顶边缘随目标顶边缘而延展高度(底边缘不动)" },
        { type: "TopExt_Bottom", label: "底", desc: "顶边缘随目标底边缘而延展高度(底边缘不动)" },
        { type: "BottomExt_Top", label: "顶", desc: "底边缘随目标顶边缘而延展高度(顶边缘不动)" },
        { type: "BottomExt_Bottom", label: "底", desc: "底边缘随目标底边缘而延展高度(顶边缘不动)" }
    ];

    private static readonly HANDLE_KEYS = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
    private static readonly CURSOR_MAP: Record<string, string> = {
        nw: "nwse-resize", se: "nwse-resize",
        ne: "nesw-resize", sw: "nesw-resize",
        n: "ns-resize", s: "ns-resize",
        w: "ew-resize", e: "ew-resize"
    };

    protected override onConstruct(): void {
        super.onConstruct();
        if (!this._sandboxStage) return;

        if (this._fguiInspectorBox) {
            for (const meta of RelationsWorkbench.ALL_RELATIONS) {
                const relBtn = this._fguiInspectorBox.getChild(`relBtn_${meta.type}`) as GButton;
                const pctBtn = this._fguiInspectorBox.getChild(`pctBtn_${meta.type}`) as GButton;
                if (!relBtn || !pctBtn) continue;

                this._relButtons[meta.type] = relBtn;
                this._pctButtons[meta.type] = pctBtn;

                relBtn.on(fgui.Events.STATE_CHANGED, this, () => {
                    if (relBtn.selected) {
                        this._activeRelations.set(meta.type, pctBtn.selected);
                    } else {
                        this._activeRelations.delete(meta.type);
                    }
                    this._rebuildRelationsFromCurrentBaseline();
                });

                pctBtn.on(fgui.Events.STATE_CHANGED, this, () => {
                    if (pctBtn.selected && !relBtn.selected) {
                        relBtn.selected = true;
                    }
                    if (relBtn.selected) {
                        this._activeRelations.set(meta.type, pctBtn.selected);
                        this._rebuildRelationsFromCurrentBaseline();
                    }
                });
            }
        }

        this._targetBox.draggable = true;
        this._updateTargetDragBounds();
        this._setupHandleScaling();
        this._applyPreset([
            { type: "Left_Right", percent: false },
            { type: "Middle_Middle", percent: false }
        ]);
    }

    @ClickOn("presetRow1.btnPresetFollowRight")
    protected onPresetFollowRightClick(): void {
        this._applyPreset([
            { type: "Left_Right", percent: false },
            { type: "Middle_Middle", percent: false }
        ]);
    }

    @ClickOn("presetRow1.btnPresetSize")
    protected onPresetSizeClick(): void {
        this._applyPreset([
            { type: "Width", percent: false },
            { type: "Height", percent: false }
        ]);
    }

    @ClickOn("presetRow1.btnPresetCenter")
    protected onPresetCenterClick(): void {
        this._applyPreset([
            { type: "Center_Center", percent: false },
            { type: "Middle_Middle", percent: false }
        ]);
    }

    @ClickOn("presetRow1.btnPresetExtH")
    protected onPresetExtHClick(): void {
        this._applyPreset([
            { type: "LeftExt_Left", percent: false },
            { type: "RightExt_Right", percent: false }
        ]);
    }

    @ClickOn("presetRow1.btnPresetExtV")
    protected onPresetExtVClick(): void {
        this._applyPreset([
            { type: "TopExt_Top", percent: false },
            { type: "BottomExt_Bottom", percent: false }
        ]);
    }

    @ClickOn("presetRow1.btnClearRelations")
    protected onClearRelationsClick(): void {
        this._clearAllRelations();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "layoutModeRow.modeCtrl")
    protected onLayoutModeChanged(): void {
        if (this._modeCtrl) {
            this._applyLayoutMode(this._modeCtrl.selectedPage);
        }
    }

    @EventOn(fgui.Events.STATE_CHANGED, "layoutModeRow.btnTogglePivot")
    protected onTogglePivotChanged(): void {
        if (!this._btnTogglePivot || !this._targetBox) return;
        const useCenter = this._btnTogglePivot.selected;
        this._targetBox.setPivot(useCenter ? 0.5 : 0, useCenter ? 0.5 : 0);
        this._updateTelemetryAndLabels();
    }

    @EventOn(fgui.Events.DRAG_START, "sandboxStage.targetBox")
    protected _updateTargetDragBounds(): void {
        if (!this._targetBox || !this._sandboxStage) return;
        this._targetBox.dragBounds = this._sandboxStage.localToGlobalRect(
            10, 10, this._sandboxStage.width - 20, this._sandboxStage.height - 20
        );
    }

    @EventOn(Laya.Event.MOUSE_DOWN, "sandboxStage.targetBox")
    protected onTargetMouseDown(): void {
        if (this._handlesGroup) this._handlesGroup.visible = true;
    }

    @EventOn(Laya.Event.MOUSE_DOWN, "sandboxStage")
    protected onSandboxStageMouseDown(evt: Laya.Event): void {
        if (evt.target === this._sandboxStage.displayObject && this._handlesGroup) {
            this._handlesGroup.visible = false;
        }
    }

    @EventOn(fgui.Events.DRAG_MOVE, "sandboxStage.targetBox")
    @EventOn(fgui.Events.DRAG_END, "sandboxStage.targetBox")
    protected onTargetDragUpdated(): void {
        this._updateTelemetryAndLabels();
    }

    private _applyLayoutMode(mode: string): void {
        const tb = RelationsWorkbench.INITIAL_TARGET_BASELINE;
        this._targetBox.setXY(tb.x, tb.y);
        this._targetBox.setSize(tb.width, tb.height);
        this._followerBox.relations.clearAll();
        if (mode === "inside") {
            this._targetBox.setSize(260, 180);
            this._followerBox.setXY(tb.x + 20, tb.y + 20);
            this._followerBox.setSize(120, 60);
        } else if (mode === "bottom") {
            this._followerBox.setXY(tb.x + 20, tb.y + tb.height + 24);
            this._followerBox.setSize(120, 60);
        } else {
            const fb = RelationsWorkbench.INITIAL_FOLLOWER_BASELINE;
            this._followerBox.setXY(fb.x, fb.y);
            this._followerBox.setSize(fb.width, fb.height);
        }
        this._rebuildRelationsFromCurrentBaseline();
    }

    private _applyPreset(rels: { type: string; percent: boolean }[]): void {
        this._clearAllRelations(false);
        for (const r of rels) {
            this._activeRelations.set(r.type, r.percent);
            const rBtn = this._relButtons[r.type];
            const pBtn = this._pctButtons[r.type];
            if (rBtn) rBtn.selected = true;
            if (pBtn) pBtn.selected = r.percent;
        }
        this._rebuildRelationsFromCurrentBaseline();
    }

    private _clearAllRelations(updateUI: boolean = true): void {
        this._activeRelations.clear();
        this._followerBox.relations.clearAll();

        if (updateUI) {
            for (const meta of RelationsWorkbench.ALL_RELATIONS) {
                const rBtn = this._relButtons[meta.type];
                const pBtn = this._pctButtons[meta.type];
                if (rBtn) rBtn.selected = false;
                if (pBtn) pBtn.selected = false;
            }
            this._rebuildRelationsFromCurrentBaseline();
        }
    }

    private _rebuildRelationsFromCurrentBaseline(): void {
        this._followerBox.relations.clearAll();

        for (const [relType, usePercent] of this._activeRelations.entries()) {
            const relKey = relType as keyof typeof fgui.RelationType;
            const fguiRelType = fgui.RelationType[relKey];
            if (fguiRelType !== undefined) {
                this._followerBox.addRelation(this._targetBox, fguiRelType, usePercent);
            }
        }

        this._updateTelemetryAndLabels();
    }

    private _updateTelemetryAndLabels(): void {
        const tx = Math.round(this._targetBox.x);
        const ty = Math.round(this._targetBox.y);
        const tw = Math.round(this._targetBox.width);
        const th = Math.round(this._targetBox.height);

        const fx = Math.round(this._followerBox.x);
        const fy = Math.round(this._followerBox.y);
        const fw = Math.round(this._followerBox.width);
        const fh = Math.round(this._followerBox.height);

        if (this._targetLabel) {
            this._targetLabel.text = `🎯 目标组件 Target\n(${tx}, ${ty}) | ${tw} × ${th}`;
        }
        if (this._followerLabel) {
            this._followerLabel.text = `🔗 跟随者 Follower\n(${fx}, ${fy}) | ${fw} × ${fh}`;
        }

        if (this._telemetryText) {
            this._telemetryText.text = `Target: [x=${tx}, y=${ty}, w=${tw}, h=${th}] | Follower: [x=${fx}, y=${fy}, w=${fw}, h=${fh}] | 激活关联数: ${this._activeRelations.size}`;
        }

        if (this._configPreviewText) {
            const relArray: Array<{ target: string; type: string; usePercent?: boolean }> = [];
            for (const [t, p] of this._activeRelations.entries()) {
                const item: { target: string; type: string; usePercent?: boolean } = { target: "targetBox", type: t };
                if (p) item.usePercent = true;
                relArray.push(item);
            }
            this._configPreviewText.text = JSON.stringify({ relations: relArray }, null, 2);
        }
    }

    private _setupHandleScaling(): void {
        for (const dir of RelationsWorkbench.HANDLE_KEYS) {
            const handle = this._targetBox.getChild(`handle_${dir}`);
            if (!handle) continue;

            handle.on(Laya.Event.MOUSE_OVER, this, () => {
                Laya.Mouse.cursor = RelationsWorkbench.CURSOR_MAP[dir] || "default";
            });
            handle.on(Laya.Event.MOUSE_OUT, this, () => {
                Laya.Mouse.cursor = "default";
            });

            handle.on(Laya.Event.MOUSE_DOWN, this, (evt: Laya.Event) => {
                evt.stopPropagation();
                this._targetBox.draggable = false;
                this._startHandleDrag(dir);
            });
        }
    }

    private _startHandleDrag(dir: string): void {
        const startMouse = this._sandboxStage.globalToLocal(Laya.stage.mouseX, Laya.stage.mouseY);
        const startX = this._targetBox.x;
        const startY = this._targetBox.y;
        const startW = this._targetBox.width;
        const startH = this._targetBox.height;

        const onMouseMove = () => {
            const curMouse = this._sandboxStage.globalToLocal(Laya.stage.mouseX, Laya.stage.mouseY);
            const dx = curMouse.x - startMouse.x;
            const dy = curMouse.y - startMouse.y;

            let newX = startX;
            let newY = startY;
            let newW = startW;
            let newH = startH;

            const minW = 100;
            const minH = 80;

            if (dir.includes("e")) {
                newW = Math.max(minW, startW + dx);
            }
            if (dir.includes("w")) {
                const candW = startW - dx;
                if (candW >= minW) {
                    newW = candW;
                    newX = startX + dx;
                }
            }
            if (dir.includes("s")) {
                newH = Math.max(minH, startH + dy);
            }
            if (dir.includes("n")) {
                const candH = startH - dy;
                if (candH >= minH) {
                    newH = candH;
                    newY = startY + dy;
                }
            }

            this._targetBox.setXY(Math.round(newX), Math.round(newY));
            this._targetBox.setSize(Math.round(newW), Math.round(newH));
            this._updateTelemetryAndLabels();
        };

        const onMouseUp = () => {
            Laya.stage.off(Laya.Event.MOUSE_MOVE, this, onMouseMove);
            Laya.stage.off(Laya.Event.MOUSE_UP, this, onMouseUp);
            this._targetBox.draggable = true;
            Laya.Mouse.cursor = "default";
            this._updateTelemetryAndLabels();
        };

        Laya.stage.on(Laya.Event.MOUSE_MOVE, this, onMouseMove);
        Laya.stage.on(Laya.Event.MOUSE_UP, this, onMouseUp);
    }
}
