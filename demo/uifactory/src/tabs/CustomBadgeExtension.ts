import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;

/**
 * 9.3 示例自定义扩展类：通过 `@UIBindView` 自动绑定到动态注册的布局配置
 */
@UIBindView("res/layout/runtimeExtBadge.json")
export class CustomBadgeExtension extends GComponent {

    @Fgui("badgeLabel")
    private badgeLabel!: GTextField;

    private _tapCount: number = 0;

    protected override onConstruct(): void {
        super.onConstruct();
        if (this.badgeLabel) {
            this.badgeLabel.text = "CustomBadgeExtension onConstruct 就绪 (点击 +1)";
        }
    }

    @ClickOn
    protected onBadgeClick(): void {
        this._tapCount++;
        if (this.badgeLabel) {
            this.badgeLabel.text = `CustomBadgeExtension 交互计数：${this._tapCount}`;
        }
    }
}
