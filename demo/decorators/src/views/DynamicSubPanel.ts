import App = tsCore.App;
import View = tsCore.View;

import { ListBannerItemView } from "./ListBannerItemView";
import { ListCardItemView } from "./ListCardItemView";
import { ListHeroItemView } from "./ListHeroItemView";

/**
 * 动态创建与销毁验证子面板
 * 演示 @UIBindView + @ListProvider（3种异构模板）+ @ListRenderer 虚拟列表及 dispose() 自动回收 Handler
 */
@UIBindView("res/layout/dynamicSubPanel.json")
export class DynamicSubPanel extends View {

    @Fgui("subTitle")
    private subTitle!: fgui.GTextField;

    @Fgui("subList")
    private subList!: fgui.GList;

    private _renderCount: number = 0;
    private _providerCount: number = 0;

    public initVirtualData(count: number = 50): void {
        if (!this.subList) return;
        if (!this.subList.virtual && this.subList.itemRenderer) {
            this.subList.setVirtual();
        }
        this.subList.numItems = count;
    }

    @ListProvider("subList")
    protected provideSubListItem(index: number): string {
        this._providerCount += 1;
        const mod = index % 3;
        if (mod === 0) {
            return "res/layout/listCardItem.json";
        }
        if (mod === 1) {
            return "res/layout/listBannerItem.json";
        }
        return "res/layout/listHeroItem.json";
    }

    @ListRenderer("subList")
    protected renderSubListItem(index: number, item: fgui.GObject): void {
        this._renderCount += 1;
        if (item instanceof ListCardItemView) {
            item.setData(
                index,
                `[卡片] 异构项 #${index + 1}`,
                `Provider#${this._providerCount} | 渲染 ${this._renderCount}`
            );
        } else if (item instanceof ListBannerItemView) {
            item.setData(
                index,
                `[横幅] 异构项 #${index + 1}`,
                `PROVIDER #${this._providerCount}`
            );
        } else if (item instanceof ListHeroItemView) {
            item.setData(
                index,
                `[战令] 异构项 #${index + 1}`,
                `稀有道具 x${(index % 5) + 1}`
            );
        }
        if (this.subTitle) {
            this.subTitle.text = `DynamicSubPanel (50项虚拟异构) | 渲染: ${this._renderCount}`;
        }
    }

    @OnListItemClick("subList")
    protected onSubListItemClick(item: fgui.GObject): void {
        const label = item instanceof ListCardItemView
            ? `卡片 #${item.getItemIndex() + 1} (赞 ${item.getLikeCount()})`
            : item instanceof ListBannerItemView
                ? `横幅 #${item.getItemIndex() + 1} (${item.name || "banner"})`
                : item instanceof ListHeroItemView
                    ? `战令 #${item.getItemIndex() + 1} (强化 +${item.getEnhanceLevel()})`
                    : (item.name || "item");
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnListItemClick(sub)",
            `点击动态子面板列表项 ${label}`,
            "info"
        );
    }

    public getSubList(): fgui.GList {
        return this.subList;
    }

    public getRenderCount(): number {
        return this._renderCount;
    }
}
