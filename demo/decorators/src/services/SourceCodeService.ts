import { ISourceFileEntry, ISourceFileManifestEntry } from "./ISourceFileEntry";

/**
 * 真实源码清单管理、按需异步拉取与剪贴板服务（由浏览器端 Prism.js 执行语法高亮）
 */
@Component
export class SourceCodeService {

    private static _rawFiles: ISourceFileEntry[] = [];
    private readonly _loadingPromises: Map<string, Promise<Nullable<ISourceFileEntry>>> = new Map();

    public initManifest(manifest: readonly ISourceFileManifestEntry[]): void {
        SourceCodeService.setManifest(manifest);
    }

    public static setManifest(rawData: unknown): void {
        let rawList: unknown[] = [];
        if (Array.isArray(rawData)) {
            rawList = rawData;
        } else if (rawData && typeof rawData === "object") {
            const record = rawData as { files?: unknown };
            if (Array.isArray(record.files)) {
                rawList = record.files;
            }
        }

        const list: ISourceFileEntry[] = [];
        for (const item of rawList) {
            if (!item || typeof item !== "object") continue;
            const f = item as {
                path?: unknown;
                title?: unknown;
                name?: unknown;
                dir?: unknown;
                category?: unknown;
                language?: unknown;
                layoutRef?: unknown;
                decorators?: unknown;
                lineCount?: unknown;
                content?: unknown;
            };
            if (typeof f.path !== "string") continue;
            const title = typeof f.title === "string"
                ? f.title
                : (typeof f.name === "string" ? f.name : SourceCodeService.deriveBaseName(f.path));
            const category = typeof f.category === "string" ? f.category : "源码";
            const dir = typeof f.dir === "string"
                ? f.dir
                : (category === "工程与样式" ? "工程与样式" : SourceCodeService.deriveDir(f.path));
            const hasContent = typeof f.content === "string";
            const content = hasContent ? (f.content as string) : "";
            const lineCount = typeof f.lineCount === "number"
                ? f.lineCount
                : (hasContent ? content.split(/\r?\n/).length : 0);

            list.push({
                path: f.path,
                title,
                name: title,
                dir,
                category,
                language: SourceCodeService.resolveLanguage(f.language, f.path),
                layoutRef: typeof f.layoutRef === "string" ? f.layoutRef : undefined,
                decorators: Array.isArray(f.decorators)
                    ? f.decorators.filter((d): d is string => typeof d === "string")
                    : (hasContent ? SourceCodeService.extractDecorators(content) : []),
                lineCount,
                content,
                loaded: hasContent
            });
        }
        SourceCodeService._rawFiles = list;
    }

    public static setRawBundle(rawData: unknown): void {
        SourceCodeService.setManifest(rawData);
    }

    private static deriveBaseName(filePath: string): string {
        const normalized = filePath.replace(/\\/g, "/");
        const lastSlash = normalized.lastIndexOf("/");
        return lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;
    }

    private static deriveDir(filePath: string): string {
        const normalized = filePath.replace(/\\/g, "/");
        const lastSlash = normalized.lastIndexOf("/");
        return lastSlash > 0 ? normalized.slice(0, lastSlash) : "";
    }

    private static extractDecorators(content: string): string[] {
        const matches = content.match(/@[A-Za-z_]\w*/g);
        return matches ? Array.from(new Set(matches)) : [];
    }

    private static resolveLanguage(
        rawLanguage: unknown,
        filePath: string
    ): ISourceFileEntry["language"] {
        if (
            rawLanguage === "typescript" ||
            rawLanguage === "json" ||
            rawLanguage === "javascript" ||
            rawLanguage === "css"
        ) {
            return rawLanguage;
        }
        const lower = filePath.toLowerCase();
        if (lower.endsWith(".json")) return "json";
        if (lower.endsWith(".css")) return "css";
        if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "javascript";
        return "typescript";
    }

    public getManifest(): readonly ISourceFileManifestEntry[] {
        return SourceCodeService._rawFiles;
    }

    public getAllFiles(): readonly ISourceFileEntry[] {
        return SourceCodeService._rawFiles;
    }

    public getFileByPath(filePath: string): Nullable<ISourceFileEntry> {
        for (const file of SourceCodeService._rawFiles) {
            if (file.path === filePath) {
                return file.loaded ? file : null;
            }
        }
        return null;
    }

    public loadFile(filePath: string): Promise<Nullable<ISourceFileEntry>> {
        return this.loadSourceFile(filePath);
    }

    public async loadSourceFile(filePath: string): Promise<Nullable<ISourceFileEntry>> {
        let entry: Nullable<ISourceFileEntry> = null;
        for (const file of SourceCodeService._rawFiles) {
            if (file.path === filePath) {
                entry = file;
                break;
            }
        }
        if (!entry) return null;
        if (entry.loaded) return entry;

        const existing = this._loadingPromises.get(filePath);
        if (existing) return existing;

        const task = (async (): Promise<Nullable<ISourceFileEntry>> => {
            try {
                const normalizedPath = filePath.replace(/^\/+/, "");
                const candidates = normalizedPath.startsWith("res/")
                    ? [`../${normalizedPath}`, normalizedPath]
                    : [`../${normalizedPath}`];

                let text: Nullable<string> = null;
                for (const url of candidates) {
                    try {
                        const res = await fetch(url);
                        if (res.ok) {
                            text = await res.text();
                            break;
                        }
                    } catch {
                        // 尝试下一个候选路径
                    }
                }
                if (text === null) {
                    return null;
                }

                const normalizedText = text.replace(/\r\n/g, "\n");
                entry.content = normalizedText;
                entry.lineCount = normalizedText.split("\n").length;
                entry.decorators = entry.language === "typescript"
                    ? SourceCodeService.extractDecorators(normalizedText)
                    : [];
                entry.loaded = true;
                return entry;
            } finally {
                this._loadingPromises.delete(filePath);
            }
        })();

        this._loadingPromises.set(filePath, task);
        return task;
    }

    public getFilesByDir(dir: string): readonly ISourceFileEntry[] {
        return SourceCodeService._rawFiles.filter((file) => file.dir === dir);
    }

    public searchFiles(keyword: string): readonly ISourceFileEntry[] {
        const normalized = keyword.trim().toLowerCase();
        if (!normalized) {
            return SourceCodeService._rawFiles;
        }
        return SourceCodeService._rawFiles.filter(
            (file) =>
                file.name.toLowerCase().includes(normalized) ||
                file.path.toLowerCase().includes(normalized)
        );
    }

    public async copyText(text: string): Promise<boolean> {
        if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
            try {
                await navigator.clipboard.writeText(text);
                return true;
            } catch {
                // 降级到通用拷贝方式
            }
        }
        if (typeof document !== "undefined" && typeof document.execCommand === "function") {
            const textarea = document.createElement("textarea");
            textarea.value = text;
            textarea.style.position = "fixed";
            textarea.style.opacity = "0";
            document.body.appendChild(textarea);
            textarea.select();
            let copied = false;
            try {
                copied = document.execCommand("copy");
            } catch {
                copied = false;
            }
            document.body.removeChild(textarea);
            return copied;
        }
        return false;
    }
}
