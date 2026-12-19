import App = tsCore.App;
import View = tsCore.View;

/**
 * 列表横幅子项视图
 * 演示多态列表中的第二种 Item 模板（@UIBindView + @Fgui + @OnState）
 */
@UIBindView("res/layout/listBannerItem.json")
export class ListBannerItemView extends View {

    @Fgui("itemIcon")
    private itemIcon!: fgui.GLoader;

    @Fgui("title")
    private titleField!: fgui.GTextField;

    @Fgui("statusDot")
    private statusDot!: fgui.GGraph;

    @Fgui("tag")
    private tag!: fgui.GTextField;

    @Fgui("btnSwitch")
    private btnSwitch!: fgui.GButton;

    private _itemIndex: number = -1;

    public setData(index: number, titleText: string, tagText: string): void {
        this._itemIndex = index;
        if (this.itemIcon) {
            this.itemIcon.url = `res/symbols/item_${(index % 6) + 1}.png`;
        }
        if (this.titleField) {
            this.titleField.text = titleText;
        }
        if (this.tag) {
            this.tag.text = tagText;
        }
        this.refreshSwitchState();
    }

    public getItemIndex(): number {
        return this._itemIndex;
    }

    @ClickOn("btnSwitch")
    protected onSwitchClick(evt?: Laya.Event): void {
        evt?.stopPropagation();
    }

    @OnState("btnSwitch")
    protected onSwitchChanged(): void {
        this.refreshSwitchState();
        const active = Boolean(this.btnSwitch?.selected);
        App.inst.sendAction(
            "DEMO_LOG",
            "@OnState(banner)",
            `横幅 #${this._itemIndex + 1} 状态切换为「${active ? "已启用" : "待机"}」（已阻止冒泡）`,
            active ? "ok" : "info"
        );
    }

    private refreshSwitchState(): void {
        const active = Boolean(this.btnSwitch?.selected);
        if (this.btnSwitch) {
            this.btnSwitch.title = active ? "已启用" : "待机";
        }
        if (this.statusDot) {
            this.statusDot.color = active ? "#22c55e" : "#64748b";
        }
    }
}
