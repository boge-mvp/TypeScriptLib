import GComponent = fgui.GComponent;
import GMovieClip = fgui.GMovieClip;
import GButton = fgui.GButton;
import GTextField = fgui.GTextField;
import GSpineSkeleton = tsCore.GSpineSkeleton;

/**
 * Tab 2 · 序列帧动画 (GMovieClip) & Spine 骨骼动画 (GSpineSkeleton) 控制器
 */
export class MediaView extends GComponent {

    private _is2xSpeed: boolean = false;
    private _spinePaused: boolean = false;
    private _spine2xSpeed: boolean = false;
    private _spineAnimStep: number = 0;
    private _spineSkin: string = "default";

    protected override onConstruct(): void {
        super.onConstruct();

        const mc = this.getChild("demoMovieClip") as GMovieClip;
        const mcStatus = this.getChild("mcStatusText") as GTextField;

        const updateMcStatus = () => {
            if (!mc || !mcStatus) return;
            mcStatus.text = `状态：${mc.playing ? "播放中" : "已暂停"} | frame: ${mc.frame} | timeScale: ${mc.timeScale}x | swing: ${mc.swing}`;
        };

        (this.getChild("btnMcToggle") as GButton)?.onClick(this, () => {
            if (!mc) return;
            mc.playing = !mc.playing;
            updateMcStatus();
        });

        (this.getChild("btnMcSpeed") as GButton)?.onClick(this, () => {
            if (!mc) return;
            this._is2xSpeed = !this._is2xSpeed;
            mc.timeScale = this._is2xSpeed ? 2.0 : 1.0;
            updateMcStatus();
        });

        (this.getChild("btnMcSwing") as GButton)?.onClick(this, () => {
            if (!mc) return;
            mc.swing = !mc.swing;
            updateMcStatus();
        });

        (this.getChild("btnMcStep") as GButton)?.onClick(this, () => {
            if (!mc) return;
            mc.playing = false;
            mc.frame = (mc.frame + 1) % 8;
            updateMcStatus();
        });

        // 2.2 GSpineSkeleton (type: "spine") 交互控制
        const spine = this.getChild("demoSpine") as GSpineSkeleton;
        const spineStatus = this.getChild("spineStatusText") as GTextField;
        const animPresets: Array<{ label: string; play: string | (string | PlaySkeletonFrame)[] }> = [
            { label: "attack->idle", play: [{ nameOrIndex: "attack", loopCount: 1 }, "idle"] },
            { label: "idle", play: "idle" },
            { label: "attack", play: "attack" },
            { label: "victory", play: "victory" }
        ];

        const updateSpineStatus = () => {
            if (!spineStatus) return;
            const preset = animPresets[this._spineAnimStep % animPresets.length];
            spineStatus.text = `状态：${this._spinePaused ? "已暂停" : "播放中"} | 动作: ${preset.label} | 皮肤: ${this._spineSkin} | 倍速: ${this._spine2xSpeed ? "2.0x" : "1.0x"}`;
        };

        (this.getChild("btnSpineToggle") as GButton)?.onClick(this, () => {
            if (!spine) return;
            this._spinePaused = !this._spinePaused;
            if (this._spinePaused) {
                spine.paused();
            } else {
                spine.resume();
            }
            updateSpineStatus();
        });

        (this.getChild("btnSpineAnim") as GButton)?.onClick(this, () => {
            if (!spine) return;
            this._spinePaused = false;
            this._spineAnimStep = (this._spineAnimStep + 1) % animPresets.length;
            const preset = animPresets[this._spineAnimStep];
            spine.play(preset.play, true);
            updateSpineStatus();
        });

        (this.getChild("btnSpineSkin") as GButton)?.onClick(this, () => {
            if (!spine) return;
            this._spineSkin = this._spineSkin === "default" ? "crimson" : "default";
            spine.showSkinByName(this._spineSkin);
            updateSpineStatus();
        });

        (this.getChild("btnSpineSpeed") as GButton)?.onClick(this, () => {
            if (!spine) return;
            this._spine2xSpeed = !this._spine2xSpeed;
            spine.playbackRate = this._spine2xSpeed ? 2.0 : 1.0;
            spine.asSkeleton?.playbackRate(spine.playbackRate);
            updateSpineStatus();
        });
    }
}
