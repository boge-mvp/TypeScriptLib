import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;

/**
 * 1. 文本与矢量图元交互控制器
 */
@UIBindView("res/layout/textGraphPanel.json")
export class TextGraphView extends GComponent {

    @Fgui("richLinkStatus")
    private richLinkStatus!: GTextField;

    @EventOn(Laya.Event.LINK, "richTextSample")
    protected onRichLinkClick(url: string): void {
        if (this.richLinkStatus) {
            this.richLinkStatus.text = `超链接点击回执：已捕获事件 [${url}] (${new Date().toLocaleTimeString()})`;
        }
    }
}
