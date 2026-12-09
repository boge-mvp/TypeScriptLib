import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;

/**
 * 1. 文本与交互输入视图控制器 (TextView)
 *
 * 对应布局文件: res/layout/textPanel.json
 * 展示 GBasicTextField / GRichTextField / GTextInput 全套排版与交互能力。
 */
@UIBindView("res/layout/textPanel.json")
export class TextView extends GComponent {

    @Fgui("richLinkStatus")
    private richLinkStatus!: GTextField;

    protected override onConstruct(): void {
        super.onConstruct();
    }

    @EventOn(Laya.Event.LINK, "richTextSample")
    protected onRichLinkClick(url: string): void {
        if (this.richLinkStatus) {
            this.richLinkStatus.text = `超链接点击回执：已捕获事件 [${url}] (${new Date().toLocaleTimeString()})`;
        }
    }
}
