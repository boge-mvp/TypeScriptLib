import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;
import GImage = fgui.GImage;
import GButton = fgui.GButton;

/**
 * 2. 原生图片全属性工作台交互控制器 (fgui.GImage Full Spec)
 * 包含：2.2 全向裁剪矩阵交互 + 2.3 轴心自转对比（进入页面即默认启动自动旋转）
 */
export class ImagePropsView extends GComponent {

    private _originIdx: number = 0;
    private _fillAmount: number = 0.65;
    private _sweepDir: number = 1;
    private _spinFrame: number = 0;

    protected override onConstruct(): void {
        super.onConstruct();
        this.setupFillMatrixSection();
        this.setupDefaultAutoSpinSection();
    }

    private setupFillMatrixSection(): void {
        const fillNames = ["imgFillHoriz", "imgFillVert", "imgFillR90", "imgFillR180", "imgFillR360"];
        const fillImgs: GImage[] = [];
        for (let i = 0; i < fillNames.length; i++) {
            const node = this.getChild(fillNames[i]);
            if (node instanceof GImage) {
                fillImgs.push(node);
            }
        }

        const originLabels: ReadonlyArray<string> = ["0(Top/Left)", "1(Bottom/Right)", "2(Left/Top)", "3(Right/Bottom)"];
        const telemetry = this.getChild("txtFillStatus") as Nullable<GTextField>;
        const btnOrigin = this.getChild("btnCycleOrigin") as Nullable<GButton>;
        const btnCw = this.getChild("btnToggleCw") as Nullable<GButton>;
        const btnStep = this.getChild("btnStepFillAmount") as Nullable<GButton>;
        const btnSweep = this.getChild("btnAutoSweep") as Nullable<GButton>;

        const applyFillProps = (): void => {
            const cw = btnCw ? btnCw.selected : true;
            for (let i = 0; i < fillImgs.length; i++) {
                const img = fillImgs[i];
                img.fillOrigin = this._originIdx;
                img.fillClockwise = cw;
                img.fillAmount = this._fillAmount;
            }
            if (telemetry) {
                telemetry.text = `fillAmount: ${this._fillAmount.toFixed(2)} | Origin: ${originLabels[this._originIdx]} | 顺时针: ${cw}`;
            }
        };

        btnOrigin?.onClick(this, () => {
            this._originIdx = (this._originIdx + 1) % 4;
            applyFillProps();
        });

        btnCw?.on(fgui.Events.STATE_CHANGED, this, applyFillProps);

        btnStep?.onClick(this, () => {
            this._fillAmount = this._fillAmount >= 0.95 ? 0.2 : Number((this._fillAmount + 0.15).toFixed(2));
            applyFillProps();
        });

        btnSweep?.on(fgui.Events.STATE_CHANGED, this, () => {
            if (btnSweep.selected) {
                Laya.timer.frameLoop(1, this, this.onSweepTick, [applyFillProps]);
            } else {
                Laya.timer.clear(this, this.onSweepTick);
            }
        });

        applyFillProps();
    }

    private onSweepTick(syncFn: () => void): void {
        let next = this._fillAmount + this._sweepDir * 0.012;
        if (next >= 1) {
            next = 1;
            this._sweepDir = -1;
        } else if (next <= 0.08) {
            next = 0.08;
            this._sweepDir = 1;
        }
        this._fillAmount = Number(next.toFixed(3));
        syncFn();
    }

    private setupDefaultAutoSpinSection(): void {
        const imgCenter = this.getChild("imgPivotCenter") as Nullable<GImage>;
        const imgCorner = this.getChild("imgPivotTopLeft") as Nullable<GImage>;
        const readout = this.getChild("txtPivotAngle") as Nullable<GTextField>;
        const btnStep = this.getChild("btnSpinStep") as Nullable<GButton>;
        const btnAuto = this.getChild("btnAutoSpin") as Nullable<GButton>;

        const syncReadout = (): void => {
            if (!imgCenter || !readout) return;
            const deg = Math.round(((imgCenter.rotation % 360) + 360) % 360);
            const stateLabel = btnAuto && btnAuto.selected ? "默认自动旋转中" : "已暂停";
            readout.text = `当前旋转角: ${deg}° (${stateLabel})`;
        };

        btnStep?.onClick(this, () => {
            if (imgCenter) imgCenter.rotation = (imgCenter.rotation + 45) % 360;
            if (imgCorner) imgCorner.rotation = (imgCorner.rotation + 45) % 360;
            syncReadout();
        });

        const updateAutoLoop = (): void => {
            if (btnAuto && btnAuto.selected) {
                Laya.timer.frameLoop(1, this, this.onAutoSpinFrame, [imgCenter, imgCorner, syncReadout]);
            } else {
                Laya.timer.clear(this, this.onAutoSpinFrame);
                syncReadout();
            }
        };

        btnAuto?.on(fgui.Events.STATE_CHANGED, this, updateAutoLoop);

        // btnAutoSpin 默认 selected=true，进入页面立即启动中心自转与顶角公转对比
        updateAutoLoop();
        syncReadout();
    }

    private onAutoSpinFrame(
        imgCenter: Nullable<GImage>,
        imgCorner: Nullable<GImage>,
        syncFn: () => void
    ): void {
        this._spinFrame++;
        if (imgCenter) {
            imgCenter.rotation = (imgCenter.rotation + 2) % 360;
            const pulse = 1 + Math.sin(this._spinFrame * 0.06) * 0.1;
            imgCenter.setScale(pulse, pulse);
        }
        if (imgCorner) {
            imgCorner.rotation = (imgCorner.rotation + 2) % 360;
        }
        syncFn();
    }

    public override dispose(): void {
        Laya.timer.clear(this, this.onSweepTick);
        Laya.timer.clear(this, this.onAutoSpinFrame);
        super.dispose();
    }
}
