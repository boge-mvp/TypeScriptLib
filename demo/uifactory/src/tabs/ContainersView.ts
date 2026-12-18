import GComponent = fgui.GComponent;
import GButton = fgui.GButton;
import GList = fgui.GList;
import GTreeNode = fgui.GTreeNode;
import GTextField = fgui.GTextField;
import UIFactory = tsCore.UIFactory;
import View = tsCore.View;

/**
 * Tab 7 · 复合导航与容器控制器 (PureList / PureTree / ScrollPane + GScrollBar)
 */
@UIBindView("res/layout/containersPanel.json")
export class ContainersView extends View {

    private static readonly SB_MODES: Array<"visible" | "auto" | "hidden"> = ["visible", "auto", "hidden"];

    @Fgui("demoVirtualList")
    private demoVirtualList!: GList;
    @Fgui("listStatusText")
    private listStatusText!: GTextField;
    @Fgui("treeStatusText")
    private treeStatusText!: GTextField;
    @Fgui("scrollStatusText")
    private scrollStatusText!: GTextField;
    @Fgui("btnSbDisplay")
    private btnSbDisplay!: GButton;
    @Fgui("btnSbFloating")
    private btnSbFloating!: GButton;
    @Fgui("btnSbLeft")
    private btnSbLeft!: GButton;

    private _viewport: Nullable<GList> = null;
    private _sbModeIdx: number = 0;
    private _sbFloating: boolean = false;
    private _sbLeft: boolean = false;

    protected override onConstruct(): void {
        super.onConstruct();

        // 7.1 40 项虚拟列表
        if (this.demoVirtualList) {
            this.demoVirtualList.itemRenderer = Laya.Handler.create(this, (index: number, item: GComponent) => {
                const icon = item.getChild("icon");
                const title = item.getChild("title");
                const badge = item.getChild("badge");
                const symIdx = (index % 8) + 1;
                const targetUrl = UIFactory.formatResUrl(`res/symbols/item_${symIdx}.png`);
                if (icon && icon.icon !== targetUrl) icon.icon = targetUrl;
                const nextTitle = `虚拟节点资产 #${index + 1}`;
                const nextBadge = `#${String(index + 1).padStart(3, "0")}`;
                if (title && title.text !== nextTitle) title.text = nextTitle;
                if (badge && badge.text !== nextBadge) badge.text = nextBadge;
            }, undefined, false);
            this.demoVirtualList.setVirtual();
            this.demoVirtualList.numItems = 40;
            if (this.demoVirtualList.scrollPane) this.demoVirtualList.scrollPane.scrollStep = 25;
        }

        // 7.3 独立 ScrollPane + 滚动条显示规则测试 (支持 JSON 重构切换 display/floating/left)
        this._viewport = this.getChild("scrollViewport") as Nullable<GList>;
        if (this._viewport) {
            this.populateViewport(this._viewport);
            this.bindViewportScroll(this._viewport);
            this.syncScrollStatus();
        }
    }

    @EventOn(fgui.Events.CLICK_ITEM, "demoVirtualList")
    protected onVirtualListClickItem(item: GComponent): void {
        const title = item?.getChild("title");
        if (this.listStatusText && title) {
            this.listStatusText.text = `选中列表项：${title.text}`;
        }
    }

    @EventOn(fgui.Events.CLICK_ITEM, "demoTree")
    protected onTreeClickItem(item: GComponent): void {
        if (!this.treeStatusText || !item) return;
        const node: GTreeNode | undefined = item.treeNode;
        if (node) {
            const label = (node.data && node.data.text) ? node.data.text : item.text;
            this.treeStatusText.text = `选中树节点：${label} (${node.isFolder ? (node.expanded ? "已展开" : "已折叠") : "叶子节点"})`;
        }
    }

    private populateViewport(vp: GList): void {
        vp.itemRenderer = Laya.Handler.create(this, (index: number, item: fgui.GObject) => {
            const comp = item as GComponent;
            const rowTitle = comp.getChild("rowTitle") as Nullable<GTextField>;
            const rowBadge = comp.getChild("rowBadge") as Nullable<GTextField>;
            if (rowTitle) {
                const nextTitle = `官方 GList 视口行 #${index + 1} (autoResizeItem)`;
                if (rowTitle.text !== nextTitle) rowTitle.text = nextTitle;
            }
            if (rowBadge) {
                const nextBadge = `#${String(index + 1).padStart(2, "0")}`;
                if (rowBadge.text !== nextBadge) rowBadge.text = nextBadge;
            }
        }, undefined, false);
        vp.setVirtual();
        vp.numItems = 20;
        if (vp.scrollPane) vp.scrollPane.scrollStep = 25;
    }

    private syncScrollStatus(): void {
        if (!this._viewport || !this.scrollStatusText) return;
        const pane = this._viewport.scrollPane;
        const pct = pane ? Math.round(pane.percY * 100) : 0;
        const vw = pane ? Math.round(pane.viewWidth) : Math.round(this._viewport.width);
        this.scrollStatusText.text = `进度:${pct}% | viewW:${vw} | ${ContainersView.SB_MODES[this._sbModeIdx]} | float=${this._sbFloating} | left=${this._sbLeft}`;
    }

    private bindViewportScroll(vp: GList): void {
        if (vp.scrollPane) {
            vp.on(fgui.Events.SCROLL, this, this.syncScrollStatus);
        }
    }

    private rebuildViewport(): void {
        const pageConf = UIFactory.getConfig("res/layout/containersPanel.json") as Nullable<tsCore.IPanelConfig>;
        const baseConf = pageConf?.elements?.find((e) => e.name === "scrollViewport") as Nullable<tsCore.IListConfig>;
        if (!this._viewport || !baseConf) return;
        const childIdx = this.getChildIndex(this._viewport);
        const clonedConf: tsCore.IListConfig = JSON.parse(JSON.stringify(baseConf));
        clonedConf.scrollBarDisplay = ContainersView.SB_MODES[this._sbModeIdx];
        clonedConf.scrollBarFloating = this._sbFloating;
        clonedConf.scrollBarDisplayOnLeft = this._sbLeft;
        this._viewport.dispose();
        const rebuilt = UIFactory.createList(clonedConf);
        rebuilt.setXY(clonedConf.x ?? 0, clonedConf.y ?? 0);
        this.addChildAt(rebuilt, childIdx);
        this._viewport = rebuilt;
        this.populateViewport(this._viewport);
        this.bindViewportScroll(this._viewport);
        this.syncScrollStatus();
    }

    @ClickOn("btnSbDisplay")
    protected onSbDisplayClick(): void {
        if (!this._viewport || !this.btnSbDisplay) return;
        this._sbModeIdx = (this._sbModeIdx + 1) % ContainersView.SB_MODES.length;
        this.btnSbDisplay.title = `显示: ${ContainersView.SB_MODES[this._sbModeIdx]}`;
        this.rebuildViewport();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnSbFloating")
    protected onSbFloatingChanged(): void {
        if (!this._viewport || !this.btnSbFloating) return;
        this._sbFloating = this.btnSbFloating.selected;
        this.rebuildViewport();
    }

    @EventOn(fgui.Events.STATE_CHANGED, "btnSbLeft")
    protected onSbLeftChanged(): void {
        if (!this._viewport || !this.btnSbLeft) return;
        this._sbLeft = this.btnSbLeft.selected;
        this.rebuildViewport();
    }
}
