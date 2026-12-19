/**
 * 非入池代理服务 (@Component(false))
 * 不注册进 Bean 池且不自动实例化，但保留 proxyClass 提供的 initBean 与 destroy/dispose 清理能力
 */
@Component(false)
export class ManualWidgetService {

    private static _serialCounter: number = 0;

    public readonly serialNo: number;
    public disposed: boolean = false;
    public lastPingPayload: string = "";

    constructor() {
        this.serialNo = ++ManualWidgetService._serialCounter;
    }

    @Actions("DEMO_MANUAL_PING")
    protected onManualPing(payload: string): void {
        this.lastPingPayload = payload;
    }

    public destroy(): void {
        this.disposed = true;
    }

    public dispose(): void {
        this.disposed = true;
    }
}
