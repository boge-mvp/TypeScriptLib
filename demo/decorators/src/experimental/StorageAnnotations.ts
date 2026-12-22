import {
    CacheClearOptions,
    CacheKeyBuilder,
    CacheOptions,
    PersistOptions,
    StorageKind,
    StoreOptions
} from "./DecoratorTypes";
import { StorageKit } from "./StorageKit";

/**
 * `@Store` 类级存储配置元数据
 */
interface IStoreMeta {
    namespace: string;
    storage: StorageKind;
}

/**
 * `@Persist` 字段级持久化元数据
 */
interface IPersistFieldMeta {
    propertyKey: string | symbol;
    storageKey: string;
    storage?: StorageKind;
    ttl?: number;
    debounceMs?: number;
}

/**
 * 实例级 `@Persist` 字段运行时状态（记录声明时的初始默认值）
 */
interface IPersistRuntimeState {
    hasDefault: boolean;
    defaultValue: unknown;
}

const storeMetaMap: WeakMap<object, IStoreMeta> = new WeakMap();
const persistFieldsMap: WeakMap<object, IPersistFieldMeta[]> = new WeakMap();
const instanceRuntimeMap: WeakMap<object, Map<string | symbol, IPersistRuntimeState>> = new WeakMap();
const constructingConstructors: Set<Function> = new Set();
const inFlightCacheRequests: Map<string, Promise<unknown>> = new Map();

function getStoreMeta(targetOrInstance: object): IStoreMeta | undefined {
    const direct = storeMetaMap.get(targetOrInstance);
    if (direct) {
        return direct;
    }
    const proto = Object.getPrototypeOf(targetOrInstance) as object | null;
    if (proto) {
        const byProto = storeMetaMap.get(proto);
        if (byProto) {
            return byProto;
        }
        const ctor = (proto as { constructor?: Function }).constructor;
        if (ctor) {
            return storeMetaMap.get(ctor);
        }
    }
    return undefined;
}

function resolveEffectiveNamespace(targetOrInstance: object): string {
    const meta = getStoreMeta(targetOrInstance);
    if (meta && meta.namespace.length > 0) {
        return meta.namespace;
    }
    return StorageKit.getDefaultNamespace();
}

function resolveEffectiveStorageKind(targetOrInstance: object, override?: StorageKind): StorageKind {
    if (override) {
        return override;
    }
    const meta = getStoreMeta(targetOrInstance);
    if (meta) {
        return meta.storage;
    }
    return "local";
}

function getOrCreateRuntimeState(
    instance: object,
    propertyKey: string | symbol
): IPersistRuntimeState {
    let fieldMap = instanceRuntimeMap.get(instance);
    if (!fieldMap) {
        fieldMap = new Map<string | symbol, IPersistRuntimeState>();
        instanceRuntimeMap.set(instance, fieldMap);
    }
    let state = fieldMap.get(propertyKey);
    if (!state) {
        state = {
            hasDefault: false,
            defaultValue: undefined
        };
        fieldMap.set(propertyKey, state);
    }
    return state;
}

function isPromiseLike(value: unknown): value is PromiseLike<unknown> {
    if (typeof value !== "object" && typeof value !== "function") {
        return false;
    }
    if (value === null) {
        return false;
    }
    const maybeThen = (value as { then?: unknown }).then;
    return typeof maybeThen === "function";
}

function resolveCacheKey(
    methodName: string,
    keyBuilder: CacheKeyBuilder | undefined,
    args: unknown[],
    namespace: string | undefined
): string {
    let rawKey: string;
    if (typeof keyBuilder === "function") {
        rawKey = keyBuilder(...args);
    } else if (typeof keyBuilder === "string") {
        rawKey = keyBuilder.replace(/\{(\d+)\}/g, (_match, indexStr: string) => {
            const idx = Number(indexStr);
            const val = args[idx];
            return val === undefined || val === null ? "" : String(val);
        });
    } else {
        rawKey = `${methodName}:${JSON.stringify(args)}`;
    }
    return namespace && namespace.length > 0 ? `${namespace}:${rawKey}` : rawKey;
}

function resolveClearPrefix(
    methodName: string,
    keyBuilder: CacheKeyBuilder | undefined,
    namespace: string | undefined
): string {
    const nsPrefix = namespace && namespace.length > 0 ? `${namespace}:` : "";
    if (typeof keyBuilder === "string") {
        const placeholderIdx = keyBuilder.indexOf("{");
        const staticPart = placeholderIdx >= 0 ? keyBuilder.slice(0, placeholderIdx) : keyBuilder;
        return `${nsPrefix}${staticPart}`;
    }
    return nsPrefix.length > 0 ? nsPrefix : `${methodName}:`;
}

function registerStoreClass<T extends Function>(target: T, options: StoreOptions): T {
    const namespace = options.namespace && options.namespace.length > 0
        ? options.namespace
        : (target.name || StorageKit.getDefaultNamespace());
    const storage: StorageKind = options.storage ?? "local";
    const meta: IStoreMeta = { namespace, storage };

    const proxied = new Proxy(target, {
        construct(ctor: Function, args: unknown[], newTarget: Function): object {
            constructingConstructors.add(ctor);
            try {
                return Reflect.construct(ctor, args, newTarget) as object;
            } finally {
                constructingConstructors.delete(ctor);
            }
        }
    }) as T;

    storeMetaMap.set(target, meta);
    storeMetaMap.set(proxied, meta);
    if (target.prototype) {
        storeMetaMap.set(target.prototype, meta);
    }

    const finalProxied = Component({ key: options.key, keyIgnoreCase: false })(
        proxied as unknown as { new (...args: unknown[]): object }
    ) as unknown as T;
    storeMetaMap.set(finalProxied, meta);

    return finalProxied;
}

/**
 * 存储服务类装饰器（支持 `@Store`、`@Store("player")`、`@Store(options)`）
 * 记录命名空间与默认存储介质，并自动注册为 `tsCore.App.inst` 单例 Bean。
 */
export function Store<T extends Function>(target: T): T;
export function Store(namespaceOrOptions?: string | StoreOptions): ClassDecorator;
export function Store(
    targetOrOptions?: Function | string | StoreOptions
): ClassDecorator | Function {
    if (typeof targetOrOptions === "function") {
        return registerStoreClass(targetOrOptions, {});
    }
    const options: StoreOptions = typeof targetOrOptions === "string"
        ? { namespace: targetOrOptions }
        : (targetOrOptions ?? {});
    return <T extends Function>(target: T): T => {
        return registerStoreClass(target, options);
    };
}

function attachPersistProperty(
    target: Object,
    propertyKey: string | symbol,
    options: PersistOptions
): void {
    const storageKey = options.key && options.key.length > 0
        ? options.key
        : String(propertyKey);

    let list = persistFieldsMap.get(target);
    if (!list) {
        list = [];
        persistFieldsMap.set(target, list);
    }
    list.push({
        propertyKey,
        storageKey,
        storage: options.storage,
        ttl: options.ttl,
        debounceMs: options.debounceMs
    });

    Object.defineProperty(target, propertyKey, {
        configurable: true,
        enumerable: true,
        get(this: object): unknown {
            const ns = resolveEffectiveNamespace(this);
            const fullKey = `${ns}:${storageKey}`;
            const kind = resolveEffectiveStorageKind(this, options.storage);
            const state = getOrCreateRuntimeState(this, propertyKey);
            const stored = StorageKit.get<unknown>(fullKey, kind);
            if (stored !== undefined) {
                return stored;
            }
            return state.defaultValue;
        },
        set(this: object, value: unknown): void {
            const state = getOrCreateRuntimeState(this, propertyKey);
            if (!state.hasDefault) {
                state.hasDefault = true;
                state.defaultValue = value;
            }
            if (constructingConstructors.has(this.constructor)) {
                return;
            }
            const ns = resolveEffectiveNamespace(this);
            const fullKey = `${ns}:${storageKey}`;
            const kind = resolveEffectiveStorageKind(this, options.storage);
            StorageKit.set(fullKey, value, kind, options.ttl, options.debounceMs);
        }
    });
}

/**
 * 属性持久化装饰器（支持 `@Persist`、`@Persist("key")`、`@Persist(options)`）
 * 首次初始化时记录字段默认值；读取时按 `${namespace}:${key}` 从 `StorageKit` 加载；写入时同步落盘。
 */
export function Persist(target: Object, propertyKey: string | symbol): void;
export function Persist(keyOrOptions?: string | PersistOptions): PropertyDecorator;
export function Persist(
    targetOrKeyOrOptions?: Object | string | PersistOptions,
    propertyKey?: string | symbol
): PropertyDecorator | void {
    if (
        targetOrKeyOrOptions !== undefined &&
        typeof targetOrKeyOrOptions === "object" &&
        propertyKey !== undefined
    ) {
        attachPersistProperty(targetOrKeyOrOptions, propertyKey, {});
        return;
    }
    const options: PersistOptions = typeof targetOrKeyOrOptions === "string"
        ? { key: targetOrKeyOrOptions }
        : ((targetOrKeyOrOptions as PersistOptions | undefined) ?? {});
    return (target: Object, key: string | symbol): void => {
        attachPersistProperty(target, key, options);
    };
}

/**
 * 清空存储后将实例上的 `@Persist` 字段恢复为声明时的初始默认值
 * @param instance `@Store` 或包含 `@Persist` 字段的实例对象
 */
export function resetStoreInstanceDefaults(instance: object): void {
    let current: object | null = Object.getPrototypeOf(instance) as object | null;
    while (current && current !== Object.prototype) {
        const fields = persistFieldsMap.get(current);
        if (fields) {
            for (const field of fields) {
                const ns = resolveEffectiveNamespace(instance);
                const fullKey = `${ns}:${field.storageKey}`;
                const kind = resolveEffectiveStorageKind(instance, field.storage);
                StorageKit.remove(fullKey, kind);
            }
        }
        current = Object.getPrototypeOf(current) as object | null;
    }
}

/**
 * 方法结果缓存装饰器：命中未过期缓存时直接 `Promise.resolve(cached)`，支持 `syncInFlight` 并发去重
 * @param options 缓存配置项
 */
export function Cache(options?: CacheOptions): MethodDecorator {
    return (
        _target: Object,
        propertyKey: string | symbol,
        descriptor: PropertyDescriptor
    ): PropertyDescriptor => {
        const original = descriptor.value as (...args: unknown[]) => unknown;
        descriptor.value = function (this: object, ...args: unknown[]): Promise<unknown> {
            const storeMeta = getStoreMeta(this);
            const cacheKey = resolveCacheKey(
                String(propertyKey),
                options?.key,
                args,
                storeMeta?.namespace
            );
            const kind = resolveEffectiveStorageKind(this, options?.storage);

            const cached = StorageKit.get<unknown>(cacheKey, kind);
            if (cached !== undefined) {
                return Promise.resolve(cached);
            }

            const syncInFlight = options?.syncInFlight !== false;
            if (syncInFlight) {
                const pending = inFlightCacheRequests.get(cacheKey);
                if (pending) {
                    return pending;
                }
            }

            const promise = Promise.resolve(original.apply(this, args)).then(
                (result: unknown) => {
                    StorageKit.set(cacheKey, result, kind, options?.ttl);
                    if (syncInFlight) {
                        inFlightCacheRequests.delete(cacheKey);
                    }
                    return result;
                },
                (err: unknown) => {
                    if (syncInFlight) {
                        inFlightCacheRequests.delete(cacheKey);
                    }
                    throw err;
                }
            );

            if (syncInFlight) {
                inFlightCacheRequests.set(cacheKey, promise);
            }
            return promise;
        };
        return descriptor;
    };
}

/**
 * 方法缓存刷新装饰器：始终调用原方法，并在成功 resolve 后刷新缓存
 * @param options 缓存配置项
 */
export function CacheRefresh(options?: CacheOptions): MethodDecorator {
    return (
        _target: Object,
        propertyKey: string | symbol,
        descriptor: PropertyDescriptor
    ): PropertyDescriptor => {
        const original = descriptor.value as (...args: unknown[]) => unknown;
        descriptor.value = function (this: object, ...args: unknown[]): Promise<unknown> {
            const storeMeta = getStoreMeta(this);
            const cacheKey = resolveCacheKey(
                String(propertyKey),
                options?.key,
                args,
                storeMeta?.namespace
            );
            const kind = resolveEffectiveStorageKind(this, options?.storage);

            return Promise.resolve(original.apply(this, args)).then((result: unknown) => {
                StorageKit.set(cacheKey, result, kind, options?.ttl);
                return result;
            });
        };
        return descriptor;
    };
}

/**
 * 方法缓存清理装饰器：原方法执行成功（若返回 Promise 则在 `.then` 后）清理指定 `key` 或 `allPrefix` 缓存
 * @param options 缓存清理配置项
 */
export function CacheClear(options?: CacheClearOptions): MethodDecorator {
    return (
        _target: Object,
        propertyKey: string | symbol,
        descriptor: PropertyDescriptor
    ): PropertyDescriptor => {
        const original = descriptor.value as (...args: unknown[]) => unknown;
        descriptor.value = function (this: object, ...args: unknown[]): unknown {
            const storeMeta = getStoreMeta(this);
            const kind = options?.storage ?? storeMeta?.storage;
            const doClear = (): void => {
                if (options?.allPrefix) {
                    const prefix = resolveClearPrefix(
                        String(propertyKey),
                        options.key,
                        storeMeta?.namespace
                    );
                    StorageKit.clearByPrefix(prefix, kind);
                } else if (options?.key !== undefined) {
                    const cacheKey = resolveCacheKey(
                        String(propertyKey),
                        options.key,
                        args,
                        storeMeta?.namespace
                    );
                    StorageKit.remove(cacheKey, kind ?? "local");
                }
            };

            const result = original.apply(this, args);
            if (isPromiseLike(result)) {
                return result.then((val: unknown) => {
                    doClear();
                    return val;
                });
            }
            doClear();
            return result;
        };
        return descriptor;
    };
}
