import { StorageDefaultsConfig, StorageKind } from "./DecoratorTypes";

/**
 * 存储信封内部结构（模块私有，不对外导出）
 */
interface IStorageEnvelope {
    /** 实际存储的数据载荷 */
    v: unknown;
    /** 过期时间戳（毫秒，0 表示永不过期） */
    exp: number;
}

/**
 * 统一存储工具类
 * 支持内存存储（memory）与本地持久化存储（local，优先使用 Laya.LocalStorage 并回退至 window.localStorage），
 * 提供 TTL 自动过期、防抖延迟写入与按前缀批量清理能力。
 */
export class StorageKit {

    private static _defaultNamespace: string = "app_store";
    private static _defaultTtl: number = 0;
    private static _defaultDebounceMs: number = 0;

    private static readonly _memoryStore: Map<string, string> = new Map<string, string>();
    private static readonly _debounceTimers: Map<string, number> = new Map<string, number>();

    /**
     * 更新全局存储默认配置
     * @param options 存储默认配置项
     */
    public static configureDefaults(options: StorageDefaultsConfig): void {
        if (options.namespace !== undefined) {
            StorageKit._defaultNamespace = options.namespace;
        }
        if (options.defaultTtl !== undefined) {
            StorageKit._defaultTtl = Math.max(0, options.defaultTtl);
        }
        if (options.debounceMs !== undefined) {
            StorageKit._defaultDebounceMs = Math.max(0, options.debounceMs);
        }
    }

    /**
     * 获取当前默认命名空间
     */
    public static getDefaultNamespace(): string {
        return StorageKit._defaultNamespace;
    }

    /**
     * 获取当前默认过期时间（毫秒）
     */
    public static getDefaultTtl(): number {
        return StorageKit._defaultTtl;
    }

    /**
     * 获取当前默认防抖写入延迟（毫秒）
     */
    public static getDefaultDebounceMs(): number {
        return StorageKit._defaultDebounceMs;
    }

    /**
     * 读取指定键的值（自动校验 TTL 并在过期时删除）
     * @param fullKey 完整存储键名
     * @param kind 存储介质类型
     * @param defaultValue 键不存在或已过期时返回的默认值
     */
    public static get<T>(fullKey: string, kind: StorageKind, defaultValue?: T): T | undefined {
        const raw = StorageKit.readRaw(fullKey, kind);
        if (raw === undefined) {
            return defaultValue;
        }

        const envelope = StorageKit.parseEnvelope(raw);
        if (envelope === undefined) {
            return defaultValue;
        }

        if (envelope.exp > 0 && Date.now() > envelope.exp) {
            StorageKit.remove(fullKey, kind);
            return defaultValue;
        }

        return envelope.v as T;
    }

    /**
     * 写入指定键的值（支持 TTL 过期与防抖延迟落盘）
     * @param fullKey 完整存储键名
     * @param value 要存储的值
     * @param kind 存储介质类型
     * @param ttlMs 过期时间（毫秒，未传时使用全局默认 TTL，<=0 表示永不过期）
     * @param debounceMs 防抖延迟（毫秒，未传时使用全局默认防抖延迟）
     */
    public static set<T>(
        fullKey: string,
        value: T,
        kind: StorageKind,
        ttlMs?: number,
        debounceMs?: number
    ): void {
        const effectiveTtl = ttlMs !== undefined ? ttlMs : StorageKit._defaultTtl;
        const exp = effectiveTtl > 0 ? Date.now() + effectiveTtl : 0;
        const envelope: IStorageEnvelope = { v: value, exp };
        const serialized = JSON.stringify(envelope);

        if (kind === "memory") {
            StorageKit._memoryStore.set(fullKey, serialized);
            return;
        }

        // 先刷新内存快照，保证同页面连续读写立刻读到最新值
        StorageKit._memoryStore.set(fullKey, serialized);
        StorageKit.cancelDebounceTimer(fullKey);

        const effectiveDebounce = debounceMs !== undefined ? debounceMs : StorageKit._defaultDebounceMs;
        if (effectiveDebounce > 0 && typeof window !== "undefined") {
            const timerId = window.setTimeout(() => {
                StorageKit._debounceTimers.delete(fullKey);
                StorageKit.writeLocalRaw(fullKey, serialized);
            }, effectiveDebounce);
            StorageKit._debounceTimers.set(fullKey, timerId);
            return;
        }

        StorageKit.writeLocalRaw(fullKey, serialized);
    }

    /**
     * 移除指定键（同步取消待执行的防抖写入任务）
     * @param fullKey 完整存储键名
     * @param kind 存储介质类型
     */
    public static remove(fullKey: string, kind: StorageKind): void {
        if (kind === "memory") {
            StorageKit._memoryStore.delete(fullKey);
            return;
        }

        StorageKit.cancelDebounceTimer(fullKey);
        StorageKit._memoryStore.delete(fullKey);
        StorageKit.removeLocalRaw(fullKey);
    }

    /**
     * 按前缀批量清理存储键并返回清理条数
     * @param prefix 键名前缀
     * @param kind 指定存储介质类型（不传时同时清理 memory 与 local）
     */
    public static clearByPrefix(prefix: string, kind?: StorageKind): number {
        const clearedKeys = new Set<string>();

        if (kind === undefined || kind === "memory" || kind === "local") {
            const memKeys = Array.from(StorageKit._memoryStore.keys());
            for (const key of memKeys) {
                if (key.startsWith(prefix)) {
                    StorageKit._memoryStore.delete(key);
                    clearedKeys.add(key);
                }
            }
        }

        if (kind === undefined || kind === "local") {
            const timerKeys = Array.from(StorageKit._debounceTimers.keys());
            for (const key of timerKeys) {
                if (key.startsWith(prefix)) {
                    StorageKit.cancelDebounceTimer(key);
                    clearedKeys.add(key);
                }
            }

            const localKeys = StorageKit.collectLocalKeysByPrefix(prefix);
            for (const key of localKeys) {
                StorageKit.removeLocalRaw(key);
                clearedKeys.add(key);
            }
        }

        return clearedKeys.size;
    }

    private static readRaw(fullKey: string, kind: StorageKind): string | undefined {
        if (kind === "memory") {
            return StorageKit._memoryStore.get(fullKey);
        }

        // 若存在未落盘的防抖写入，优先返回内存快照中的最新值
        if (StorageKit._debounceTimers.has(fullKey)) {
            return StorageKit._memoryStore.get(fullKey);
        }

        const localVal = StorageKit.readLocalRaw(fullKey);
        if (localVal !== undefined) {
            return localVal;
        }

        return StorageKit._memoryStore.get(fullKey);
    }

    private static parseEnvelope(raw: string): IStorageEnvelope | undefined {
        try {
            const parsed: unknown = JSON.parse(raw);
            if (typeof parsed !== "object" || parsed === null) {
                return undefined;
            }
            const record = parsed as { v?: unknown; exp?: unknown };
            const exp = typeof record.exp === "number" ? record.exp : 0;
            return {
                v: record.v,
                exp
            };
        } catch {
            return undefined;
        }
    }

    private static cancelDebounceTimer(fullKey: string): void {
        const timerId = StorageKit._debounceTimers.get(fullKey);
        if (timerId !== undefined) {
            if (typeof window !== "undefined") {
                window.clearTimeout(timerId);
            }
            StorageKit._debounceTimers.delete(fullKey);
        }
    }

    private static readLocalRaw(fullKey: string): string | undefined {
        try {
            if (typeof Laya !== "undefined" && Laya.LocalStorage && Laya.LocalStorage.support) {
                const value = Laya.LocalStorage.getItem(fullKey);
                return value !== null && value !== undefined ? value : undefined;
            }
            if (typeof window !== "undefined" && window.localStorage) {
                const value = window.localStorage.getItem(fullKey);
                return value !== null ? value : undefined;
            }
        } catch {
            return undefined;
        }
        return undefined;
    }

    private static writeLocalRaw(fullKey: string, value: string): void {
        try {
            if (typeof Laya !== "undefined" && Laya.LocalStorage && Laya.LocalStorage.support) {
                Laya.LocalStorage.setItem(fullKey, value);
                return;
            }
            if (typeof window !== "undefined" && window.localStorage) {
                window.localStorage.setItem(fullKey, value);
            }
        } catch {
            // 忽略存储配额溢出或隐私模式异常
        }
    }

    private static removeLocalRaw(fullKey: string): void {
        try {
            if (typeof Laya !== "undefined" && Laya.LocalStorage && Laya.LocalStorage.support) {
                Laya.LocalStorage.removeItem(fullKey);
                return;
            }
            if (typeof window !== "undefined" && window.localStorage) {
                window.localStorage.removeItem(fullKey);
            }
        } catch {
            // 忽略存储访问异常
        }
    }

    private static collectLocalKeysByPrefix(prefix: string): string[] {
        const matched: string[] = [];
        try {
            if (typeof window !== "undefined" && window.localStorage) {
                const len = window.localStorage.length;
                for (let i = 0; i < len; i++) {
                    const key = window.localStorage.key(i);
                    if (key !== null && key.startsWith(prefix)) {
                        matched.push(key);
                    }
                }
            }
        } catch {
            // 忽略存储遍历异常
        }
        return matched;
    }
}
