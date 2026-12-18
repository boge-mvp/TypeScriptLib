import View = tsCore.View;
import UIFactory = tsCore.UIFactory;
import IImageConfig = tsCore.IImageConfig;
import IViewConfig = tsCore.IViewConfig;

/**
 * 2.1 交互式九宫格拉伸沙盒控制器 (res/layout/imageScale9Sandbox.json)
 * - 支持手拖左/右/上/下 4 条分割线实时改变 scale9Grid 中心矩形并同步右侧拉伸图
 * - 支持手拖目标图片右边缘 / 下边缘 / 右下角手柄及本体自由调整宽高
 * - 支持通过 scale9ModeCtrl 控制器切换「开启九宫格 / 隐藏九宫格(直接拉伸)」及「边心平铺 tileGridIndice」与一键重置
 */
@UIBindView("res/layout/imageScale9Sandbox.json")
export class Scale9SandboxView extends View {
    private static readonly TEX_SIZE: number = 96;
    private static readonly SRC_ORIGIN_X: number = 56;
    private static readonly SRC_ORIGIN_Y: number = 92;
    private static readonly STAGE_IMG_X: number = 216;
    private static readonly STAGE_IMG_Y: number = 76;
    private static readonly MIN_GAP: number = 12;
    private static readonly MIN_MARGIN: number = 6;
    private static readonly MIN_TARGET_W: number = 104;
    private static readonly MAX_TARGET_W: number = 464;
    private static readonly MIN_TARGET_H: number = 72;
    private static readonly MAX_TARGET_H: number = 156;
    private static readonly DEFAULT_MARGIN: number = 24;
    private static readonly DEFAULT_W: number = 224;
    private static readonly DEFAULT_H: number = 136;

    @Fgui("btnToggle9Grid")
    private btnToggle9Grid!: fgui.GButton;
    @Fgui("btnToggleTileIndice")
    private btnToggleTileIndice!: fgui.GButton;
    @Fgui("scale9ModeCtrl")
    private scale9ModeCtrl!: fgui.Controller;

    @Fgui("splitRuleLeft")
    private splitRuleLeft!: fgui.GObject;
    @Fgui("splitRuleRight")
    private splitRuleRight!: fgui.GObject;
    @Fgui("splitRuleTop")
    private splitRuleTop!: fgui.GObject;
    @Fgui("splitRuleBottom")
    private splitRuleBottom!: fgui.GObject;

    @Fgui("splitLineLeft")
    private splitLineLeft!: fgui.GObject;
    @Fgui("splitLineRight")
    private splitLineRight!: fgui.GObject;
    @Fgui("splitLineTop")
    private splitLineTop!: fgui.GObject;
    @Fgui("splitLineBottom")
    private splitLineBottom!: fgui.GObject;
    @Fgui("txtSplitMargins")
    private txtSplitMargins!: fgui.GTextField;

    @Fgui("targetOutline")
    private targetOutline!: fgui.GObject;
    @Fgui("resizeHandleE")
    private resizeHandleE!: fgui.GObject;
    @Fgui("resizeHandleS")
    private resizeHandleS!: fgui.GObject;
    @Fgui("resizeHandleSE")
    private resizeHandleSE!: fgui.GObject;
    @Fgui("txtTargetSizeBadge")
    private txtTargetSizeBadge!: fgui.GTextField;
    @Fgui("txtScale9Telemetry")
    private txtScale9Telemetry!: fgui.GTextField;

    @Fgui("imgAutoNativeSize")
    private imgAutoNativeSize!: fgui.GImage;
    @Fgui("txtAutoSizeInfo")
    private txtAutoSizeInfo!: fgui.GTextField;

    private _left: number = Scale9SandboxView.DEFAULT_MARGIN;
    private _right: number = Scale9SandboxView.DEFAULT_MARGIN;
    private _top: number = Scale9SandboxView.DEFAULT_MARGIN;
    private _bottom: number = Scale9SandboxView.DEFAULT_MARGIN;
    private _targetW: number = Scale9SandboxView.DEFAULT_W;
    private _targetH: number = Scale9SandboxView.DEFAULT_H;

    private _dragKind: "" | "L" | "R" | "T" | "B" | "E" | "S" | "SE" = "";
    private _resizeStartMouseX: number = 0;
    private _resizeStartMouseY: number = 0;
    private _resizeStartW: number = Scale9SandboxView.DEFAULT_W;
    private _resizeStartH: number = Scale9SandboxView.DEFAULT_H;

    private _targetImg: Nullable<fgui.GImage> = null;

    protected override onConstruct(): void {
        super.onConstruct();
        this._targetImg = this.getChild("sandboxTargetImg") as fgui.GImage;

        this.bindSplitHandle(this.splitLineLeft, "L", "ew-resize");
        this.bindSplitHandle(this.splitLineRight, "R", "ew-resize");
        this.bindSplitHandle(this.splitLineTop, "T", "ns-resize");
        this.bindSplitHandle(this.splitLineBottom, "B", "ns-resize");

        this.bindResizeHandle(this.resizeHandleE, "E", "ew-resize");
        this.bindResizeHandle(this.resizeHandleS, "S", "ns-resize");
        this.bindResizeHandle(this.resizeHandleSE, "SE", "nwse-resize");
        this.bindTargetBodyDrag();

        this.syncSplitVisuals();
        this.syncResizeHandles();
        this.syncTelemetry();
        this.syncAutoSizeInfo();
    }

    private bindSplitHandle(handle: Nullable<fgui.GObject>, kind: "L" | "R" | "T" | "B", cursor: string): void {
        if (!handle) return;
        const sp = handle.displayObject;
        sp.on(Laya.Event.MOUSE_OVER, this, () => {
            if (!this._dragKind) Laya.Mouse.cursor = cursor;
        });
        sp.on(Laya.Event.MOUSE_OUT, this, () => {
            if (!this._dragKind) Laya.Mouse.cursor = "auto";
        });
        sp.on(Laya.Event.MOUSE_DOWN, this, (e: Laya.Event) => {
            e.stopPropagation();
            this._dragKind = kind;
            Laya.Mouse.cursor = cursor;
            this.attachStageDragListeners();
        });
    }

    private bindResizeHandle(handle: Nullable<fgui.GObject>, kind: "E" | "S" | "SE", cursor: string): void {
        if (!handle) return;
        const sp = handle.displayObject;
        sp.on(Laya.Event.MOUSE_OVER, this, () => {
            if (!this._dragKind) Laya.Mouse.cursor = cursor;
        });
        sp.on(Laya.Event.MOUSE_OUT, this, () => {
            if (!this._dragKind) Laya.Mouse.cursor = "auto";
        });
        sp.on(Laya.Event.MOUSE_DOWN, this, (e: Laya.Event) => {
            e.stopPropagation();
            this.startTargetResize(kind, cursor);
        });
    }

    private bindTargetBodyDrag(): void {
        if (!this._targetImg) return;
        const sp = this._targetImg.displayObject;
        sp.on(Laya.Event.MOUSE_DOWN, this, (e: Laya.Event) => {
            e.stopPropagation();
            this.startTargetResize("SE", "nwse-resize");
        });
    }

    private startTargetResize(kind: "E" | "S" | "SE", cursor: string): void {
        this._dragKind = kind;
        this._resizeStartMouseX = Laya.stage.mouseX;
        this._resizeStartMouseY = Laya.stage.mouseY;
        this._resizeStartW = this._targetW;
        this._resizeStartH = this._targetH;
        Laya.Mouse.cursor = cursor;
        this.attachStageDragListeners();
    }

    private attachStageDragListeners(): void {
        Laya.stage.on(Laya.Event.MOUSE_MOVE, this, this.onStageMouseMove);
        Laya.stage.on(Laya.Event.MOUSE_UP, this, this.onStageMouseUp);
        Laya.stage.on(Laya.Event.MOUSE_OUT, this, this.onStageMouseUp);
    }

    private detachStageDragListeners(): void {
        Laya.stage.off(Laya.Event.MOUSE_MOVE, this, this.onStageMouseMove);
        Laya.stage.off(Laya.Event.MOUSE_UP, this, this.onStageMouseUp);
        Laya.stage.off(Laya.Event.MOUSE_OUT, this, this.onStageMouseUp);
    }

    private onStageMouseMove(): void {
        if (!this._dragKind) return;

        if (this._dragKind === "L" || this._dragKind === "R" || this._dragKind === "T" || this._dragKind === "B") {
            const pt = this.globalToLocal(Laya.stage.mouseX, Laya.stage.mouseY);
            const relX = Math.round(pt.x - Scale9SandboxView.SRC_ORIGIN_X);
            const relY = Math.round(pt.y - Scale9SandboxView.SRC_ORIGIN_Y);
            const tex = Scale9SandboxView.TEX_SIZE;
            const minM = Scale9SandboxView.MIN_MARGIN;
            const minGap = Scale9SandboxView.MIN_GAP;

            if (this._dragKind === "L") {
                const maxLeft = tex - this._right - minGap;
                this._left = Math.max(minM, Math.min(maxLeft, relX));
            } else if (this._dragKind === "R") {
                const minRightPos = this._left + minGap;
                const clampedRightPos = Math.max(minRightPos, Math.min(tex - minM, relX));
                this._right = tex - clampedRightPos;
            } else if (this._dragKind === "T") {
                const maxTop = tex - this._bottom - minGap;
                this._top = Math.max(minM, Math.min(maxTop, relY));
            } else if (this._dragKind === "B") {
                const minBottomPos = this._top + minGap;
                const clampedBottomPos = Math.max(minBottomPos, Math.min(tex - minM, relY));
                this._bottom = tex - clampedBottomPos;
            }

            this.syncSplitVisuals();
            this.rebuildTargetFromConfig();
            this.syncTelemetry();
            return;
        }

        const dx = Laya.stage.mouseX - this._resizeStartMouseX;
        const dy = Laya.stage.mouseY - this._resizeStartMouseY;

        if (this._dragKind === "E" || this._dragKind === "SE") {
            this._targetW = Math.round(
                Math.max(Scale9SandboxView.MIN_TARGET_W, Math.min(Scale9SandboxView.MAX_TARGET_W, this._resizeStartW + dx))
            );
        }
        if (this._dragKind === "S" || this._dragKind === "SE") {
            this._targetH = Math.round(
                Math.max(Scale9SandboxView.MIN_TARGET_H, Math.min(Scale9SandboxView.MAX_TARGET_H, this._resizeStartH + dy))
            );
        }

        if (this._targetImg) {
            this._targetImg.setSize(this._targetW, this._targetH);
        }
        this.syncResizeHandles();
        this.syncTelemetry();
    }

    private onStageMouseUp(): void {
        if (!this._dragKind) return;
        this._dragKind = "";
        Laya.Mouse.cursor = "auto";
        this.detachStageDragListeners();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnToggle9Grid")
    protected onToggle9GridChanged(): void {
        if (this.scale9ModeCtrl && this.btnToggle9Grid) {
            this.scale9ModeCtrl.selectedPage = this.btnToggle9Grid.selected ? "on" : "off";
        }
        this.rebuildTargetFromConfig();
        this.syncTelemetry();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnToggleTileIndice")
    protected onToggleTileChanged(): void {
        this.rebuildTargetFromConfig();
        this.syncTelemetry();
    }

    @ClickOn("btnResetScale9")
    protected onResetClick(): void {
        this._left = Scale9SandboxView.DEFAULT_MARGIN;
        this._right = Scale9SandboxView.DEFAULT_MARGIN;
        this._top = Scale9SandboxView.DEFAULT_MARGIN;
        this._bottom = Scale9SandboxView.DEFAULT_MARGIN;
        this._targetW = Scale9SandboxView.DEFAULT_W;
        this._targetH = Scale9SandboxView.DEFAULT_H;

        if (this.btnToggle9Grid) this.btnToggle9Grid.selected = true;
        if (this.btnToggleTileIndice) this.btnToggleTileIndice.selected = false;
        if (this.scale9ModeCtrl) this.scale9ModeCtrl.selectedPage = "on";

        this.syncSplitVisuals();
        this.rebuildTargetFromConfig();
        this.syncResizeHandles();
        this.syncTelemetry();
    }

    /**
     * 遵循 UIFactory 声明式重建范式：克隆原始 JSON 配置并更新 scale9Grid / tileGridIndice / 宽高后通过 UIFactory.createImage 重建实例
     */
    private rebuildTargetFromConfig(): void {
        if (!this._targetImg) return;
        const rootConf = UIFactory.getConfig("res/layout/imageScale9Sandbox.json") as Nullable<IViewConfig>;
        if (!rootConf || !rootConf.elements) return;

        let rawImgConf: Nullable<IImageConfig> = null;
        for (let i = 0; i < rootConf.elements.length; i++) {
            const el = rootConf.elements[i];
            if (el.type === "image" && el.name === "sandboxTargetImg") {
                rawImgConf = el;
                break;
            }
        }
        if (!rawImgConf) return;

        const clonedConf = JSON.parse(JSON.stringify(rawImgConf)) as IImageConfig;
        clonedConf.x = Scale9SandboxView.STAGE_IMG_X;
        clonedConf.y = Scale9SandboxView.STAGE_IMG_Y;
        clonedConf.width = this._targetW;
        clonedConf.height = this._targetH;

        const enable9Grid = this.btnToggle9Grid ? this.btnToggle9Grid.selected : true;
        const enableTile = this.btnToggleTileIndice ? this.btnToggleTileIndice.selected : false;

        if (enable9Grid) {
            const gridW = Scale9SandboxView.TEX_SIZE - this._left - this._right;
            const gridH = Scale9SandboxView.TEX_SIZE - this._top - this._bottom;
            clonedConf.scale9Grid = [this._left, this._top, gridW, gridH];
            clonedConf.tileGridIndice = enableTile ? 511 : 0;
        } else {
            delete clonedConf.scale9Grid;
            delete clonedConf.tileGridIndice;
        }

        const idx = this.getChildIndex(this._targetImg);
        this.removeChild(this._targetImg, true);

        const rebuilt = UIFactory.createImage(clonedConf);
        this.addChildAt(rebuilt, idx);
        this._targetImg = rebuilt;
        this.bindTargetBodyDrag();
    }

    private syncSplitVisuals(): void {
        const ox = Scale9SandboxView.SRC_ORIGIN_X;
        const oy = Scale9SandboxView.SRC_ORIGIN_Y;
        const tex = Scale9SandboxView.TEX_SIZE;

        const leftX = ox + this._left;
        const rightX = ox + (tex - this._right);
        const topY = oy + this._top;
        const bottomY = oy + (tex - this._bottom);

        if (this.splitRuleLeft) this.splitRuleLeft.x = leftX - 1;
        if (this.splitRuleRight) this.splitRuleRight.x = rightX - 1;
        if (this.splitRuleTop) this.splitRuleTop.y = topY - 1;
        if (this.splitRuleBottom) this.splitRuleBottom.y = bottomY - 1;

        if (this.splitLineLeft) this.splitLineLeft.x = leftX - 14;
        if (this.splitLineRight) this.splitLineRight.x = rightX - 14;
        if (this.splitLineTop) this.splitLineTop.y = topY - 14;
        if (this.splitLineBottom) this.splitLineBottom.y = bottomY - 14;

        if (this.txtSplitMargins) {
            this.txtSplitMargins.text = `L:${this._left} R:${this._right} T:${this._top} B:${this._bottom}`;
        }
    }

    private syncResizeHandles(): void {
        const ix = Scale9SandboxView.STAGE_IMG_X;
        const iy = Scale9SandboxView.STAGE_IMG_Y;
        const w = this._targetW;
        const h = this._targetH;

        if (this.targetOutline) {
            this.targetOutline.setXY(ix, iy);
            this.targetOutline.setSize(w, h);
        }

        if (this.resizeHandleE) this.resizeHandleE.setXY(ix + w - 14, iy + Math.round(h * 0.5) - 14);
        if (this.resizeHandleS) this.resizeHandleS.setXY(ix + Math.round(w * 0.5) - 14, iy + h - 14);
        if (this.resizeHandleSE) this.resizeHandleSE.setXY(ix + w - 14, iy + h - 14);

        if (this.txtTargetSizeBadge) {
            this.txtTargetSizeBadge.text = `当前尺寸: ${w} × ${h} px (可拖放范围: ${Scale9SandboxView.MIN_TARGET_W}×${Scale9SandboxView.MIN_TARGET_H} ~ ${Scale9SandboxView.MAX_TARGET_W}×${Scale9SandboxView.MAX_TARGET_H})`;
        }
    }

    private syncTelemetry(): void {
        if (!this.txtScale9Telemetry) return;
        const enable9Grid = this.btnToggle9Grid ? this.btnToggle9Grid.selected : true;
        const enableTile = this.btnToggleTileIndice ? this.btnToggleTileIndice.selected : false;

        if (enable9Grid) {
            const gw = Scale9SandboxView.TEX_SIZE - this._left - this._right;
            const gh = Scale9SandboxView.TEX_SIZE - this._top - this._bottom;
            this.txtScale9Telemetry.text = `scale9Grid: [${this._left}, ${this._top}, ${gw}, ${gh}] | 目标尺寸: ${this._targetW}×${this._targetH} | tileGridIndice: ${enableTile ? "511 (边心平铺)" : "0 (边心拉伸)"}`;
        } else {
            this.txtScale9Telemetry.text = `scale9Grid: null (已隐藏九宫格 -> 整图直接拉伸，四角圆环变椭圆) | 目标尺寸: ${this._targetW}×${this._targetH}`;
        }
    }

    private syncAutoSizeInfo(): void {
        if (!this.imgAutoNativeSize || !this.txtAutoSizeInfo) return;
        const updateLabel = (): void => {
            if (this.imgAutoNativeSize.sourceWidth > 0) {
                this.txtAutoSizeInfo.text = `原图自适应: ${this.imgAutoNativeSize.width}×${this.imgAutoNativeSize.height}px`;
            }
        };
        updateLabel();
        Laya.timer.once(250, this, updateLabel);
    }

    public override dispose(): void {
        this.detachStageDragListeners();
        Laya.timer.clearAll(this);
        super.dispose();
    }
}
