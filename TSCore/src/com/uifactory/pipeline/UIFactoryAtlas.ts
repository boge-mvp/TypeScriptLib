import { IAtlasFrame, IAtlasMap } from "../config/IUILayoutBundle";
import { UIFactory } from "../UIFactory";

/**
 * 内部注册的图集帧索引项
 */
interface IAtlasFrameEntry {
    /** 所属大图规范化资源路径 */
    pageUrl: string;
    /** 规范化子图帧键名（不含 baseDir） */
    frameKey: string;
    /** 完整帧描述数据 */
    frame: IAtlasFrame;
}

/**
 * UIFactory 唯一图集管理模块
 *
 * 核心职责：
 * 1. 统一注册、索引与卸载 `IAtlasMap` 格式的合并图集元数据；
 * 2. 基于底层 `Laya.Texture.create` 执行零离屏重绘的子纹理切片与缓存（严格对齐 FairyGUI 官方实现：不对 `rotated` 做离屏旋转，不对 `scale9Grid + trimmed` 做离屏重绘）；
 * 3. 提供按大图粒度的单飞加载与防竞态代次校验；
 * 4. 延迟幂等链式包装 `fgui.GLoader.prototype.loadExternal`，让声明式/动态创建的 `GLoader` 无缝命中合图纹理。
 */
export class UIFactoryAtlas {

    /** 完整路径 / 去 baseDir 相对路径 -> 图集帧索引 */
    private static _frameMap: Map<string, IAtlasFrameEntry> = new Map();

    /** 仅文件名 basename -> 图集帧索引（低优先级兜底） */
    private static _basenameMap: Map<string, IAtlasFrameEntry> = new Map();

    /** 已注册大图页路径集合 */
    private static _registeredPages: Set<string> = new Set();

    /** 已切片的子纹理缓存，key 为 `${pageUrl}#${frameKey}` */
    private static _textureCache: Map<string, Laya.Texture> = new Map();

    /** 大图单飞加载队列，key 为规范化 `pageUrl` */
    private static _pageLoadingMap: Map<string, Promise<Nullable<Laya.Texture | Laya.Texture2D>>> = new Map();

    /** 卸载/清理代次计数器，防止在途异步请求回写脏缓存 */
    private static _generation: number = 0;

    /** 已安装的 GLoader.prototype.loadExternal 包装函数引用（用于检测是否被外部覆盖） */
    private static _hookedLoadExternal: Nullable<Function> = null;

    // =========================================================================
    // 公开静态 API
    // =========================================================================

    /**
     * 注册图集映射表，并自动确保 GLoader 外部加载钩子已安装
     *
     * @param atlas 标准图集映射表（外层 key 为大图文件名，内层 key 为子图名/相对路径）
     * @param baseDir 图集所在基础目录前缀（可选）
     */
    public static registerAtlas(atlas: IAtlasMap, baseDir: string = ""): void {
        if (!atlas) return;

        this.installGLoaderHook();

        const normBase = this.normalizeDir(baseDir);

        for (const rawPageKey of Object.keys(atlas)) {
            const frames = atlas[rawPageKey];
            if (!frames) continue;

            const normPageKey = this.normalizeUrl(rawPageKey);
            if (!normPageKey) continue;

            const pageUrl = this.joinPath(normBase, normPageKey);
            this._registeredPages.add(pageUrl);

            for (const rawFrameKey of Object.keys(frames)) {
                const frameData = frames[rawFrameKey];
                if (!frameData || !frameData.frame) continue;

                const normFrameKey = this.normalizeUrl(rawFrameKey);
                if (!normFrameKey) continue;

                const fullKey = this.joinPath(normBase, normFrameKey);
                const entry: IAtlasFrameEntry = {
                    pageUrl,
                    frameKey: normFrameKey,
                    frame: frameData
                };

                if (fullKey) {
                    this._frameMap.set(fullKey, entry);
                }
                this._frameMap.set(normFrameKey, entry);

                const basename = this.extractBasename(normFrameKey);
                if (basename) {
                    this._basenameMap.set(basename, entry);
                }
            }
        }
    }

    /**
     * 判断指定资源 URL 是否命中已注册图集中的子图帧
     *
     * @param url 待查询的资源路径
     */
    public static hasFrame(url?: string): boolean {
        return this.resolveEntry(url) !== null;
    }

    /**
     * 同步获取子图纹理（若大图已就绪则立即切片并缓存，否则返回 null）
     *
     * @param url 子图资源路径
     */
    public static getTexture(url?: string): Nullable<Laya.Texture> {
        const entry = this.resolveEntry(url);
        if (!entry) return null;

        const cacheKey = this.getCacheKey(entry.pageUrl, entry.frameKey);
        const cachedSub = this._textureCache.get(cacheKey);
        if (cachedSub && !this.isTextureInvalid(cachedSub)) {
            return cachedSub;
        }

        const baseTex = this.getCachedBaseTexture(entry.pageUrl);
        if (!baseTex) return null;

        const subTex = this.createSubTexture(baseTex, entry.frame);
        if (subTex) {
            this._textureCache.set(cacheKey, subTex);
        }
        return subTex;
    }

    /**
     * 异步加载并获取子图纹理（若大图未加载则触发单飞加载）
     *
     * @param url 子图资源路径
     */
    public static async loadTexture(url?: string): Promise<Nullable<Laya.Texture>> {
        const entry = this.resolveEntry(url);
        if (!entry) return null;

        const syncTex = this.getTexture(url);
        if (syncTex) return syncTex;

        const baseTex = await this.loadPageTexture(entry.pageUrl);
        if (!baseTex) return null;

        // 二次检查：防止并发加载期间已被其他协程切片写入，或大图在途被卸载
        if (!this._registeredPages.has(entry.pageUrl)) {
            return null;
        }

        const cacheKey = this.getCacheKey(entry.pageUrl, entry.frameKey);
        const existingSub = this._textureCache.get(cacheKey);
        if (existingSub && !this.isTextureInvalid(existingSub)) {
            return existingSub;
        }

        const subTex = this.createSubTexture(baseTex, entry.frame);
        if (subTex) {
            this._textureCache.set(cacheKey, subTex);
        }
        return subTex;
    }

    /**
     * 批量异步加载子图纹理（共享同一大图的请求会自动合并为单飞请求）
     *
     * @param urls 子图资源路径列表
     */
    public static async loadTextures(urls: string[]): Promise<Array<Nullable<Laya.Texture>>> {
        if (!urls || urls.length === 0) return [];
        return Promise.all(urls.map(u => this.loadTexture(u)));
    }

    /**
     * 卸载指定大图及其关联的所有子图索引与子纹理缓存
     *
     * 注意：同一大图切出的所有子纹理共享底层 `Texture2D`，
     * 仅当 `disposeBitmap === true` 时才释放底层大图资源。
     *
     * @param pageUrl 大图路径
     * @param disposeBitmap 是否同时清理底层大图显存/Loader 缓存，默认 false
     */
    public static unloadAtlas(pageUrl: string, disposeBitmap: boolean = false): void {
        const normPageUrl = this.normalizeUrl(pageUrl);
        if (!normPageUrl) return;

        this._generation++;
        this._registeredPages.delete(normPageUrl);
        this._pageLoadingMap.delete(normPageUrl);

        for (const [key, entry] of this._frameMap.entries()) {
            if (entry.pageUrl === normPageUrl) {
                this._frameMap.delete(key);
            }
        }
        for (const [key, entry] of this._basenameMap.entries()) {
            if (entry.pageUrl === normPageUrl) {
                this._basenameMap.delete(key);
            }
        }

        const cachePrefix = `${normPageUrl}#`;
        for (const key of this._textureCache.keys()) {
            if (key.startsWith(cachePrefix)) {
                this._textureCache.delete(key);
            }
        }

        if (disposeBitmap) {
            this.disposePageResource(normPageUrl);
        }
    }

    /**
     * 清空所有已注册图集及缓存
     *
     * @param disposeBitmap 是否同时清理所有底层大图显存/Loader 缓存，默认 false
     */
    public static clearAllAtlases(disposeBitmap: boolean = false): void {
        this._generation++;
        const pages = Array.from(this._registeredPages);

        this._frameMap.clear();
        this._basenameMap.clear();
        this._textureCache.clear();
        this._pageLoadingMap.clear();
        this._registeredPages.clear();

        if (disposeBitmap) {
            for (const pageUrl of pages) {
                this.disposePageResource(pageUrl);
            }
        }
    }

    /**
     * 延迟幂等安装 `fgui.GLoader.prototype.loadExternal` 链式包装
     *
     * 若检测到原型上的 `loadExternal` 已被外部（如 `DefineConfig.init()`）覆盖，
     * 会自动将其作为新的上游原方法重新链式包装。
     */
    public static installGLoaderHook(): void {
        if (typeof fgui === "undefined" || !fgui.GLoader || !fgui.GLoader.prototype) {
            return;
        }

        const proto = fgui.GLoader.prototype as Record<string, any>;
        if (this._hookedLoadExternal && proto["loadExternal"] === this._hookedLoadExternal) {
            return;
        }

        const origLoadExternal: Nullable<Function> =
            typeof proto["loadExternal"] === "function" ? proto["loadExternal"] : null;

        const wrappedLoadExternal = function (this: Record<string, any>): void {
            const reqUrl: Nullable<string> = this["_url"];
            if (reqUrl && UIFactoryAtlas.hasFrame(reqUrl)) {
                const syncTex = UIFactoryAtlas.getTexture(reqUrl);
                if (syncTex) {
                    if (typeof this["onExternalLoadSuccess"] === "function") {
                        this["onExternalLoadSuccess"](syncTex);
                    }
                    return;
                }

                UIFactoryAtlas.loadTexture(reqUrl).then((tex: Nullable<Laya.Texture>) => {
                    if (this["isDisposed"] || this["_url"] !== reqUrl) return;
                    if (tex) {
                        if (typeof this["onExternalLoadSuccess"] === "function") {
                            this["onExternalLoadSuccess"](tex);
                        }
                    } else if (origLoadExternal) {
                        origLoadExternal.call(this);
                    } else if (typeof this["onExternalLoadFailed"] === "function") {
                        this["onExternalLoadFailed"]();
                    }
                }).catch(() => {
                    if (this["isDisposed"] || this["_url"] !== reqUrl) return;
                    if (origLoadExternal) {
                        origLoadExternal.call(this);
                    } else if (typeof this["onExternalLoadFailed"] === "function") {
                        this["onExternalLoadFailed"]();
                    }
                });
                return;
            }

            if (origLoadExternal) {
                origLoadExternal.call(this);
            }
        };

        this._hookedLoadExternal = wrappedLoadExternal;
        Object.defineProperty(proto, "loadExternal", {
            value: wrappedLoadExternal,
            configurable: true,
            writable: true
        });
    }

    // =========================================================================
    // 内部路径归一化、索引匹配与纹理切片逻辑
    // =========================================================================

    /**
     * 按优先级顺序查找子图索引：
     * 1. 原始归一化串
     * 2. 去除 `UIFactory.resBasePath` 前缀后的路径
     * 3. 仅文件名 `basename`
     */
    private static resolveEntry(url?: string): Nullable<IAtlasFrameEntry> {
        if (!url) return null;

        const norm = this.normalizeUrl(url);
        if (!norm) return null;

        const direct = this._frameMap.get(norm);
        if (direct) return direct;

        const basePath = this.getSafeResBasePath();
        if (basePath && norm.startsWith(basePath)) {
            const stripped = this.normalizeUrl(norm.slice(basePath.length));
            if (stripped) {
                const byStripped = this._frameMap.get(stripped);
                if (byStripped) return byStripped;
            }
        }

        const basename = this.extractBasename(norm);
        if (basename) {
            const byBasename = this._basenameMap.get(basename);
            if (byBasename) return byBasename;
        }

        return null;
    }

    /**
     * 安全读取 `UIFactory.resBasePath` 并归一化为目录前缀
     */
    private static getSafeResBasePath(): string {
        const raw = typeof UIFactory !== "undefined" ? UIFactory.resBasePath : "";
        return this.normalizeDir(raw);
    }

    /**
     * 归一化资源路径：去除 query/hash、反斜杠转正斜杠、去除前导 `./`
     */
    private static normalizeUrl(url?: string): string {
        if (!url) return "";
        const noQuery = url.split("?")[0].split("#")[0].trim();
        if (!noQuery) return "";
        return noQuery.replace(/\\/g, "/").replace(/^(\.\/)+/, "");
    }

    /**
     * 归一化目录前缀，非空时保证以 `/` 结尾
     */
    private static normalizeDir(dir?: string): string {
        const norm = this.normalizeUrl(dir);
        if (!norm) return "";
        return norm.endsWith("/") ? norm : `${norm}/`;
    }

    /**
     * 拼接基础目录与相对路径（若路径已包含协议或已含该前缀则不重复拼接）
     */
    private static joinPath(normDir: string, normPath: string): string {
        if (!normDir) return normPath;
        if (!normPath) return normDir;
        if (
            normPath.startsWith("http://") ||
            normPath.startsWith("https://") ||
            normPath.startsWith(normDir)
        ) {
            return normPath;
        }
        return normDir + normPath;
    }

    /**
     * 提取路径中的文件名部分
     */
    private static extractBasename(normPath: string): string {
        if (!normPath) return "";
        const idx = normPath.lastIndexOf("/");
        return idx >= 0 ? normPath.slice(idx + 1) : normPath;
    }

    private static getCacheKey(pageUrl: string, frameKey: string): string {
        return `${pageUrl}#${frameKey}`;
    }

    /**
     * 检查底层纹理是否无效或已被销毁
     */
    private static isTextureInvalid(tex: Laya.Texture | Laya.Texture2D): boolean {
        if (tex instanceof Laya.Texture) {
            return !tex.bitmap || Boolean((tex.bitmap as { destroyed?: boolean }).destroyed);
        }
        return Boolean((tex as { destroyed?: boolean }).destroyed);
    }

    /**
     * 从 FGUI / Laya 缓存中读取已加载的大图纹理
     */
    private static getCachedBaseTexture(pageUrl: string): Nullable<Laya.Texture | Laya.Texture2D> {
        const cached = (
            fgui.AssetProxy.inst.getRes(pageUrl) ||
            Laya.loader.getRes(Laya.URL.formatURL(pageUrl))
        ) as Nullable<Laya.Texture | Laya.Texture2D>;

        if (!cached || this.isTextureInvalid(cached)) {
            return null;
        }
        return cached;
    }

    /**
     * 单飞加载大图纹理，并基于 `_generation` 防止卸载后的在途请求回写脏缓存
     */
    private static loadPageTexture(pageUrl: string): Promise<Nullable<Laya.Texture | Laya.Texture2D>> {
        const cached = this.getCachedBaseTexture(pageUrl);
        if (cached) {
            return Promise.resolve(cached);
        }

        const existingPromise = this._pageLoadingMap.get(pageUrl);
        if (existingPromise) {
            return existingPromise;
        }

        const loadGen = this._generation;
        const promise = new Promise<Nullable<Laya.Texture | Laya.Texture2D>>((resolve) => {
            fgui.AssetProxy.inst.load(
                pageUrl,
                Laya.Handler.create(null, (loadedTex: Nullable<Laya.Texture | Laya.Texture2D>) => {
                    this._pageLoadingMap.delete(pageUrl);

                    if (loadGen !== this._generation || !this._registeredPages.has(pageUrl)) {
                        resolve(null);
                        return;
                    }

                    const finalTex = loadedTex && !this.isTextureInvalid(loadedTex)
                        ? loadedTex
                        : this.getCachedBaseTexture(pageUrl);

                    resolve(finalTex || null);
                }),
                undefined,
                Laya.Loader.IMAGE
            );
        });

        this._pageLoadingMap.set(pageUrl, promise);
        return promise;
    }

    /**
     * 使用 `Laya.Texture.create` 切出子图纹理
     *
     * 严格对齐 FairyGUI 官方实现：
     * - 不对 `rotated` 执行离屏 Canvas 旋转；
     * - 不对 `scale9Grid + trimmed` 执行离屏重绘，仅传递 trim 偏移与原始尺寸。
     */
    private static createSubTexture(
        baseTex: Laya.Texture | Laya.Texture2D,
        frameData: IAtlasFrame
    ): Nullable<Laya.Texture> {
        if (!baseTex || this.isTextureInvalid(baseTex)) return null;

        const { frame, trimmed, spriteSourceSize, sourceSize } = frameData;
        if (!frame || frame.w <= 0 || frame.h <= 0) return null;

        const ox = trimmed ? (spriteSourceSize?.x ?? 0) : 0;
        const oy = trimmed ? (spriteSourceSize?.y ?? 0) : 0;
        const sw = trimmed ? (sourceSize?.w ?? frame.w) : frame.w;
        const sh = trimmed ? (sourceSize?.h ?? frame.h) : frame.h;

        return Laya.Texture.create(
            baseTex,
            frame.x,
            frame.y,
            frame.w,
            frame.h,
            ox,
            oy,
            sw,
            sh
        );
    }

    /**
     * 清理底层大图资源缓存（仅在 `disposeBitmap === true` 时调用）
     */
    private static disposePageResource(pageUrl: string): void {
        const assetProxy = fgui.AssetProxy.inst as unknown as { clearRes?: (url: string) => void };
        if (typeof assetProxy.clearRes === "function") {
            assetProxy.clearRes(pageUrl);
        }
        Laya.loader.clearTextureRes(pageUrl);
        const formatted = Laya.URL.formatURL(pageUrl);
        if (formatted && formatted !== pageUrl) {
            Laya.loader.clearTextureRes(formatted);
        }
    }
}
