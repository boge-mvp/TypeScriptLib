/**
 * 源码清单条目元数据（用于目录树展示与按需加载索引）
 */
export interface ISourceFileManifestEntry {
    readonly path: string;
    readonly title: string;
    readonly category: string;
    readonly language: "typescript" | "json" | "javascript" | "css";
    readonly layoutRef?: string;
}

/**
 * 按需加载的源码文件完整条目
 */
export interface ISourceFileEntry extends ISourceFileManifestEntry {
    readonly content: string;
    readonly lines: number;
    readonly sizeBytes: number;
}
