import { Persist, Store } from "../experimental/StorageAnnotations";

/**
 * 玩家持久化状态仓库
 * 验证 @Store 与 @Persist（local / memory 双介质与自动读写）
 */
@Store("player")
export class PlayerStore {

    @Persist("gold")
    public gold: number = 100;

    @Persist({ key: "nickname" })
    public nickname: string = "Hero";

    @Persist({ key: "sessionNotes", storage: "memory" })
    public sessionNotes: string = "ready";

    /**
     * 增减金币并返回更新后的金币数
     */
    public addGold(delta: number): number {
        this.gold += delta;
        return this.gold;
    }

    /**
     * 更新玩家昵称并返回最新昵称
     */
    public rename(name: string): string {
        const trimmed = name.trim();
        if (trimmed.length > 0) {
            this.nickname = trimmed;
        }
        return this.nickname;
    }
}
