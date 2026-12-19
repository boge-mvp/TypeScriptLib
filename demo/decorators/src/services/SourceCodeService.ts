import { ISourceFileEntry } from "./ISourceFileEntry";

/**
 * 真实源码清单管理与纯文本/剪贴板服务（由浏览器端 Prism.js 执行语法高亮）
 */
@Component
export class SourceCodeService {

    private static _rawFiles: ISourceFileEntry[] = [];

    public static setRawBundle(rawData: unknown): void {
        if (!rawData || typeof rawData !== "object") {
            SourceCodeService._rawFiles = [];
            return;
        }
        const record = rawData as { files?: unknown };
        if (!Array.isArray(record.files)) {
            SourceCodeService._rawFiles = [];
            return;
        }
        const list: ISourceFileEntry[] = [];
        for (const item of record.files) {
            if (!item || typeof item !== "object") continue;
            const f = item as Partial<ISourceFileEntry>;
            if (typeof f.path === "string" && typeof f.content === "string") {
                list.push({
                    path: f.path,
                    name: typeof f.name === "string" ? f.name : f.path,
                    category: typeof f.category === "string" ? f.category : "源码",
                    decorators: Array.isArray(f.decorators)
                        ? f.decorators.filter((d): d is string => typeof d === "string")
                        : [],
                    lineCount: typeof f.lineCount === "number"
                        ? f.lineCount
                        : f.content.split(/\r?\n/).length,
                    content: f.content
                });
            }
        }
        SourceCodeService._rawFiles = list;
    }

    public getAllFiles(): readonly ISourceFileEntry[] {
        return SourceCodeService._rawFiles;
    }

    public getFileByPath(filePath: string): Nullable<ISourceFileEntry> {
        for (const file of SourceCodeService._rawFiles) {
            if (file.path === filePath) {
                return file;
            }
        }
        return null;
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
