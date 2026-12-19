/**
 * 实时运行事件日志记录契约
 */
export interface ILogRecord {
    readonly tag: string;
    readonly message: string;
    readonly level: string;
    readonly time: string;
}
