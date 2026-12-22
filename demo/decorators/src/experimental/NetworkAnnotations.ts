import { getHttpDefaults, resolveHttpHeadersProvider } from "./ConfigAnnotations";
import { HttpClientOptions, HttpMethod, HttpRequestOptions } from "./DecoratorTypes";

/**
 * 路径参数元数据
 */
interface IPathParamMeta {
    index: number;
    name: string;
}

/**
 * 查询参数元数据
 */
interface IQueryParamMeta {
    index: number;
    name?: string;
}

/**
 * 请求头参数元数据
 */
interface IHeaderParamMeta {
    index: number;
    name: string;
}

/**
 * 方法级 HTTP 参数绑定元数据
 */
interface IMethodParamMeta {
    paths: IPathParamMeta[];
    queries: IQueryParamMeta[];
    bodyIndex?: number;
    headers: IHeaderParamMeta[];
}

/**
 * 存储每个原型对象上各方法的参数元数据
 */
const methodParamMetaMap: WeakMap<object, Map<string | symbol, IMethodParamMeta>> = new WeakMap();

/**
 * 存储 `@HttpClient` 类/原型上的客户端配置
 */
const httpClientOptionsMap: WeakMap<object, HttpClientOptions> = new WeakMap();

function getOrCreateMethodMeta(target: object, propertyKey: string | symbol): IMethodParamMeta {
    let protoMap = methodParamMetaMap.get(target);
    if (!protoMap) {
        protoMap = new Map<string | symbol, IMethodParamMeta>();
        methodParamMetaMap.set(target, protoMap);
    }
    let meta = protoMap.get(propertyKey);
    if (!meta) {
        meta = {
            paths: [],
            queries: [],
            headers: []
        };
        protoMap.set(propertyKey, meta);
    }
    return meta;
}

function getMethodMeta(target: object, propertyKey: string | symbol): IMethodParamMeta | undefined {
    let current: object | null = target;
    while (current && current !== Object.prototype) {
        const protoMap = methodParamMetaMap.get(current);
        const meta = protoMap?.get(propertyKey);
        if (meta) {
            return meta;
        }
        current = Object.getPrototypeOf(current) as object | null;
    }
    return undefined;
}

function getClientOptions(instanceOrProto: object): HttpClientOptions {
    const direct = httpClientOptionsMap.get(instanceOrProto);
    if (direct) {
        return direct;
    }
    const proto = Object.getPrototypeOf(instanceOrProto) as object | null;
    if (proto) {
        const byProto = httpClientOptionsMap.get(proto);
        if (byProto) {
            return byProto;
        }
        const ctor = (proto as { constructor?: Function }).constructor;
        if (ctor) {
            const byCtor = httpClientOptionsMap.get(ctor);
            if (byCtor) {
                return byCtor;
            }
        }
    }
    return {};
}

function isAbsoluteUrl(url: string): boolean {
    return /^https?:\/\//i.test(url);
}

function joinUrlSegments(base: string, segment: string): string {
    if (!base) {
        return segment;
    }
    if (!segment) {
        return base;
    }
    if (isAbsoluteUrl(segment)) {
        return segment;
    }
    const cleanBase = base.endsWith("/") ? base.slice(0, -1) : base;
    const cleanSeg = segment.startsWith("/") ? segment.slice(1) : segment;
    return cleanSeg.length > 0 ? `${cleanBase}/${cleanSeg}` : cleanBase;
}

function buildFinalUrl(
    baseUrl: string,
    pathTemplate: string,
    meta: IMethodParamMeta | undefined,
    args: unknown[]
): string {
    let resolvedPath = pathTemplate;
    if (meta && meta.paths.length > 0) {
        for (const p of meta.paths) {
            const rawVal = args[p.index];
            const encoded = encodeURIComponent(rawVal === undefined || rawVal === null ? "" : String(rawVal));
            resolvedPath = resolvedPath.replace(new RegExp(`\\{${escapeRegExp(p.name)}\\}`, "g"), encoded);
        }
    }

    let fullUrl = joinUrlSegments(baseUrl, resolvedPath);

    if (meta && meta.queries.length > 0) {
        const queryPairs: string[] = [];
        for (const q of meta.queries) {
            const val = args[q.index];
            if (val === undefined || val === null) {
                continue;
            }
            if (q.name !== undefined) {
                queryPairs.push(`${encodeURIComponent(q.name)}=${encodeURIComponent(String(val))}`);
            } else if (typeof val === "object") {
                const record = val as Record<string, unknown>;
                for (const key of Object.keys(record)) {
                    const itemVal = record[key];
                    if (itemVal !== undefined && itemVal !== null) {
                        queryPairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(itemVal))}`);
                    }
                }
            }
        }
        if (queryPairs.length > 0) {
            const separator = fullUrl.indexOf("?") >= 0 ? "&" : "?";
            fullUrl = `${fullUrl}${separator}${queryPairs.join("&")}`;
        }
    }

    return fullUrl;
}

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toHttpUtilsHeaders(headerRecord: Record<string, string>): string[] {
    const result: string[] = [];
    for (const key of Object.keys(headerRecord)) {
        result.push(key, headerRecord[key]);
    }
    return result;
}

function executeHttpRequest(
    instance: object,
    propertyKey: string | symbol,
    options: HttpRequestOptions,
    args: unknown[]
): Promise<unknown> {
    const defaults = getHttpDefaults();
    const clientOpts = getClientOptions(instance);
    const meta = getMethodMeta(instance, propertyKey);

    const effectiveBase = joinUrlSegments(defaults.baseUrl ?? "", clientOpts.baseUrl ?? "");
    const finalUrl = buildFinalUrl(effectiveBase, options.path ?? "", meta, args);

    const mergedHeaders: Record<string, string> = {
        ...resolveHttpHeadersProvider(defaults.headers),
        ...resolveHttpHeadersProvider(clientOpts.headers),
        ...resolveHttpHeadersProvider(options.headers)
    };

    if (meta && meta.headers.length > 0) {
        for (const h of meta.headers) {
            const val = args[h.index];
            if (val !== undefined && val !== null) {
                mergedHeaders[h.name] = String(val);
            }
        }
    }

    const headerArray = toHttpUtilsHeaders(mergedHeaders);
    const timeout = options.timeout ?? clientOpts.timeout ?? defaults.timeout;
    const responseType = options.responseType ?? clientOpts.responseType ?? defaults.responseType;
    const method: string = (options.method ?? "GET").toLowerCase();
    const hasBody = meta !== undefined && meta.bodyIndex !== undefined;
    const bodyValue = hasBody && meta.bodyIndex !== undefined ? args[meta.bodyIndex] : undefined;

    return new Promise<unknown>((resolve, reject) => {
        const http = tsCore.HTTPUtils.create()
            .setUrl(finalUrl)
            .setMethod(method);

        if (timeout !== undefined) {
            http.setOvertime(timeout);
        }
        if (responseType !== undefined) {
            http.setResponseType(responseType);
        }
        if (headerArray.length > 0) {
            http.setHeaders(headerArray);
        }
        if (hasBody && bodyValue !== undefined) {
            http.setData(bodyValue);
        }

        http
            .onComplete((res) => {
                resolve(res);
            })
            .onError((err) => {
                const errorObj = err instanceof Error
                    ? err
                    : new Error(typeof err === "string" ? err : JSON.stringify(err));
                reject(errorObj);
            })
            .onTimeout(() => {
                reject(new Error(`HTTP request timeout: ${method.toUpperCase()} ${finalUrl}`));
            })
            .call();
    });
}

/**
 * 路径参数装饰器：将方法参数绑定至 URL 路径中的 `{name}` 占位符
 * @param name 路径占位符名称
 */
export function Path(name: string): ParameterDecorator {
    return (target: Object, propertyKey: string | symbol | undefined, parameterIndex: number): void => {
        if (propertyKey === undefined) {
            return;
        }
        const meta = getOrCreateMethodMeta(target, propertyKey);
        meta.paths.push({ index: parameterIndex, name });
    };
}

/**
 * 查询参数装饰器：指定 `name` 时绑定单个查询参数；省略 `name` 时展开对象字段为查询参数
 * @param name 可选查询参数名
 */
export function Query(name?: string): ParameterDecorator {
    return (target: Object, propertyKey: string | symbol | undefined, parameterIndex: number): void => {
        if (propertyKey === undefined) {
            return;
        }
        const meta = getOrCreateMethodMeta(target, propertyKey);
        meta.queries.push({ index: parameterIndex, name });
    };
}

/**
 * 请求体参数装饰器（支持 `@Body` 与 `@Body()` 两种用法）
 */
export function Body(target: Object, propertyKey: string | symbol | undefined, parameterIndex: number): void;
export function Body(): ParameterDecorator;
export function Body(
    target?: Object,
    propertyKey?: string | symbol,
    parameterIndex?: number
): ParameterDecorator | void {
    if (target !== undefined && propertyKey !== undefined && typeof parameterIndex === "number") {
        const meta = getOrCreateMethodMeta(target, propertyKey);
        meta.bodyIndex = parameterIndex;
        return;
    }
    return (t: Object, key: string | symbol | undefined, index: number): void => {
        if (key === undefined) {
            return;
        }
        const meta = getOrCreateMethodMeta(t, key);
        meta.bodyIndex = index;
    };
}

/**
 * 请求头参数装饰器：将方法参数值写入指定 HTTP 请求头
 * @param name 请求头名称
 */
export function Header(name: string): ParameterDecorator {
    return (target: Object, propertyKey: string | symbol | undefined, parameterIndex: number): void => {
        if (propertyKey === undefined) {
            return;
        }
        const meta = getOrCreateMethodMeta(target, propertyKey);
        meta.headers.push({ index: parameterIndex, name });
    };
}

/**
 * 声明式 HTTP 请求方法装饰器工厂
 * @param options 请求配置项
 */
export function Request(options: HttpRequestOptions): MethodDecorator {
    return (
        _target: Object,
        propertyKey: string | symbol,
        descriptor: PropertyDescriptor
    ): PropertyDescriptor => {
        descriptor.value = function (this: object, ...args: unknown[]): Promise<unknown> {
            return executeHttpRequest(this, propertyKey, options, args);
        };
        return descriptor;
    };
}

function createMethodShortcut(method: HttpMethod) {
    return (
        path: string,
        options?: Omit<HttpRequestOptions, "method" | "path">
    ): MethodDecorator => {
        return Request({
            ...(options ?? {}),
            method,
            path
        });
    };
}

/**
 * HTTP GET 请求方法装饰器工厂
 */
export const Get = createMethodShortcut("GET");

/**
 * HTTP POST 请求方法装饰器工厂
 */
export const Post = createMethodShortcut("POST");

/**
 * HTTP PUT 请求方法装饰器工厂
 */
export const Put = createMethodShortcut("PUT");

/**
 * HTTP DELETE 请求方法装饰器工厂
 */
export const Delete = createMethodShortcut("DELETE");

function registerHttpClient<T extends Function>(target: T, options: HttpClientOptions): T {
    httpClientOptionsMap.set(target, options);
    if (target.prototype) {
        httpClientOptionsMap.set(target.prototype, options);
    }

    const Ctor = target as unknown as { new (...args: unknown[]): object };
    const proxied = Component({ key: options.key, keyIgnoreCase: false })(Ctor) as unknown as T;
    httpClientOptionsMap.set(proxied, options);
    return proxied;
}

/**
 * 声明式 HTTP 客户端类装饰器（支持 `@HttpClient`、`@HttpClient("/api")`、`@HttpClient(options)`）
 * 自动将客户端实例注册进 `tsCore.App.inst` Bean 池以便 `@Resource` 注入。
 */
export function HttpClient<T extends Function>(target: T): T;
export function HttpClient(baseUrlOrOptions?: string | HttpClientOptions): ClassDecorator;
export function HttpClient(
    targetOrOptions?: Function | string | HttpClientOptions
): ClassDecorator | Function {
    if (typeof targetOrOptions === "function") {
        return registerHttpClient(targetOrOptions, {});
    }
    const options: HttpClientOptions = typeof targetOrOptions === "string"
        ? { baseUrl: targetOrOptions }
        : (targetOrOptions ?? {});
    return <T extends Function>(target: T): T => {
        return registerHttpClient(target, options);
    };
}
