/**
 * 构建期采集的真实源码文件条目
 */
export interface ISourceFileEntry {
    readonly path: string;
    readonly name: string;
    readonly category: string;
    readonly decorators: readonly string[];
    readonly lineCount: number;
    readonly content: string;
}
