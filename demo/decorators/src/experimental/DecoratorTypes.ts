/**
 * HTTP 请求方法类型
 */
export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

/**
 * HTTP 响应体解析类型
 */
export type HttpResponseType = "json" | "text" | "arraybuffer";

/**
 * 存储介质类型（内存存储或本地持久化存储）
 */
export type StorageKind = "memory" | "local";

/**
 * HTTP 请求头提供器（静态键值表或动态生成函数）
 */
export type HttpHeadersProvider = Record<string, string> | (() => Record<string, string>);

/**
 * 全局 HTTP 默认配置
 */
export interface HttpDefaultsConfig {
    /** 基础请求地址 */
    baseUrl?: string;
    /** 请求超时时间（毫秒） */
    timeout?: number;
    /** 默认响应体解析类型 */
    responseType?: HttpResponseType;
    /** 默认请求头配置或提供器 */
    headers?: HttpHeadersProvider;
}

/**
 * 全局存储默认配置
 */
export interface StorageDefaultsConfig {
    /** 默认命名空间前缀 */
    namespace?: string;
    /** 默认过期时间（毫秒，0 表示永不过期） */
    defaultTtl?: number;
    /** 默认防抖写入延迟（毫秒，0 表示立即写入） */
    debounceMs?: number;
}

/**
 * `@Configuration` 配置类选项
 */
export interface ConfigOptions {
    /** 配置加载优先级（数值越小越优先） */
    order?: number;
    /** HTTP 全局默认配置 */
    http?: HttpDefaultsConfig;
    /** 存储全局默认配置 */
    storage?: StorageDefaultsConfig;
}

/**
 * `@HttpClient` 类装饰器选项
 */
export interface HttpClientOptions {
    /** 客户端基础请求地址 */
    baseUrl?: string;
    /** 客户端默认超时时间（毫秒） */
    timeout?: number;
    /** 客户端默认响应体解析类型 */
    responseType?: HttpResponseType;
    /** 客户端默认请求头配置或提供器 */
    headers?: HttpHeadersProvider;
    /** 注册到容器时的 Bean 键名 */
    key?: string;
    /** Bean 键名匹配是否忽略大小写 */
    keyIgnoreCase?: boolean;
}

/**
 * `@HttpRequest` 方法装饰器选项
 */
export interface HttpRequestOptions {
    /** HTTP 请求方法 */
    method?: HttpMethod;
    /** 请求相对路径 */
    path?: string;
    /** 单次请求超时时间（毫秒） */
    timeout?: number;
    /** 单次请求响应体解析类型 */
    responseType?: HttpResponseType;
    /** 单次请求附加请求头配置或提供器 */
    headers?: HttpHeadersProvider;
}

/**
 * `@Store` 存储服务类装饰器选项
 */
export interface StoreOptions {
    /** 存储命名空间 */
    namespace?: string;
    /** 存储介质类型 */
    storage?: StorageKind;
    /** 注册到容器时的 Bean 键名 */
    key?: string;
    /** Bean 键名匹配是否忽略大小写 */
    keyIgnoreCase?: boolean;
}

/**
 * `@Persist` 属性持久化装饰器选项
 */
export interface PersistOptions {
    /** 持久化键名（默认使用属性名） */
    key?: string;
    /** 存储介质类型 */
    storage?: StorageKind;
    /** 过期时间（毫秒，0 表示永不过期） */
    ttl?: number;
    /** 防抖写入延迟（毫秒，0 表示立即写入） */
    debounceMs?: number;
}

/**
 * 缓存键构建器（静态键名或基于方法参数的动态构建函数）
 */
export type CacheKeyBuilder = string | ((...args: unknown[]) => string);

/**
 * `@Cacheable` 方法缓存装饰器选项
 */
export interface CacheOptions {
    /** 缓存键或键构建器 */
    key?: CacheKeyBuilder;
    /** 存储介质类型 */
    storage?: StorageKind;
    /** 缓存过期时间（毫秒，0 表示永不过期） */
    ttl?: number;
    /** 是否合并并发中的相同在途请求 */
    syncInFlight?: boolean;
}

/**
 * `@CacheEvict` 缓存清理装饰器选项
 */
export interface CacheClearOptions {
    /** 待清理的缓存键或键构建器 */
    key?: CacheKeyBuilder;
    /** 存储介质类型 */
    storage?: StorageKind;
    /** 是否按当前前缀清理全部匹配缓存 */
    allPrefix?: boolean;
}
