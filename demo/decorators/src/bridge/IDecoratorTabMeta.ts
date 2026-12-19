/**
 * 装饰器实验台单个专题页元数据契约
 */
export interface IDecoratorTabMeta {
    readonly index: number;
    readonly shortTitle: string;
    readonly subtitle: string;
    readonly decorators: readonly string[];
    readonly sourceFiles: readonly string[];
}
