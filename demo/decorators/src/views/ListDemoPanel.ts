import App = tsCore.App;
import UIFactory = tsCore.UIFactory;
import View = tsCore.View;

import { DynamicSubPanel } from "./DynamicSubPanel";
import { ListBannerItemView } from "./ListBannerItemView";
import { ListCardItemView } from "./ListCardItemView";
import { ListHeroItemView } from "./ListHeroItemView";

/**
 * Tab 2：@ListRenderer / @ListProvider（可选）& @OnListItemClick 列表渲染与销毁回收面板
 */
@UIBindView("res/layout/listDemoPanel.json")
export class ListDemoPanel extends View {

    @Fgui("btnSwitchListMode")
    private btnSwitchListMode!: fgui.GButton;

    @Fgui("btnToggleDynamicSub")
    private btnToggleDynamicSub!: fgui.GButton;

    @Fgui("listStatusText")
    private listStatusText!: fgui.GTextField;

    @Fgui("providerStatusText")
    private providerStatusText!: fgui.GTextField;

    @Fgui("demoCardList")
    private demoCardList!: fgui.GList;

    @Fgui("dynamicMountSlot")
    private dynamicMountSlot!: fgui.GComponent;

    private _isVirtualMode: boolean = false;
    private _renderCount: number = 0;
    private _dataVersion: number = 1;
    private _lastClick: string = "点击列表项触发 @OnListItemClick";
    private _subPanel: Nullable<DynamicSubPanel> = null;

    protected override onConstruct(): void {
        super.onConstruct();
        void ListBannerItemView;
        void ListHeroItemView;
        if (this.demoCardList) {
            this.demoCardList.numItems = 12;
        }
        this.refreshListStatus();
    }

    @OnState("subTabCtrl")
    protected onSubTabChanged(ctrl: fgui.Controller): void {
        const idx = ctrl ? ctrl.selectedIndex : 0;
        const pageName = idx === 1 ? "@ListProvider 异构 & 回收" : "基础 / 虚拟列表";
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnState",
            `subTabCtrl 切页 -> index=${idx} (${pageName})`,
            "info"
        );
    }

    @ListRenderer("demoCardList")
    protected renderCardItem(
        index: number,
        item: fgui.GObject
    ): void {
        this._renderCount += 1;
        if (item instanceof ListCardItemView) {
            const tag = this._isVirtualMode ? "Virtual" : "Normal";
            const title = `[${tag}] 卡片 #${index + 1}`;
            const ver = this._dataVersion;
            const sub = `v${ver} | 渲染: ${this._renderCount}`;
            item.setData(index, title, sub);
        }
        this.refreshListStatus();
    }

    @OnListItemClick("demoCardList")
    protected onCardItemClick(item: fgui.GObject): void {
        let detail = item.name || "item";
        if (item instanceof ListCardItemView) {
            const idx = item.getItemIndex() + 1;
            const likes = item.getLikeCount();
            detail = `#${idx} (赞 ${likes})`;
        }
        this._lastClick = `选中项 ${detail}`;
        this.refreshListStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnListItemClick",
            `demoCardList 点击 ${detail}`,
            "info"
        );
    }

    @ClickOn("btnSwitchListMode")
    protected onSwitchModeClick(evt?: Laya.Event): void {
        evt?.stopPropagation();
        if (!this.demoCardList) return;
        this._isVirtualMode = !this._isVirtualMode;
        if (this._isVirtualMode) {
            if (!this.demoCardList.virtual) {
                this.demoCardList.setVirtual();
            }
            this.demoCardList.numItems = 200;
            if (this.btnSwitchListMode) {
                this.btnSwitchListMode.title = "切换12项模式";
            }
        } else {
            this.demoCardList.numItems = 12;
            if (this.btnSwitchListMode) {
                this.btnSwitchListMode.title = "切换虚拟(200)";
            }
        }
        this.refreshListStatus();
        const desc = this._isVirtualMode ? "虚拟(200项)" : "12项";
        const isVirt = this.demoCardList.virtual;
        App.inst.sendAction(
            "DEMO_LOG",
            "@ListRenderer",
            `切换为 ${desc} (virtual=${isVirt})`,
            "ok"
        );
    }

    @ClickOn("btnRefreshList")
    protected onRefreshListClick(evt?: Laya.Event): void {
        evt?.stopPropagation();
        if (!this.demoCardList) return;
        this._dataVersion += 1;
        if (this.demoCardList.virtual) {
            this.demoCardList.refreshVirtualList();
        } else {
            this.demoCardList.numItems = this.demoCardList.numItems;
        }
        this.refreshListStatus();
        App.inst.sendAction(
            "DEMO_LOG",
            "@ListRenderer",
            `刷新列表数据 v${this._dataVersion}`,
            "info"
        );
    }

    @ClickOn("btnToggleDynamicSub")
    protected onToggleSubClick(evt?: Laya.Event): void {
        evt?.stopPropagation();
        if (!this.dynamicMountSlot) return;
        if (this._subPanel && !this._subPanel.isDisposed) {
            this.disposeDynamicSub();
        } else {
            this.spawnDynamicSub();
        }
    }

    public override dispose(): void {
        if (this._subPanel && !this._subPanel.isDisposed) {
            this._subPanel.dispose();
        }
        this._subPanel = null;
        super.dispose();
    }

    private spawnDynamicSub(): void {
        const sub = UIFactory.createFromConfig<DynamicSubPanel>(
            "res/layout/dynamicSubPanel.json"
        );
        if (!sub || !this.dynamicMountSlot) return;
        const hint = this.dynamicMountSlot.getChild("slotHint");
        if (hint) {
            hint.visible = false;
        }
        sub.setXY(0, 0);
        this.dynamicMountSlot.addChild(sub);
        sub.initVirtualData(50);
        this._subPanel = sub;
        if (this.btnToggleDynamicSub) {
            this.btnToggleDynamicSub.title = "销毁并断言回收";
        }
        const subList = sub.getSubList();
        const hasProv = Boolean(
            subList && subList.itemProvider !== null
        );
        const hasRnd = Boolean(
            subList && subList.itemRenderer !== null
        );
        if (this.providerStatusText) {
            this.providerStatusText.text = `已挂载: provider=${hasProv} | renderer=${hasRnd}`;
        }
        App.inst.sendAction(
            "DEMO_LOG",
            "@UIBindView",
            `已挂载 DynamicSubPanel (provider!=null: ${hasProv}, renderer!=null: ${hasRnd})`,
            hasProv && hasRnd ? "ok" : "warn"
        );
    }

    private disposeDynamicSub(): void {
        if (!this._subPanel || this._subPanel.isDisposed) return;
        const subList = this._subPanel.getSubList();
        const beforeProv = Boolean(
            subList && subList.itemProvider !== null
        );
        const beforeRnd = Boolean(
            subList && subList.itemRenderer !== null
        );
        this._subPanel.dispose();
        const afterProv = Boolean(
            subList && subList.itemProvider === null
        );
        const afterRnd = Boolean(
            subList && subList.itemRenderer === null
        );
        this._subPanel = null;
        const slot = this.dynamicMountSlot;
        const hint = slot ? slot.getChild("slotHint") : null;
        if (hint) {
            hint.visible = true;
            hint.text = `已 dispose()：provider===null (${afterProv}) | renderer===null (${afterRnd})`;
        }
        if (this.providerStatusText) {
            this.providerStatusText.text = `已回收: provider===null(${afterProv}) renderer===null(${afterRnd})`;
        }
        if (this.btnToggleDynamicSub) {
            this.btnToggleDynamicSub.title = "创建子面板";
        }
        const ok = beforeProv && beforeRnd && afterProv && afterRnd;
        App.inst.sendAction(
            "DEMO_LOG",
            "dispose断言",
            `子面板销毁回收 itemProvider===null: ${afterProv}, itemRenderer===null: ${afterRnd}`,
            ok ? "ok" : "warn"
        );
    }

    private refreshListStatus(): void {
        if (!this.listStatusText || !this.demoCardList) return;
        const mode = this._isVirtualMode
            ? "虚拟(200项)"
            : this.demoCardList.virtual
                ? "虚拟(12项)"
                : "普通(12项)";
        const line1 = `模式: ${mode} | 渲染: ${this._renderCount} 次`;
        this.listStatusText.text = `${line1}\n${this._lastClick}`;
    }
}
