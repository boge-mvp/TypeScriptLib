import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;
import GImage = fgui.GImage;
import GButton = fgui.GButton;

/**
 * 2. 原生图片全属性工作台交互控制器 (fgui.GImage Full Spec)
 * 包含：2.2 全向裁剪矩阵交互 + 2.3 轴心自转对比（进入页面即默认启动自动旋转）
 */
@UIBindView("res/layout/imagePanel.json")
@Component(false)
export class ImagePropsView extends GComponent {

    private static readonly ORIGIN_LABELS: ReadonlyArray<string> = [
        "0(Top/Left)", "1(Bottom/Right)", "2(Left/Top)", "3(Right/Bottom)"
    ];

    @Fgui("imgFillHoriz")
    private imgFillHoriz!: GImage;
    @Fgui("imgFillVert")
    private imgFillVert!: GImage;
    @Fgui("imgFillR90")
    private imgFillR90!: GImage;
    @Fgui("imgFillR180")
    private imgFillR180!: GImage;
    @Fgui("imgFillR360")
    private imgFillR360!: GImage;

    @Fgui("txtFillStatus")
    private txtFillStatus!: GTextField;
    @Fgui("btnToggleCw")
    private btnToggleCw!: GButton;
    @Fgui("btnAutoSweep")
    private btnAutoSweep!: GButton;

    @Fgui("imgPivotCenter")
    private imgPivotCenter!: GImage;
    @Fgui("imgPivotTopLeft")
    private imgPivotTopLeft!: GImage;
    @Fgui("txtPivotAngle")
    private txtPivotAngle!: GTextField;
    @Fgui("btnAutoSpin")
    private btnAutoSpin!: GButton;

    private _originIdx: number = 0;
    private _fillAmount: number = 0.65;
    private _sweepDir: number = 1;
    private _spinFrame: number = 0;

    protected override onConstruct(): void {
        super.onConstruct();
        this.applyFillProps();
        this.syncSpinReadout();
    }

    @ClickOn("btnCycleOrigin")
    protected onCycleOriginClick(): void {
        this._originIdx = (this._originIdx + 1) % 4;
        this.applyFillProps();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnToggleCw")
    protected applyFillProps(): void {
        const cw = this.btnToggleCw ? this.btnToggleCw.selected : true;
        const fillImgs = [this.imgFillHoriz, this.imgFillVert, this.imgFillR90, this.imgFillR180, this.imgFillR360];
        for (let i = 0; i < fillImgs.length; i++) {
            const img = fillImgs[i];
            if (!img) continue;
            img.fillOrigin = this._originIdx;
            img.fillClockwise = cw;
            img.fillAmount = this._fillAmount;
        }
        if (this.txtFillStatus) {
            this.txtFillStatus.text = `fillAmount: ${this._fillAmount.toFixed(2)} | Origin: ${ImagePropsView.ORIGIN_LABELS[this._originIdx]} | 顺时针: ${cw}`;
        }
    }

    @ClickOn("btnStepFillAmount")
    protected onStepFillAmountClick(): void {
        this._fillAmount = this._fillAmount >= 0.95 ? 0.2 : Number((this._fillAmount + 0.15).toFixed(2));
        this.applyFillProps();
    }

    @TimerFrameLoop(1)
    protected onSweepTick(): void {
        if (!this.btnAutoSweep?.selected) return;
        let next = this._fillAmount + this._sweepDir * 0.012;
        if (next >= 1) {
            next = 1;
            this._sweepDir = -1;
        } else if (next <= 0.08) {
            next = 0.08;
            this._sweepDir = 1;
        }
        this._fillAmount = Number(next.toFixed(3));
        this.applyFillProps();
    }

    @ClickOn("btnSpinStep")
    protected onSpinStepClick(): void {
        if (this.imgPivotCenter) this.imgPivotCenter.rotation = (this.imgPivotCenter.rotation + 45) % 360;
        if (this.imgPivotTopLeft) this.imgPivotTopLeft.rotation = (this.imgPivotTopLeft.rotation + 45) % 360;
        this.syncSpinReadout();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnAutoSpin")
    protected syncSpinReadout(): void {
        if (!this.imgPivotCenter || !this.txtPivotAngle) return;
        const deg = Math.round(((this.imgPivotCenter.rotation % 360) + 360) % 360);
        const stateLabel = this.btnAutoSpin && this.btnAutoSpin.selected ? "默认自动旋转中" : "已暂停";
        this.txtPivotAngle.text = `当前旋转角: ${deg}° (${stateLabel})`;
    }

    @TimerFrameLoop(1)
    protected onAutoSpinFrame(): void {
        if (!this.btnAutoSpin?.selected) return;
        this._spinFrame++;
        if (this.imgPivotCenter) {
            this.imgPivotCenter.rotation = (this.imgPivotCenter.rotation + 2) % 360;
            const pulse = 1 + Math.sin(this._spinFrame * 0.06) * 0.1;
            this.imgPivotCenter.setScale(pulse, pulse);
        }
        if (this.imgPivotTopLeft) {
            this.imgPivotTopLeft.rotation = (this.imgPivotTopLeft.rotation + 2) % 360;
        }
        this.syncSpinReadout();
    }
}
