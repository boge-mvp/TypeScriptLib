import GComponent = fgui.GComponent;
import GMovieClip = fgui.GMovieClip;
import GTextField = fgui.GTextField;
import GSpineSkeleton = tsCore.GSpineSkeleton;

/**
 * Tab 2 · 序列帧动画 (GMovieClip) & Spine 骨骼动画 (GSpineSkeleton) 控制器
 */
@UIBindView("res/layout/mediaPanel.json")
export class MediaView extends GComponent {

    private static readonly ANIM_PRESETS: Array<{ label: string; play: string | (string | PlaySkeletonFrame)[] }> = [
        { label: "attack->idle", play: [{ nameOrIndex: "attack", loopCount: 1 }, "idle"] },
        { label: "idle", play: "idle" },
        { label: "attack", play: "attack" },
        { label: "victory", play: "victory" }
    ];

    @Fgui("demoMovieClip")
    private demoMovieClip!: GMovieClip;
    @Fgui("mcStatusText")
    private mcStatusText!: GTextField;
    @Fgui("demoSpine")
    private demoSpine!: GSpineSkeleton;
    @Fgui("spineStatusText")
    private spineStatusText!: GTextField;

    private _is2xSpeed: boolean = false;
    private _spinePaused: boolean = false;
    private _spine2xSpeed: boolean = false;
    private _spineAnimStep: number = 0;
    private _spineSkin: string = "default";

    private updateMcStatus(): void {
        if (!this.demoMovieClip || !this.mcStatusText) return;
        this.mcStatusText.text = `状态：${this.demoMovieClip.playing ? "播放中" : "已暂停"} | frame: ${this.demoMovieClip.frame} | timeScale: ${this.demoMovieClip.timeScale}x | swing: ${this.demoMovieClip.swing}`;
    }

    private updateSpineStatus(): void {
        if (!this.spineStatusText) return;
        const preset = MediaView.ANIM_PRESETS[this._spineAnimStep % MediaView.ANIM_PRESETS.length];
        this.spineStatusText.text = `状态：${this._spinePaused ? "已暂停" : "播放中"} | 动作: ${preset.label} | 皮肤: ${this._spineSkin} | 倍速: ${this._spine2xSpeed ? "2.0x" : "1.0x"}`;
    }

    @ClickOn("btnMcToggle")
    protected onMcToggleClick(): void {
        if (!this.demoMovieClip) return;
        this.demoMovieClip.playing = !this.demoMovieClip.playing;
        this.updateMcStatus();
    }

    @ClickOn("btnMcSpeed")
    protected onMcSpeedClick(): void {
        if (!this.demoMovieClip) return;
        this._is2xSpeed = !this._is2xSpeed;
        this.demoMovieClip.timeScale = this._is2xSpeed ? 2.0 : 1.0;
        this.updateMcStatus();
    }

    @ClickOn("btnMcSwing")
    protected onMcSwingClick(): void {
        if (!this.demoMovieClip) return;
        this.demoMovieClip.swing = !this.demoMovieClip.swing;
        this.updateMcStatus();
    }

    @ClickOn("btnMcStep")
    protected onMcStepClick(): void {
        if (!this.demoMovieClip) return;
        this.demoMovieClip.playing = false;
        this.demoMovieClip.frame = (this.demoMovieClip.frame + 1) % 8;
        this.updateMcStatus();
    }

    @ClickOn("btnSpineToggle")
    protected onSpineToggleClick(): void {
        if (!this.demoSpine) return;
        this._spinePaused = !this._spinePaused;
        if (this._spinePaused) {
            this.demoSpine.paused();
        } else {
            this.demoSpine.resume();
        }
        this.updateSpineStatus();
    }

    @ClickOn("btnSpineAnim")
    protected onSpineAnimClick(): void {
        if (!this.demoSpine) return;
        this._spinePaused = false;
        this._spineAnimStep = (this._spineAnimStep + 1) % MediaView.ANIM_PRESETS.length;
        const preset = MediaView.ANIM_PRESETS[this._spineAnimStep];
        this.demoSpine.play(preset.play, true);
        this.updateSpineStatus();
    }

    @ClickOn("btnSpineSkin")
    protected onSpineSkinClick(): void {
        if (!this.demoSpine) return;
        this._spineSkin = this._spineSkin === "default" ? "crimson" : "default";
        this.demoSpine.showSkinByName(this._spineSkin);
        this.updateSpineStatus();
    }

    @ClickOn("btnSpineSpeed")
    protected onSpineSpeedClick(): void {
        if (!this.demoSpine) return;
        this._spine2xSpeed = !this._spine2xSpeed;
        this.demoSpine.playbackRate = this._spine2xSpeed ? 2.0 : 1.0;
        this.demoSpine.asSkeleton?.playbackRate(this.demoSpine.playbackRate);
        this.updateSpineStatus();
    }
}
