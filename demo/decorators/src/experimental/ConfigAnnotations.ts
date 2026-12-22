import { ConfigOptions, HttpDefaultsConfig, HttpHeadersProvider } from "./DecoratorTypes";
import { StorageKit } from "./StorageKit";

/**
 * 配置类实例最小契约
 */
interface IConfigInstance {
    init?: () => void;
}

/**
 * 已注册的 `@Config` 配置项元数据
 */
interface IConfigRegistration {
    target: Function;
    options: ConfigOptions;
    seq: number;
}

/**
 * 模块级全局网络默认配置注册表
 */
const NetworkDefaultsRegistry: HttpDefaultsConfig = {};

/**
 * 已注册的 `@Config` 配置类列表
 */
const configRegistrations: IConfigRegistration[] = [];

/**
 * 已完成初始化的配置类集合（用于 `applyConfigDecorators` 幂等保护）
 */
const initializedConfigClasses: Set<Function> = new Set<Function>();

let registrationSeq: number = 0;

/**
 * 解析静态或动态请求头提供器为键值对象
 * @param provider 请求头配置或动态提供器
 */
export function resolveHttpHeadersProvider(provider?: HttpHeadersProvider): Record<string, string> {
    if (!provider) {
        return {};
    }
    if (typeof provider === "function") {
        return provider();
    }
    return { ...provider };
}

/**
 * 合并两个请求头提供器（支持静态对象与动态函数组合）
 * @param base 基础请求头提供器
 * @param incoming 覆盖请求头提供器
 */
export function mergeHttpHeaderProviders(
    base?: HttpHeadersProvider,
    incoming?: HttpHeadersProvider
): HttpHeadersProvider | undefined {
    if (!base) {
        return incoming;
    }
    if (!incoming) {
        return base;
    }
    if (typeof base === "function" || typeof incoming === "function") {
        return (): Record<string, string> => ({
            ...resolveHttpHeadersProvider(base),
            ...resolveHttpHeadersProvider(incoming)
        });
    }
    return {
        ...base,
        ...incoming
    };
}

/**
 * 获取当前全局合并后的 HTTP 默认配置（只读视图）
 */
export function getHttpDefaults(): Readonly<HttpDefaultsConfig> {
    return { ...NetworkDefaultsRegistry };
}

/**
 * 合并并更新全局 HTTP 默认配置
 * @param cfg 待合并的 HTTP 默认配置
 */
export function setHttpDefaults(cfg: HttpDefaultsConfig): void {
    if (cfg.baseUrl !== undefined) {
        NetworkDefaultsRegistry.baseUrl = cfg.baseUrl;
    }
    if (cfg.timeout !== undefined) {
        NetworkDefaultsRegistry.timeout = cfg.timeout;
    }
    if (cfg.responseType !== undefined) {
        NetworkDefaultsRegistry.responseType = cfg.responseType;
    }
    if (cfg.headers !== undefined) {
        NetworkDefaultsRegistry.headers = mergeHttpHeaderProviders(
            NetworkDefaultsRegistry.headers,
            cfg.headers
        );
    }
}

function registerConfigClass(target: Function, options: ConfigOptions): void {
    const existing = configRegistrations.find((item) => item.target === target);
    if (existing) {
        existing.options = options;
        return;
    }
    configRegistrations.push({
        target,
        options,
        seq: registrationSeq++
    });
}

function resolveConfigClassName(target: Function): string {
    return target.name && target.name.length > 0
        ? target.name
        : `AnonymousConfig_${registrationSeq}`;
}

/**
 * 配置类装饰器（支持 `@Config` 无参或 `@Config(options)`）
 * 登记配置类及加载优先级，在 `applyConfigDecorators()` 执行时按 `order` 升序初始化。
 */
export function Config<T extends Function>(target: T): T;
export function Config(options?: ConfigOptions): ClassDecorator;
export function Config(
    targetOrOptions?: Function | ConfigOptions
): ClassDecorator | Function {
    if (typeof targetOrOptions === "function") {
        registerConfigClass(targetOrOptions, {});
        return targetOrOptions;
    }
    const options: ConfigOptions = targetOrOptions ?? {};
    return <T extends Function>(target: T): T => {
        registerConfigClass(target, options);
        return target;
    };
}

/**
 * 按 `order` 升序执行所有已注册 `@Config` 配置类的初始化（幂等保护，同一配置类仅初始化一次）：
 * 1. 合并 `options.http` 至 `NetworkDefaultsRegistry`；
 * 2. 若存在 `options.storage`，调用 `StorageKit.configureDefaults(options.storage)`；
 * 3. 实例化配置类并注册进 `tsCore.App.inst.addBean(className, inst, false)`（若尚未注册）；
 * 4. 若实例存在 `init()` 方法则立即调用。
 */
export function applyConfigDecorators(): void {
    if (!tsCore.App.inst) {
        (tsCore.App as unknown as { _init?: () => void })._init?.();
    }
    const sorted = configRegistrations
        .slice()
        .sort((a, b) => (a.options.order ?? 0) - (b.options.order ?? 0) || a.seq - b.seq);

    for (const entry of sorted) {
        if (initializedConfigClasses.has(entry.target)) {
            continue;
        }
        initializedConfigClasses.add(entry.target);

        if (entry.options.http) {
            setHttpDefaults(entry.options.http);
        }

        if (entry.options.storage) {
            StorageKit.configureDefaults(entry.options.storage);
        }

        const className = resolveConfigClassName(entry.target);
        let inst: IConfigInstance | null | undefined = tsCore.App.inst.hasBean(className)
            ? tsCore.App.inst.getBean<IConfigInstance>(className)
            : undefined;

        if (!inst) {
            const Ctor = entry.target as unknown as new () => IConfigInstance;
            inst = new Ctor();
            tsCore.App.inst.addBean(className, inst, true);
            const lowerKey = className.charAt(0).toLowerCase() + className.slice(1);
            if (lowerKey !== className && !tsCore.App.inst.hasBean(lowerKey)) {
                tsCore.App.inst.addBean(lowerKey, inst, true);
            }
        }

        if (typeof inst.init === "function") {
            inst.init();
        }
    }
}
