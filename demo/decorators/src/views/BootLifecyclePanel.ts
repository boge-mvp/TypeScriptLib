import App = tsCore.App;
import View = tsCore.View;

import { AppConfigBean } from "../services/AppConfigBean";

/**
 * Tab 4：@AppMain / @Bean / @Ready 应用启动生命周期演示面板
 */
@UIBindView("res/layout/bootLifecyclePanel.json")
export class BootLifecyclePanel extends View {

    @Resource("createAppConfigBean")
    private configBean!: AppConfigBean;

    @Fgui("bootStatusText")
    private bootStatusText!: fgui.GTextField;

    private _probeSeq: number = 0;

    protected override onConstruct(): void {
        super.onConstruct();
        this.refreshBootStatus();
        Laya.timer.callLater(this, this.refreshBootStatus);
    }

    @ClickOn("btnRefreshBoot")
    protected onRefreshBootClick(): void {
        this.refreshBootStatus();
        const pooled = this.getPooledBean();
        const same = Boolean(
            this.configBean && pooled === this.configBean
        );
        const count = this.configBean?.bootTimeline.length ?? 0;
        App.inst.sendAction(
            "DEMO_LOG",
            "@AppMain/@Ready",
            `启动复核: timeline=${count} 项, 单例一致=${same}`,
            same ? "ok" : "warn"
        );
    }

    @ClickOn("btnAppendBootStep")
    protected onAppendBootStepClick(): void {
        this._probeSeq += 1;
        this.configBean?.recordStep(`探针写入 #${this._probeSeq}`);
        this.refreshBootStatus();
        const pooled = this.getPooledBean();
        const same = Boolean(
            this.configBean && pooled === this.configBean
        );
        const total = this.configBean?.bootTimeline.length ?? 0;
        App.inst.sendAction(
            "DEMO_LOG",
            "@Bean",
            `探针 #${this._probeSeq} 已写入, 单例=${same}, 共 ${total}`,
            same ? "ok" : "warn"
        );
    }

    private getPooledBean(): Nullable<AppConfigBean> {
        return getBean<AppConfigBean>("createAppConfigBean") ?? null;
    }

    private refreshBootStatus(): void {
        if (!this.bootStatusText) {
            return;
        }
        const bean = this.configBean;
        const pooled = this.getPooledBean();
        const same = Boolean(bean && pooled === bean);
        const timeline = bean ? bean.bootTimeline : [];
        const createdStr = bean
            ? new Date(bean.createdAt).toLocaleTimeString()
            : "N/A";
        const preview = timeline.slice(-6).map(
            (step, idx) => `  ${idx + 1}. ${step}`
        );

        this.bootStatusText.text = [
            "标准启动顺序:",
            "  1) @Bean createAppConfigBean() 创建 AppConfigBean",
            "  2) @AppMain DecoratorTestApp.start() 执行",
            "  3) @Ready onAppReady() 挂载 MainView",
            "",
            `Bean 实例标题: ${bean?.appTitle ?? "N/A"}`,
            `Bean 创建时间: ${createdStr} (全局唯一=${same})`,
            `bootTimeline (${timeline.length} 条, 展示最近 6 条):`,
            ...(preview.length > 0 ? preview : ["  (初始化中...)"])
        ].join("\n");
    }
}
