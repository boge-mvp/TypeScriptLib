import GComponent = fgui.GComponent;
import GTextField = fgui.GTextField;

/**
 * 主界面工作台根组件 (MainView)
 *
 * 对应布局文件: res/layout/mainView.json
 * 遵循「JSON 优先」原则：左侧 tabList 通过 selectionController="tabCtrl" 原生双向驱动切页与选中高亮，
 * MainView 通过 `@Fgui` 与 `@EventOn` 自动绑定并同步顶栏状态提示文本。
 */
@UIBindView("res/layout/mainView.json")
@Component({ createUi: "res/layout/mainView.json" })
export class MainView extends GComponent {

    @Fgui("tabCtrl")
    private tabCtrl!: fgui.Controller;

    @Fgui("header.statusHint")
    private statusHint!: GTextField;

    protected override onConstruct(): void {
        super.onConstruct();
        this.syncStatus();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "tabCtrl")
    protected syncStatus(): void {
        if (this.tabCtrl && this.statusHint) {
            this.statusHint.text = `TAB ${this.tabCtrl.selectedIndex + 1}/${this.tabCtrl.pageCount} ACTIVE (1280×720)`;
        }
    }
}
