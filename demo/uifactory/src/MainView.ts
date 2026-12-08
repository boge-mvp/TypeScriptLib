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
        this.applyInitialTabFromUrl();
        this.syncStatus();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "tabCtrl")
    protected syncStatus(): void {
        if (this.tabCtrl && this.statusHint) {
            this.statusHint.text = `TAB ${this.tabCtrl.selectedIndex + 1}/${this.tabCtrl.pageCount} ACTIVE (1280×720)`;
        }
        this.syncTabToUrl();
    }

    private applyInitialTabFromUrl(): void {
        if (!this.tabCtrl || typeof window === "undefined" || !window.location) {
            return;
        }
        try {
            const params = new URLSearchParams(window.location.search);
            const rawTab = params.get("tab");
            if (!rawTab) return;
            const parsed = Number.parseInt(rawTab, 10);
            if (!Number.isFinite(parsed)) return;
            const maxPage = Math.max(1, this.tabCtrl.pageCount);
            const clamped = Math.min(Math.max(1, parsed), maxPage);
            this.tabCtrl.selectedIndex = clamped - 1;
        } catch {
            // 忽略非标准浏览器环境下的 URL 解析异常
        }
    }

    private syncTabToUrl(): void {
        if (!this.tabCtrl || typeof window === "undefined" || !window.location || !window.history || typeof window.history.replaceState !== "function") {
            return;
        }
        try {
            const url = new URL(window.location.href);
            url.searchParams.set("tab", String(this.tabCtrl.selectedIndex + 1));
            window.history.replaceState(null, "", url.toString());
        } catch {
            // 忽略 file:// 等受限上下文下的 history 更新异常
        }
    }
}
