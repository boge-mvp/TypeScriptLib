import { Config } from "../experimental/ConfigAnnotations";

/**
 * 模拟网络请求记录
 */
export interface IMockRequestRecord {
    method: string;
    url: string;
    body?: unknown;
    headers?: Record<string, string>;
    timestamp: number;
}

interface IMockUserEntity {
    id: string;
    name: string;
    level: number;
    updatedAt: number;
}

interface IUrlParseResult {
    pathname: string;
    query: Record<string, string>;
}

/**
 * 演示用全局网络与存储配置类
 * 安装 HTTPUtils.filter 拦截 /mock-api/v1/ 请求并返回模拟 JSON 响应，不触发真实外网请求
 */
@Config({
    order: -100,
    http: {
        baseUrl: "/mock-api/v1",
        timeout: 5000,
        responseType: "json",
        headers: () => ({ "X-Demo-Client": "Decorators-v1" })
    },
    storage: {
        namespace: "dec_demo",
        defaultTtl: 60000,
        debounceMs: 0
    }
})
export class DemoNetworkConfig {

    public networkHitCount: number = 0;
    public lastRequest: Nullable<IMockRequestRecord> = null;

    private readonly _users: Map<string, IMockUserEntity> = new Map<string, IMockUserEntity>([
        ["1001", { id: "1001", name: "Knight", level: 1, updatedAt: 0 }]
    ]);

    private _filterInstalled: boolean = false;
    private _previousFilter: Nullable<tsCore.IHttpFilter> = null;

    /**
     * 安装 HTTPUtils Mock 过滤器，拦截 /mock-api/v1/ 请求并放行其余请求
     */
    public init(): void {
        if (this._filterInstalled) {
            return;
        }
        this._filterInstalled = true;
        this._previousFilter = tsCore.HTTPUtils.filter ?? null;

        const self = this;
        const mockFilter: tsCore.IHttpFilter = {
            customResult: {},

            filterSendData(url: string, value: unknown): unknown {
                if (self.isMockUrl(url)) {
                    return value;
                }
                return self._previousFilter ? self._previousFilter.filterSendData(url, value) : value;
            },

            filterResultData(url: string, value: HttpResponse, ajaxRequest: tsCore.AjaxRequest): unknown {
                if (self.isMockUrl(url)) {
                    return value;
                }
                return self._previousFilter ? self._previousFilter.filterResultData(url, value, ajaxRequest) : value;
            },

            interceptSend(
                url: string,
                value: unknown,
                complete?: ParamHandler,
                error?: ParamHandler,
                timeout?: ParamHandler,
                ajaxRequest?: tsCore.AjaxRequest
            ): boolean {
                if (!self.isMockUrl(url)) {
                    return self._previousFilter
                        ? self._previousFilter.interceptSend(url, value, complete, error, timeout, ajaxRequest)
                        : false;
                }

                return self.handleMockRequest(url, value, complete, error);
            },

            errorResult(error: unknown, ajaxRequest: tsCore.AjaxRequest): void {
                if (self._previousFilter) {
                    self._previousFilter.errorResult(error, ajaxRequest);
                }
            },

            timeout(ajaxRequest: tsCore.AjaxRequest): void {
                if (self._previousFilter) {
                    self._previousFilter.timeout(ajaxRequest);
                }
            },

            parseData(data: HttpResponse): number {
                if (self._previousFilter) {
                    return self._previousFilter.parseData(data);
                }
                return 0;
            }
        };

        tsCore.HTTPUtils.filter = mockFilter;
    }

    /**
     * 获取内存用户快照（用于面板调试展示）
     */
    public getUserSnapshot(id: string): Nullable<IMockUserEntity> {
        const user = this._users.get(id);
        return user ? { ...user } : null;
    }

    private isMockUrl(url: string): boolean {
        return typeof url === "string" && url.indexOf("/mock-api/v1/") === 0;
    }

    private parseUrl(url: string): IUrlParseResult {
        const queryIdx = url.indexOf("?");
        const pathname = queryIdx >= 0 ? url.slice(0, queryIdx) : url;
        const queryString = queryIdx >= 0 ? url.slice(queryIdx + 1) : "";
        const query: Record<string, string> = {};

        if (queryString.length > 0) {
            const pairs = queryString.split("&");
            for (const pair of pairs) {
                if (!pair) continue;
                const eqIdx = pair.indexOf("=");
                if (eqIdx >= 0) {
                    const key = decodeURIComponent(pair.slice(0, eqIdx));
                    const val = decodeURIComponent(pair.slice(eqIdx + 1));
                    query[key] = val;
                } else {
                    query[decodeURIComponent(pair)] = "";
                }
            }
        }

        return { pathname, query };
    }

    private parseBody(value: unknown): unknown {
        if (typeof value === "string") {
            const trimmed = value.trim();
            if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
                try {
                    return JSON.parse(trimmed) as unknown;
                } catch {
                    return value;
                }
            }
        }
        return value;
    }

    private handleMockRequest(
        url: string,
        rawBody: unknown,
        complete?: ParamHandler,
        error?: ParamHandler
    ): boolean {
        this.networkHitCount += 1;
        const { pathname, query } = this.parseUrl(url);
        const body = this.parseBody(rawBody);
        const now = Date.now();

        let method = "GET";
        let responsePayload: unknown = null;
        let matched = false;

        const renameMatch = /^\/mock-api\/v1\/users\/([^/]+)\/rename$/.exec(pathname);
        const levelMatch = /^\/mock-api\/v1\/users\/([^/]+)\/level$/.exec(pathname);
        const sessionMatch = /^\/mock-api\/v1\/users\/([^/]+)\/session$/.exec(pathname);
        const userMatch = /^\/mock-api\/v1\/users\/([^/]+)$/.exec(pathname);

        if (renameMatch) {
            method = "POST";
            const userId = decodeURIComponent(renameMatch[1]);
            const user = this._users.get(userId);
            if (user) {
                const payload = (typeof body === "object" && body !== null ? body : {}) as { name?: unknown };
                if (typeof payload.name === "string" && payload.name.trim().length > 0) {
                    user.name = payload.name.trim();
                }
                user.updatedAt = now;
                responsePayload = { ...user };
                matched = true;
            }
        } else if (levelMatch) {
            method = "PUT";
            const userId = decodeURIComponent(levelMatch[1]);
            const user = this._users.get(userId);
            if (user) {
                const payload = (typeof body === "object" && body !== null ? body : {}) as { delta?: unknown };
                const delta = typeof payload.delta === "number" && Number.isFinite(payload.delta) ? payload.delta : 1;
                user.level = Math.max(1, user.level + delta);
                user.updatedAt = now;
                responsePayload = { ...user };
                matched = true;
            }
        } else if (sessionMatch) {
            method = "DELETE";
            const userId = decodeURIComponent(sessionMatch[1]);
            const user = this._users.get(userId);
            if (user) {
                user.updatedAt = now;
            }
            responsePayload = { ok: true, id: userId };
            matched = true;
        } else if (userMatch) {
            method = "GET";
            const userId = decodeURIComponent(userMatch[1]);
            const user = this._users.get(userId);
            if (user) {
                const result: { id: string; name: string; level: number; updatedAt: number; tag?: string } = { ...user };
                if (typeof query.tag === "string" && query.tag.length > 0) {
                    result.tag = query.tag;
                }
                responsePayload = result;
                matched = true;
            }
        }

        this.lastRequest = {
            method,
            url,
            body,
            headers: { "X-Demo-Client": "Decorators-v1" },
            timestamp: now
        };

        if (!matched) {
            setTimeout(() => {
                runFun(error, { status: 404, message: `Mock route not found: ${method} ${pathname}` });
            }, 10);
            return true;
        }

        setTimeout(() => {
            runFun(complete, responsePayload as HttpResponse);
        }, 10);

        return true;
    }
}
