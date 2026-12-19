/**
 * 默认无参 @Component 单例计数与日志存储服务
 * 自动实例化并同时注册首字母大写/小写双形式 key
 */
@Component
export class SingletonCounterService {

    private static _nextInstanceId: number = 0;

    public readonly instanceId: number;
    public visitCount: number = 0;
    public readonly logHistory: Array<{ tag: string; message: string; level: string; time: string }> = [];

    constructor() {
        this.instanceId = ++SingletonCounterService._nextInstanceId;
    }

    public incVisit(): number {
        this.visitCount += 1;
        return this.visitCount;
    }

    public appendLog(tag: string, message: string, level: string = "info"): { tag: string; message: string; level: string; time: string } {
        const now = new Date();
        const pad = (n: number): string => String(n).padStart(2, "0");
        const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
        const entry = { tag, message, level, time };
        this.logHistory.unshift(entry);
        return entry;
    }

    public clearLogs(): void {
        this.logHistory.length = 0;
    }
}
