import View = tsCore.View;

@UIBindView("res/layout/clipScrollPanel.json")
export class ClipScrollView extends View {

    protected override onConstruct(): void {
        super.onConstruct();
        console.log("[ClipScrollView] Tab 12 (Clip & Scroll) 官方裁剪与滚动演示页已就绪");
    }
}
