import App = tsCore.App;
import View = tsCore.View;

import { ListCardItemView } from "./ListCardItemView";

/**
 * 动态创建与销毁验证子面板
 * 演示 @UIBindView + @ListRenderer 首帧自动补刷及 dispose() 自动回收 Handler
 */
@UIBindView("res/layout/dynamicSubPanel.json")
export class DynamicSubPanel extends View {

    @Fgui("subTitle")
    private subTitle!: fgui.GTextField;

    @Fgui("subList")
    private subList!: fgui.GList;

    private _renderCount: number = 0;

    protected override onConstruct(): void {
        super.onConstruct();
        if (this.subList) {
            this.subList.numItems = 4;
        }
    }

    @ListRenderer("subList")
    protected renderSubListItem(index: number, item: fgui.GObject): void {
        this._renderCount += 1;
        if (item instanceof ListCardItemView) {
            item.setData(
                index,
                `DynamicSub 项 #${index + 1}`,
                `@ListRenderer("subList") 自动补刷 | 累计渲染 ${this._renderCount}`
            );
        }
        if (this.subTitle) {
            this.subTitle.text = `DynamicSubPanel (@UIBindView + @ListRenderer) | 渲染次数: ${this._renderCount}`;
        }
    }

    @OnListItem("subList")
    protected onSubListItemClick(item: fgui.GObject): void {
        const label = item instanceof ListCardItemView
            ? `#${item.getItemIndex() + 1} (赞 ${item.getLikeCount()})`
            : (item.name || "item");
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnListItem(sub)",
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
