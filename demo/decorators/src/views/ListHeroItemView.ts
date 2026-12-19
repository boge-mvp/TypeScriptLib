import App = tsCore.App;
import View = tsCore.View;

/**
 * 列表战令子项视图（第 3 种异构模板）
 * 演示 @UIBindView、@Fgui（双 Loader + 文本 + 按钮）及 @ClickOn 阻止冒泡
 */
@UIBindView("res/layout/listHeroItem.json")
export class ListHeroItemView extends View {

    @Fgui("heroIcon")
    private heroIcon!: fgui.GLoader;

    @Fgui("rewardIcon")
    private rewardIcon!: fgui.GLoader;

    @Fgui("title")
    private titleField!: fgui.GTextField;

    @Fgui("rewardText")
    private rewardText!: fgui.GTextField;

    @Fgui("btnClaim")
    private btnClaim!: fgui.GButton;

    private _enhanceLevel: number = 0;
    private _itemIndex: number = -1;

    public setData(index: number, titleText: string, rewardLabel: string): void {
        this._itemIndex = index;
        const heroSym = (index % 6) + 1;
        const rewardSym = ((index + 2) % 6) + 1;
        if (this.heroIcon) {
            this.heroIcon.url = `res/symbols/item_${heroSym}.png`;
        }
        if (this.rewardIcon) {
            this.rewardIcon.url = `res/symbols/item_${rewardSym}.png`;
        }
        if (this.titleField) {
            this.titleField.text = titleText;
        }
        if (this.rewardText) {
            this.rewardText.text = rewardLabel;
        }
        this.refreshClaimButton();
    }

    public getItemIndex(): number {
        return this._itemIndex;
    }

    public getEnhanceLevel(): number {
        return this._enhanceLevel;
    }

    @ClickOn("btnClaim")
    protected onClaimClick(evt?: Laya.Event): void {
        evt?.stopPropagation();
        this._enhanceLevel += 1;
        this.refreshClaimButton();
        App.inst.sendAction(
            "DEMO_LOG",
            "@ClickOn(hero)",
            `战令 #${this._itemIndex + 1} 强化 +1（当前强化 +${this._enhanceLevel}，已阻止冒泡）`,
            "ok"
        );
    }

    private refreshClaimButton(): void {
        if (this.btnClaim) {
            this.btnClaim.title = this._enhanceLevel > 0 ? `强化 +${this._enhanceLevel}` : "强化";
        }
    }
}
