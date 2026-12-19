/**
 * 应用配置 POJO 实体（不加 @Component）
 * 由 DecoratorTestApp 中的 @Bean 工厂方法创建并注入全局 Bean 容器
 */
export class AppConfigBean {

    public appTitle: string;
    public bootTimeline: string[];
    public createdAt: number;

    constructor(appTitle: string = "TSCore Decorators Full-Feature Testbench") {
        this.appTitle = appTitle;
        this.bootTimeline = [];
        this.createdAt = Date.now();
    }

    public recordStep(step: string): void {
        if (step.trim().length > 0) {
            this.bootTimeline.push(step);
        }
    }
}
