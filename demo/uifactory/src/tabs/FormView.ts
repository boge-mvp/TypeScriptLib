import GComponent = fgui.GComponent;
import GButton = fgui.GButton;
import GTextField = fgui.GTextField;
import GTextInput = fgui.GTextInput;
import GSlider = fgui.GSlider;
import GProgressBar = fgui.GProgressBar;
import GComboBox = fgui.GComboBox;
import UIFactory = tsCore.UIFactory;

/**
 * Tab 3 · 表单与基础交互控制器 (Button / Input / Label / Slider / ProgressBar / ComboBox)
 */
@UIBindView("res/layout/formPanel.json")
export class FormView extends GComponent {

    private static readonly TITLE_TYPE_NAMES = ["Percent(0)", "ValueAndMax(1)", "Value(2)", "Max(3)"];
    private static readonly TITLE_SHORT_NAMES = ["Percent", "Val/Max", "Value", "Max"];
    private static readonly TWEEN_DUR = 0.35;

    @Fgui("btnActionCommon")
    private btnActionCommon!: GButton;
    @Fgui("chkAutoSave")
    private chkAutoSave!: GButton;
    @Fgui("formBtnStatus")
    private formBtnStatus!: GTextField;
    @Fgui("radioCtrl")
    private radioCtrl!: fgui.Controller;

    @Fgui("txtUserInput")
    private txtUserInput!: GTextInput;
    @Fgui("inputMirrorText")
    private inputMirrorText!: GTextField;

    @Fgui("sliderValueText")
    private sliderValueText!: GTextField;
    @Fgui("sliderOptStatus")
    private sliderOptStatus!: GTextField;
    @Fgui("btnSliderWhole")
    private btnSliderWhole!: GButton;
    @Fgui("btnSliderReverse")
    private btnSliderReverse!: GButton;
    @Fgui("btnSliderClick")
    private btnSliderClick!: GButton;

    @Fgui("progressOptStatus")
    private progressOptStatus!: GTextField;
    @Fgui("btnProgressReverse")
    private btnProgressReverse!: GButton;
    @Fgui("btnProgressTitleType")
    private btnProgressTitleType!: GButton;
    @Fgui("btnProgressTween")
    private btnProgressTween!: GButton;

    @Fgui("demoCombo")
    private demoCombo!: GComboBox;
    @Fgui("demoComboScroll")
    private demoComboScroll!: GComboBox;
    @Fgui("comboResultText")
    private comboResultText!: GTextField;

    private _clickCount: number = 0;
    private _slider: Nullable<GSlider> = null;
    private _sliderReversed: boolean = false;
    private _progress: Nullable<GProgressBar> = null;
    private _progressReversed: boolean = false;
    private _useTween: boolean = true;

    protected override onConstruct(): void {
        super.onConstruct();
        this.refreshBtnStatus();

        this._slider = this.getChild("demoSlider") as Nullable<GSlider>;
        if (this._slider) {
            this.bindSliderEvents(this._slider);
            this.syncSliderText();
        }

        this._progress = this.getChild("demoProgress") as Nullable<GProgressBar>;
        if (this._progress) {
            this.syncProgressStatus();
        }
    }

    private findElementConf<T extends tsCore.IElementConfig>(name: string): Nullable<T> {
        const panelConfig = UIFactory.getConfig("res/layout/formPanel.json") as Nullable<tsCore.IPanelConfig>;
        const list = panelConfig?.elements;
        if (!list) return null;
        for (let i = 0; i < list.length; i++) {
            if (list[i] && list[i].name === name) return list[i] as T;
        }
        return null;
    }

    @ClickOn("btnActionCommon")
    protected onActionCommonClick(): void {
        this._clickCount++;
        if (this.btnActionCommon) {
            this.btnActionCommon.title = `点击计数 (${this._clickCount})`;
        }
        this.refreshBtnStatus();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "chkAutoSave")
    @EventOn(fgui.Events.STATE_CHANGED, "radioCtrl")
    protected refreshBtnStatus(): void {
        if (!this.formBtnStatus) return;
        const auto = this.chkAutoSave?.selected ? "开启" : "关闭";
        const page = this.radioCtrl?.selectedPage || "mid";
        this.formBtnStatus.text = `交互状态：自动保存 = ${auto} | 当前画质 = ${page} | 按钮点击 = ${this._clickCount} 次`;
    }

    @EventOn(Laya.Event.INPUT, "txtUserInput")
    protected onUserInputChanged(): void {
        if (this.txtUserInput && this.inputMirrorText) {
            this.inputMirrorText.text = `实时输入回显：${this.txtUserInput.text || "(空)"}`;
        }
    }

    private bindSliderEvents(target: GSlider): void {
        target.on(fgui.Events.STATE_CHANGED, this, this.syncSliderText);
    }

    private syncSliderText(): void {
        if (this._slider && this.sliderValueText) {
            const v = this._slider.wholeNumbers ? Math.round(this._slider.value) : Math.round(this._slider.value * 10) / 10;
            this.sliderValueText.text = `${v}%`;
        }
        if (this._slider && this.sliderOptStatus) {
            this.sliderOptStatus.text = `wholeNumbers=${this._slider.wholeNumbers} | reverse=${this._sliderReversed} | changeOnClick=${this._slider.changeOnClick}`;
        }
    }

    @ClickOn("btnSlider0")
    protected onSlider0Click(): void {
        if (!this._slider) return;
        this._slider.value = 0;
        this.syncSliderText();
    }

    @ClickOn("btnSlider50")
    protected onSlider50Click(): void {
        if (!this._slider) return;
        this._slider.value = 50;
        this.syncSliderText();
    }

    @ClickOn("btnSlider100")
    protected onSlider100Click(): void {
        if (!this._slider) return;
        this._slider.value = 100;
        this.syncSliderText();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnSliderWhole")
    protected onSliderWholeChanged(): void {
        if (!this._slider || !this.btnSliderWhole) return;
        this._slider.wholeNumbers = this.btnSliderWhole.selected;
        this.syncSliderText();
    }

    @ClickOn("btnSliderReverse")
    protected onSliderReverseClick(): void {
        const baseConf = this.findElementConf<tsCore.ISliderConfig>("demoSlider");
        if (!this._slider || !baseConf) return;
        this._sliderReversed = !this._sliderReversed;
        const curValue = this._slider.value;
        const curWhole = this._slider.wholeNumbers;
        const curClick = this._slider.changeOnClick;
        const childIdx = this.getChildIndex(this._slider);
        const clonedConf: tsCore.ISliderConfig = JSON.parse(JSON.stringify(baseConf));
        clonedConf.reverse = this._sliderReversed;
        clonedConf.value = curValue;
        clonedConf.wholeNumbers = curWhole;
        clonedConf.changeOnClick = curClick;
        if (clonedConf.elements) {
            const gripConf = clonedConf.elements.find((e) => e.name === "grip");
            const barConf = clonedConf.elements.find((e) => e.name === "bar");
            if (gripConf && barConf) {
                const barX = barConf.x ?? 0;
                const barW = barConf.width ?? 320;
                const gripW = gripConf.width ?? 24;
                gripConf.x = this._sliderReversed ? barX : barX + barW - gripW;
            }
        }
        this._slider.dispose();
        const rebuilt = UIFactory.createSlider(clonedConf);
        rebuilt.setXY(clonedConf.x ?? 0, clonedConf.y ?? 0);
        this.addChildAt(rebuilt, childIdx);
        this._slider = rebuilt;
        this.bindSliderEvents(this._slider);
        if (this.btnSliderReverse) {
            this.btnSliderReverse.title = `反向滑动: ${this._sliderReversed ? "开" : "关"}`;
        }
        this.syncSliderText();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnSliderClick")
    protected onSliderClickChanged(): void {
        if (!this._slider || !this.btnSliderClick) return;
        this._slider.changeOnClick = this.btnSliderClick.selected;
        this.syncSliderText();
    }

    private applyProgressValue(nextVal: number): void {
        if (!this._progress) return;
        if (this._useTween) {
            this._progress.tweenValue(nextVal, FormView.TWEEN_DUR);
        } else {
            this._progress.value = nextVal;
        }
    }

    private syncProgressStatus(): void {
        if (!this._progress || !this.progressOptStatus) return;
        const tIdx = Math.max(0, Math.min(3, this._progress.titleType));
        this.progressOptStatus.text = `reverse=${this._progressReversed} | titleType=${FormView.TITLE_TYPE_NAMES[tIdx]} | tween=${this._useTween} | val=${Math.round(this._progress.value)}`;
    }

    @ClickOn("btnProgressSub")
    protected onProgressSubClick(): void {
        if (!this._progress) return;
        this.applyProgressValue(Math.max(0, this._progress.value - 15));
        this.syncProgressStatus();
    }

    @ClickOn("btnProgressAdd")
    protected onProgressAddClick(): void {
        if (!this._progress) return;
        this.applyProgressValue(Math.min(100, this._progress.value + 15));
        this.syncProgressStatus();
    }

    @ClickOn("btnProgressReset")
    protected onProgressResetClick(): void {
        this.applyProgressValue(0);
        this.syncProgressStatus();
    }

    @ClickOn("btnProgressReverse")
    protected onProgressReverseClick(): void {
        const baseConf = this.findElementConf<tsCore.IProgressBarConfig>("demoProgress");
        if (!this._progress || !baseConf) return;
        this._progressReversed = !this._progressReversed;
        const curVal = this._progress.value;
        const curTitleType = this._progress.titleType;
        const childIdx = this.getChildIndex(this._progress);
        const clonedConf: tsCore.IProgressBarConfig = JSON.parse(JSON.stringify(baseConf));
        clonedConf.reverse = this._progressReversed;
        clonedConf.value = curVal;
        clonedConf.titleType = curTitleType;
        this._progress.dispose();
        const rebuilt = UIFactory.createProgressBar(clonedConf);
        rebuilt.setXY(clonedConf.x ?? 0, clonedConf.y ?? 0);
        this.addChildAt(rebuilt, childIdx);
        this._progress = rebuilt;
        if (this.btnProgressReverse) {
            this.btnProgressReverse.title = `反向: ${this._progressReversed ? "开" : "关"}`;
        }
        this.syncProgressStatus();
    }

    @ClickOn("btnProgressTitleType")
    protected onProgressTitleTypeClick(): void {
        if (!this._progress) return;
        const nextType = (this._progress.titleType + 1) % 4;
        this._progress.titleType = nextType;
        this._progress.update(this._progress.value);
        if (this.btnProgressTitleType) {
            this.btnProgressTitleType.title = `模式: ${FormView.TITLE_SHORT_NAMES[nextType]}`;
        }
        this.syncProgressStatus();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnProgressTween")
    protected onProgressTweenChanged(): void {
        if (!this.btnProgressTween) return;
        this._useTween = this.btnProgressTween.selected;
        this.syncProgressStatus();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "demoCombo")
    protected onComboChanged(): void {
        if (this.demoCombo && this.comboResultText) {
            this.comboResultText.text = `[标准选框] ${this.demoCombo.text} (value: ${this.demoCombo.value})`;
        }
    }

    @EventOn(fgui.Events.STATE_CHANGED, "demoComboScroll")
    protected onComboScrollChanged(): void {
        if (this.demoComboScroll && this.comboResultText) {
            this.comboResultText.text = `[滚动长列表] ${this.demoComboScroll.text} (value: ${this.demoComboScroll.value})`;
        }
    }
}
