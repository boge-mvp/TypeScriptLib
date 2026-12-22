import App = tsCore.App;
import View = tsCore.View;

import { getHttpDefaults } from "../experimental/ConfigAnnotations";
import { StorageKit } from "../experimental/StorageKit";
import { resetStoreInstanceDefaults } from "../experimental/StorageAnnotations";
import { DemoNetworkConfig } from "../services/DemoNetworkConfig";
import { PlayerStore } from "../services/PlayerStore";
import { IUserProfile, UserApiService } from "../services/UserApiService";

/**
 * Tab 9：@Config / @HttpClient & @Store 声明式网络与存储演示面板
 */
@UIBindView("res/layout/networkStoragePanel.json")
export class NetworkStoragePanel extends View {

    @Fgui("statusText")
    private statusText!: fgui.GTextField;

    @Resource
    private demoNetworkConfig!: DemoNetworkConfig;

    @Resource
    private userApiService!: UserApiService;

    @Resource
    private playerStore!: PlayerStore;

    private _lastUser: Nullable<IUserProfile> = null;
    private _cacheHitCount: number = 0;
    private _renameCount: number = 0;
    private _lastAction: string = "点击上方按钮测试 @Config / @HttpClient / @Cache / @Persist";

    protected override onConstruct(): void {
        super.onConstruct();
        this.refreshStatus();
    }

    @ClickOn("btnGetUser")
    protected onGetUserClick(): void {
        const beforeHits = this.demoNetworkConfig ? this.demoNetworkConfig.networkHitCount : 0;
        this.userApiService.fetchUser("1001", "v1", "trace-demo")
            .then((user) => {
                const afterHits = this.demoNetworkConfig ? this.demoNetworkConfig.networkHitCount : 0;
                const fromCache = afterHits === beforeHits;
                if (fromCache) {
                    this._cacheHitCount += 1;
                }
                this._lastUser = user;
                this._lastAction = fromCache
                    ? `GET 命中 @Cache（0 发包）: ${user.name} Lv.${user.level}`
                    : `GET 穿透网络发包 #${afterHits}: ${user.name} Lv.${user.level}`;
                this.refreshStatus();
                App.inst.sendAction(
                    "DEMO_LOG",
                    fromCache ? "@Cache" : "@Get",
                    this._lastAction,
                    fromCache ? "ok" : "info"
                );
            })
            .catch((err: unknown) => {
                this._lastAction = `GET 失败: ${String(err)}`;
                this.refreshStatus();
            });
    }

    @ClickOn("btnPostRename")
    protected onPostRenameClick(): void {
        this._renameCount += 1;
        const nextName = `Knight-${this._renameCount}`;
        this.userApiService.renameUser("1001", { name: nextName })
            .then((user) => {
                this._lastUser = user;
                this.playerStore?.rename(user.name);
                this._lastAction = `POST 改名并 @CacheClear: ${user.name} (下次 GET 将重发包)`;
                this.refreshStatus();
                App.inst.sendAction("DEMO_LOG", "@Post+@CacheClear", this._lastAction, "warn");
            })
            .catch((err: unknown) => {
                this._lastAction = `POST 失败: ${String(err)}`;
                this.refreshStatus();
            });
    }

    @ClickOn("btnPutLevel")
    protected onPutLevelClick(): void {
        this.userApiService.levelUpUser("1001", { delta: 1 })
            .then((user) => {
                this._lastUser = user;
                this._lastAction = `PUT 升级并 @CacheRefresh: ${user.name} Lv.${user.level}`;
                this.refreshStatus();
                App.inst.sendAction("DEMO_LOG", "@Put+@CacheRefresh", this._lastAction, "ok");
            })
            .catch((err: unknown) => {
                this._lastAction = `PUT 失败: ${String(err)}`;
                this.refreshStatus();
            });
    }

    @ClickOn("btnAddGold")
    protected onAddGoldClick(): void {
        if (!this.playerStore) return;
        const nextGold = this.playerStore.addGold(10);
        this._lastAction = `@Persist 写入 LocalStorage: gold=${nextGold} (刷新页面仍保留)`;
        this.refreshStatus();
        App.inst.sendAction("DEMO_LOG", "@Persist", this._lastAction, "ok");
    }

    @ClickOn("btnResetStorage")
    protected onResetStorageClick(): void {
        const cleared = StorageKit.clearByPrefix("dec_demo:");
        if (this.playerStore) {
            resetStoreInstanceDefaults(this.playerStore);
        }
        this._cacheHitCount = 0;
        this._lastUser = null;
        this._lastAction = `已清空前缀 dec_demo: (${cleared} 项) 并还原 @Persist 默认值`;
        this.refreshStatus();
        App.inst.sendAction("DEMO_LOG", "StorageKit", this._lastAction, "warn");
    }

    private refreshStatus(): void {
        if (!this.statusText) return;
        const defaults = getHttpDefaults();
        const baseUrl = defaults.baseUrl || "-";
        const netHits = this.demoNetworkConfig ? this.demoNetworkConfig.networkHitCount : 0;
        const lastReq = this.demoNetworkConfig?.lastRequest
            ? `${this.demoNetworkConfig.lastRequest.method} ${this.demoNetworkConfig.lastRequest.url}`
            : "尚未发起请求";
        const userSummary = this._lastUser
            ? `${this._lastUser.name} (Lv.${this._lastUser.level})`
            : "未加载";
        const gold = this.playerStore ? this.playerStore.gold : 0;
        const nick = this.playerStore ? this.playerStore.nickname : "-";

        this.statusText.text = [
            `[@Config] baseUrl=${baseUrl} | ns=${StorageKit.getDefaultNamespace()}`,
            `[网络统计] 真实发包: ${netHits} 次 | @Cache 命中: ${this._cacheHitCount} 次`,
            `[最近请求] ${lastReq}`,
            `[用户档案] ${userSummary}`,
            `[@Store/@Persist] gold=${gold} | nickname=${nick}`,
            `[最近操作] ${this._lastAction}`
        ].join("\n");
    }
}
