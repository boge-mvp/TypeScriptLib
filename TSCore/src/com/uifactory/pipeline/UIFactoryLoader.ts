import { ELoader } from "../../extends/ELoader";
import { IElementConfig } from "../config/IElementConfig";
import { IFlexBoxConfig } from "../config/IFlexBoxConfig";
import { IPanelConfig } from "../config/IPanelConfig";
import { IAtlasMap, IUILayoutBundle } from "../config/IUILayoutBundle";
import { UIFactory } from "../UIFactory";
import { UIFactoryAtlas } from "./UIFactoryAtlas";
import { UIFactoryLayout } from "./UIFactoryLayout";

/**
 * UIFactory 布局配置校验与资源合包加载器 (从 UIFactory 抽离以保持门面精简)
 */
export class UIFactoryLoader {

    /**
     * 校验声明式布局配置的架构规范性与控制器/齿轮引用合法性
     */
    public static validateLayoutConfig(config: IPanelConfig | IFlexBoxConfig, pagePath: string = "root"): void {
        if (!config || !config.elements || !Array.isArray(config.elements)) return;

        const validControllers = new Set<string>((config.controllers || []).map(c => c && c.name).filter(Boolean));
        const gearKeys = [
            "gearDisplay", "gearXY", "gearSize", "gearLook", "gearColor",
            "gearAnimation", "gearText", "gearIcon", "gearDisplay2", "gearFontSize"
        ];
        const isListOrTree = (type?: string): boolean => type === "list" || type === "tree";

        const checkChild = (node: IElementConfig, pathTrace: string, parentControllers: Set<string>, isTemplateItem: boolean = false) => {
            if (!node) return;
            if (node.src) return;

            const anyNode = node as Record<string, any>;
            const hasItemTemplate = isListOrTree(node.type) && typeof anyNode.defaultItem === "string" && anyNode.defaultItem.trim().length > 0;

            const currentScopeControllers = (node.type === "button")
                ? new Set<string>([...Array.from(parentControllers), "button"])
                : new Set<string>([...(anyNode.controllers || []).map((c: any) => c && c.name).filter(Boolean)]);

            if (!isTemplateItem && node.type === "panel" && Array.isArray(anyNode.elements) && anyNode.elements.length > 0) {
                console.warn(
                    `[UIFactory] Invalid layout in "${pagePath}": Non-root panel "${pathTrace}" (name: "${node.name || 'unnamed'}") contains inline "elements". ` +
                    `In UIFactory clean code architecture, page-level functional partitioning must use "type: 'group'" (GGroup) to keep depth strictly at 1. ` +
                    `If sub-container requires independent hierarchy, extract it into a separate layout JSON and reference it via "src".`
                );
            }

            const isButtonControllerOnly = node.type === "button" &&
                Array.isArray(anyNode.controllers) &&
                anyNode.controllers.length === 1 &&
                anyNode.controllers[0].name === "button";

            if (!isTemplateItem && Array.isArray(anyNode.controllers) && anyNode.controllers.length > 0 && !isButtonControllerOnly) {
                console.warn(
                    `[UIFactory] Invalid layout in "${pagePath}": "controllers" cannot be defined on non-root node "${pathTrace}" (name: "${node.name || 'unnamed'}", type: "${node.type}"). ` +
                    `Controllers must only be declared on the root node of a layout JSON. If a sub-module requires an independent controller, extract it into a separate JSON file and reference it via "src".`
                );
            }

            if (!isTemplateItem && Array.isArray(anyNode.transitions) && anyNode.transitions.length > 0) {
                console.warn(
                    `[UIFactory] Invalid layout in "${pagePath}": "transitions" cannot be defined on non-root node "${pathTrace}" (name: "${node.name || 'unnamed'}", type: "${node.type}"). ` +
                    `Transitions must only be declared on the root node of a layout JSON. If a sub-module requires an independent transition, extract it into a separate JSON file and reference it via "src".`
                );
            }

            const gearScopeControllers = isTemplateItem ? currentScopeControllers : parentControllers;
            for (const gk of gearKeys) {
                if (anyNode[gk] && anyNode[gk].controller) {
                    const ctrlName = anyNode[gk].controller;
                    if (!gearScopeControllers.has(ctrlName)) {
                        console.warn(
                            `[UIFactory] Invalid gear configuration in "${pagePath}": Element "${pathTrace}" (name: "${node.name || 'unnamed'}") declares gear "${gk}" referencing non-existent controller "${ctrlName}". ` +
                            `Declared controllers on direct parent container: [${Array.from(gearScopeControllers).join(", ")}].`
                        );
                    }
                }
            }

            if (anyNode.elements && Array.isArray(anyNode.elements)) {
                for (let i = 0; i < anyNode.elements.length; i++) {
                    const child = anyNode.elements[i];
                    checkChild(child, `${pathTrace} -> elements[${i}](${child.name || child.type})`, currentScopeControllers, hasItemTemplate);
                }
            }
        };

        for (let i = 0; i < config.elements.length; i++) {
            const rootChild = config.elements[i];
            checkChild(rootChild, `elements[${i}](${rootChild.name || rootChild.type})`, validControllers);
        }

        if (config.type !== "flexbox") {
            UIFactoryLayout.transformPanelChildrenLayout(config, pagePath, (src) => UIFactory.getConfig(src));
        }
    }

    private static _loadingMap: Map<string, Promise<Nullable<IUILayoutBundle | IPanelConfig>>> = new Map();
    private static _loadedBundles: Map<string, IUILayoutBundle | IPanelConfig> = new Map();

    private static readonly DEPENDENCY_KEYS: ReadonlyArray<string> = [
        "src",
        "vtScrollBar",
        "hzScrollBar",
        "scrollBar",
        "dropdown",
        "defaultItem"
    ];

    /**
     * 依托 TSCore ELoader 发起异步数据请求
     */
    public static requestData<T>(
        url: string,
        responseType: "arraybuffer" | "json" | "text" = "text",
        progress?: (ratio: number) => void
    ): Promise<Nullable<T>> {
        return new Promise((resolve) => {
            const layaType = responseType === "arraybuffer"
                ? Laya.Loader.BUFFER
                : (responseType === "json" ? Laya.Loader.JSON : Laya.Loader.TEXT);

            const progressHandler = progress ? Laya.Handler.create(null, (p: number) => progress(p), null, false) : undefined;

            ELoader.loader.load(
                url,
                Laya.Handler.create(null, (data: any) => {
                    resolve(data);
                }),
                progressHandler,
                layaType
            );
        });
    }

    /**
     * 按实际字节内容自动识别并解析布局负载：
     * 1. 明文 JSON（跳过可选 UTF-8 BOM 与前导 ASCII 空白，首字节为 '{' 或 '['）
     * 2. 仅 deflate-raw 压缩
     * 3. AES-256-ECB + deflate-raw 压缩加密
     * 4. 仅 AES-256-ECB 加密
     */
    public static async parsePayload(buffer: ArrayBuffer, secretKey: string, url: string): Promise<any> {
        const bytes = new Uint8Array(buffer);

        // 1. 跳过可选 UTF-8 BOM (0xEF 0xBB 0xBF) 与前导 ASCII 空白 (0x20, 0x09, 0x0A, 0x0D)
        let offset = 0;
        if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
            offset = 3;
        }
        while (offset < bytes.length) {
            const b = bytes[offset];
            if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) {
                offset++;
            } else {
                break;
            }
        }
        if (offset < bytes.length && (bytes[offset] === 0x7b || bytes[offset] === 0x5b)) {
            const text = UIFactoryLoader.decodeUtf8(offset === 0 ? bytes : bytes.subarray(offset));
            const parsed = UIFactoryLoader.tryParseJson(text);
            if (parsed !== null) {
                return parsed;
            }
        }

        // 2. 尝试 deflate-raw 解压 -> UTF-8 解码 + JSON.parse（仅压缩未加密）
        try {
            const inflated = await UIFactoryLoader.inflateRaw(bytes);
            const text = UIFactoryLoader.decodeUtf8(inflated);
            const parsed = UIFactoryLoader.tryParseJson(text);
            if (parsed !== null) {
                return parsed;
            }
        } catch {
            // 非仅压缩格式，继续尝试 AES-256-ECB 解密路径
        }

        // 3. AES-256-ECB + PKCS7 解密
        try {
            const decryptedBytes = UIFactoryLoader.decryptAesEcb(bytes, secretKey);

            // 3a. 先尝试对解密字节执行 deflate-raw 解压 -> UTF-8 解码 + JSON.parse（压缩 + 加密）
            try {
                const inflated = await UIFactoryLoader.inflateRaw(decryptedBytes);
                const text = UIFactoryLoader.decodeUtf8(inflated);
                const parsed = UIFactoryLoader.tryParseJson(text);
                if (parsed !== null) {
                    return parsed;
                }
            } catch {
                // 解密后非 deflate-raw 数据，继续尝试直接明文 JSON 解码
            }

            // 3b. 再尝试直接对解密字节 UTF-8 解码 + JSON.parse（仅加密未压缩）
            const plainText = UIFactoryLoader.decodeUtf8(decryptedBytes);
            const plainParsed = UIFactoryLoader.tryParseJson(plainText);
            if (plainParsed !== null) {
                return plainParsed;
            }
        } catch {
            // AES 解密失败，落入统一错误抛出
        }

        throw new Error(
            `[UIFactory] Failed to parse payload for "${url}" (${buffer.byteLength} bytes): ` +
            `unrecognized or corrupted format (tried plain JSON, deflate-raw, AES-256-ECB+deflate-raw, AES-256-ECB).`
        );
    }

    /**
     * 一次性异步加载 UI 布局文件或加密合包并自动注入内存注册表
     */
    public static async loadBundle(
        bundleUrl: string,
        options?: { key?: string; extension?: string; onProgress?: (ratio: number) => void }
    ): Promise<Nullable<IUILayoutBundle | IPanelConfig>> {
        if (!bundleUrl) return null;

        const normalizedInput = bundleUrl.replace(/\\/g, "/");
        const inputFileName = normalizedInput.contains("/") ? normalizedInput.substringAfterLast("/") : normalizedInput;
        const hasDotExt = inputFileName.contains(".");
        const defaultExt = (options?.extension || "bin").replace(/^\./, "");
        const finalUrl = hasDotExt ? normalizedInput : `${normalizedInput}.${defaultExt}`;

        const finalFileName = finalUrl.contains("/") ? finalUrl.substringAfterLast("/") : finalUrl;
        const selfExt = finalFileName.contains(".") ? finalFileName.substringAfterLast(".") : "";
        const targetExt = (
            options?.extension ||
            selfExt ||
            "bin"
        ).replace(/^\./, "");

        const cacheKey = UIFactory.normalizeConfigKey(finalUrl);
        const cached = UIFactoryLoader._loadedBundles.get(cacheKey);
        if (cached) {
            return cached;
        }
        const pending = UIFactoryLoader._loadingMap.get(cacheKey);
        if (pending) {
            return pending;
        }

        const task = (async (): Promise<Nullable<IUILayoutBundle | IPanelConfig>> => {
            const fullUrl = UIFactory.formatResUrl(finalUrl);
            let resultData: any = null;

            try {
                const arrayBuf = await UIFactoryLoader.requestData<ArrayBuffer>(fullUrl, "arraybuffer", options?.onProgress);
                if (!arrayBuf || arrayBuf.byteLength === 0) {
                    console.warn(`[UIFactory] Bundle file is missing or empty: ${fullUrl}`);
                    return null;
                }
                const secret = options?.key || UIFactory.bundleKey;
                resultData = await UIFactoryLoader.parsePayload(arrayBuf, secret, fullUrl);
            } catch (err: any) {
                console.warn(`[UIFactory] loadBundle encountered an error: ${fullUrl}`, err);
                return null;
            }

            Laya.Loader.clearRes(finalUrl);
            Laya.Loader.cacheRes(finalUrl, resultData);
            if (finalUrl !== bundleUrl && Laya.URL.formatURL(finalUrl) !== Laya.URL.formatURL(bundleUrl)) {
                Laya.Loader.clearRes(bundleUrl);
                Laya.Loader.cacheRes(bundleUrl, resultData);
            }

            if (resultData && typeof resultData === "object") {
                UIFactoryLoader._loadedBundles.set(cacheKey, resultData);

                const normalizedFinal = finalUrl.replace(/\\/g, "/");
                const slashIdx = normalizedFinal.lastIndexOf("/");
                const baseDir = slashIdx >= 0 ? normalizedFinal.slice(0, slashIdx + 1) : "";
                const resolvedBaseDir = baseDir ? UIFactory.formatResUrl(baseDir) : UIFactory.resBasePath;

                if ("layouts" in resultData && typeof resultData.layouts === "object") {
                    UIFactory.registerBundle(resultData as IUILayoutBundle, resolvedBaseDir);
                } else {
                    const rootAtlas = (resultData as { atlas?: IAtlasMap }).atlas;
                    if (rootAtlas && typeof rootAtlas === "object" && !Array.isArray(rootAtlas)) {
                        UIFactoryAtlas.registerAtlas(rootAtlas, resolvedBaseDir);
                    }

                    UIFactory.registerConfig(finalUrl, resultData as IElementConfig);
                    if (resultData.name && !UIFactory.registeredConfigs[resultData.name]) {
                        UIFactory.registeredConfigs[resultData.name] = resultData as IElementConfig;
                    }

                    const missingDeps = UIFactoryLoader.extractMissingDependencies(resultData as IElementConfig)
                        .filter(depUrl => !depUrl.startsWith("ui://"));
                    if (missingDeps.length > 0) {
                        const depOptions = {
                            key: options?.key,
                            extension: targetExt
                        };
                        await Promise.all(
                            missingDeps.map(depUrl =>
                                UIFactoryLoader.loadBundle(`${UIFactory.normalizeConfigKey(depUrl)}.${targetExt}`, depOptions)
                            )
                        );
                    }
                }
            }

            return resultData;
        })();

        UIFactoryLoader._loadingMap.set(cacheKey, task);
        try {
            return await task;
        } finally {
            UIFactoryLoader._loadingMap.delete(cacheKey);
        }
    }

    /**
     * 递归收集声明式配置中所有尚未载入内存的外部组件依赖
     */
    public static extractMissingDependencies(
        config: IElementConfig,
        gathered: Set<string> = new Set<string>(),
        visited: Set<object> = new Set<object>()
    ): string[] {
        if (!config || typeof config !== "object" || visited.has(config)) {
            return Array.from(gathered);
        }
        visited.add(config);

        const anyConfig = config as Record<string, any>;
        for (const key of UIFactoryLoader.DEPENDENCY_KEYS) {
            const dep = anyConfig[key];
            if (typeof dep === "string" && dep.trim().length > 0 && !dep.startsWith("ui://") && !dep.contains("://")) {
                const normalized = UIFactory.normalizeConfigKey(dep);
                if (!UIFactory.getConfig(normalized)) {
                    gathered.add(dep);
                }
            }
        }

        for (const key of Object.keys(anyConfig)) {
            const val = anyConfig[key];
            if (val && typeof val === "object") {
                if (Array.isArray(val)) {
                    for (const item of val) {
                        if (item && typeof item === "object") {
                            UIFactoryLoader.extractMissingDependencies(item as IElementConfig, gathered, visited);
                        }
                    }
                } else {
                    UIFactoryLoader.extractMissingDependencies(val as IElementConfig, gathered, visited);
                }
            }
        }

        return Array.from(gathered);
    }

    private static decodeUtf8(bytes: Uint8Array): string {
        if (typeof TextDecoder !== "undefined") {
            return new TextDecoder().decode(bytes);
        }
        if (typeof Laya !== "undefined" && Laya.Byte) {
            const copyBuf = new Uint8Array(bytes).buffer;
            const lb = new Laya.Byte(copyBuf);
            return lb.readUTFBytes();
        }
        throw new Error("No UTF-8 decoder available (TextDecoder or Laya.Byte required)");
    }

    private static async inflateRaw(bytes: Uint8Array): Promise<Uint8Array> {
        if (typeof DecompressionStream !== "undefined") {
            const ds = new DecompressionStream("deflate-raw");
            const copyBuf = new Uint8Array(bytes).buffer;
            const decompressedStream = new Response(copyBuf).body!.pipeThrough(ds);
            const ab = await new Response(decompressedStream).arrayBuffer();
            return new Uint8Array(ab);
        }
        if (typeof Zlib !== "undefined" && Zlib.RawInflate) {
            const inflater = new Zlib.RawInflate(bytes);
            const decompressedBytes = inflater.decompress();
            return decompressedBytes instanceof Uint8Array ? decompressedBytes : new Uint8Array(decompressedBytes);
        }
        throw new Error("No deflate-raw decompressor available (DecompressionStream or Zlib.RawInflate required)");
    }

    private static decryptAesEcb(cipherBytes: Uint8Array, secretKey: string): Uint8Array {
        if (cipherBytes.byteLength < 16) {
            throw new Error(`Encrypted payload too short (< 16 bytes): ${cipherBytes.byteLength}`);
        }
        if (typeof CryptoJS === "undefined" || !CryptoJS.AES || !CryptoJS.mode?.ECB) {
            throw new Error("CryptoJS.AES and CryptoJS.mode.ECB are required to decrypt bundle");
        }

        const rawKeyBytes = UIFactoryLoader.wordArrayToBytes(CryptoJS.enc.Utf8.parse(secretKey));
        const keyBytes = new Uint8Array(32);
        for (let i = 0; i < 32; i++) {
            keyBytes[i] = rawKeyBytes.length > 0 ? (rawKeyBytes[i % rawKeyBytes.length] ^ ((i * 17) & 0xff)) : ((i * 17) & 0xff);
        }
        const keyWordArray = UIFactoryLoader.bytesToWordArray(keyBytes);
        const cipherWordArray = UIFactoryLoader.bytesToWordArray(cipherBytes);

        const decryptedWA = CryptoJS.AES.decrypt(
            { ciphertext: cipherWordArray } as any,
            keyWordArray as any,
            {
                mode: CryptoJS.mode.ECB,
                padding: CryptoJS.pad.Pkcs7
            }
        );
        if (!decryptedWA || decryptedWA.sigBytes <= 0) {
            throw new Error("Empty decrypted payload (invalid key or corrupted data)");
        }
        return UIFactoryLoader.wordArrayToBytes(decryptedWA);
    }

    private static tryParseJson(text: string): Nullable<any> {
        try {
            const parsed = JSON.parse(text);
            return parsed !== undefined ? parsed : null;
        } catch {
            return null;
        }
    }

    private static bytesToWordArray(bytes: Uint8Array): { words: number[]; sigBytes: number } {
        const words: number[] = [];
        for (let i = 0; i < bytes.length; i++) {
            words[i >>> 2] |= bytes[i] << (24 - (i % 4) * 8);
        }
        return CryptoJS.lib.WordArray.create(words, bytes.length);
    }

    private static wordArrayToBytes(wordArray: { words: number[]; sigBytes: number }): Uint8Array {
        const words = wordArray.words;
        const sigBytes = wordArray.sigBytes;
        const bytes = new Uint8Array(sigBytes);
        for (let i = 0; i < sigBytes; i++) {
            bytes[i] = (words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xff;
        }
        return bytes;
    }
}
