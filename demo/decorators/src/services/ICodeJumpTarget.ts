/**
 * Ctrl + 点击代码跳转目标定位信息
 */
export interface ICodeJumpTarget {
    readonly filePath: string;
    readonly line: number;
    readonly label: string;
    readonly startOffset?: number;
    readonly endOffset?: number;
    readonly symbolName?: string;
}
