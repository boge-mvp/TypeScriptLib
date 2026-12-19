import App = tsCore.App;
import View = tsCore.View;

/**
 * 列表卡片子项视图
 * 演示 @UIBindView、@Fgui（含字段重命名映射）及 @ClickOn 事件冒泡拦截
 */
@UIBindView("res/layout/listCardItem.json")
export class ListCardItemView extends View {

    @Fgui("badge")
    private badge!: fgui.GTextField;

    @Fgui("itemIcon")
    private itemIcon!: fgui.GLoader;

    @Fgui("title")
    private titleField!: fgui.GTextField;

    @Fgui("subTitle")
    private subTitle!: fgui.GTextField;

    @Fgui("cardProgress")
    private cardProgress!: fgui.GProgressBar;

    @Fgui("btnLike")
    private btnLike!: fgui.GButton;

    private _likeCount: number = 0;
    private _itemIndex: number = -1;

    public setData(index: number, titleText: string, subText: string, progressValue?: number): void {
        this._itemIndex = index;
        if (this.badge) {
            this.badge.text = String(index + 1);
        }
        if (this.itemIcon) {
            this.itemIcon.url = `res/symbols/item_${(index % 6) + 1}.png`;
        }
        if (this.cardProgress) {
            this.cardProgress.value = progressValue ?? ((index * 17 + 35) % 66 + 30);
        }
        if (this.titleField) {
            this.titleField.text = titleText;
        }
        if (this.subTitle) {
            this.subTitle.text = subText;
        }
        this.refreshLikeButton();
    }

    public getItemIndex(): number {
        return this._itemIndex;
    }

    public getLikeCount(): number {
        return this._likeCount;
    }

    @ClickOn("btnLike")
    protected onLikeClick(evt?: Laya.Event): void {
        evt?.stopPropagation();
        this._likeCount += 1;
        this.refreshLikeButton();
        App.inst.sendAction(
            "DEMO_LOG",
            "@ClickOn(card)",
            `卡片 #${this._itemIndex + 1} 点赞 +1（当前 ${this._likeCount}，已阻止冒泡）`,
            "ok"
        );
    }

    private refreshLikeButton(): void {
        if (this.btnLike) {
            this.btnLike.title = `赞 ${this._likeCount}`;
        }
    }
}
