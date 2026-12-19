/**
 * 精准 key 注册验证服务 (keyIgnoreCase = false)
 * 仅可通过 @Resource("customKeyService") 精确注入；@Resource("CustomKeyService") 将返回 undefined
 */
@Component({ key: "customKeyService", keyIgnoreCase: false })
export class KeyedCacheService {

    public readonly serviceTag: string = "KeyedCacheService(keyIgnoreCase=false)";
    private readonly _store: Map<string, string> = new Map<string, string>();

    public setItem(key: string, value: string): void {
        this._store.set(key, value);
    }

    public getItem(key: string): Nullable<string> {
        return this._store.get(key);
    }

    public hasItem(key: string): boolean {
        return this._store.has(key);
    }

    public removeItem(key: string): boolean {
        return this._store.delete(key);
    }

    public clear(): void {
        this._store.clear();
    }

    public get size(): number {
        return this._store.size;
    }

    public entries(): Array<[string, string]> {
        return Array.from(this._store.entries());
    }
}
