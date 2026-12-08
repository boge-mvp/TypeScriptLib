import GComponent = fgui.GComponent;
import GGraph = fgui.GGraph;
import GTextField = fgui.GTextField;
import { GradientShaderSprite, IGradientShaderOptions } from "./GradientShaderSprite";

/**
 * 1. 文本与矢量图元交互控制器
 */
@UIBindView("res/layout/textGraphPanel.json")
export class TextGraphView extends GComponent {

    @Fgui("richLinkStatus")
    private richLinkStatus!: GTextField;

    @Fgui("gradSunset")
    private gradSunset!: GGraph;

    @Fgui("gradCyber")
    private gradCyber!: GGraph;

    @Fgui("gradAurora")
    private gradAurora!: GGraph;

    @Fgui("gradConic")
    private gradConic!: GGraph;

    @Fgui("gradShimmer")
    private gradShimmer!: GGraph;

    @Fgui("gradSphere")
    private gradSphere!: GGraph;

    protected onConstruct(): void {
        super.onConstruct();
        this.mountGradient(this.gradSunset, {
            width: 88, height: 86, gradType: 0, angleDeg: 45, cornerRadius: 12,
            colors: ["#ff512f", "#dd2476", "#ffb347"]
        });
        this.mountGradient(this.gradCyber, {
            width: 88, height: 86, gradType: 0, angleDeg: 135, cornerRadius: 12,
            colors: ["#00f5d4", "#7b2cbf", "#f72585"]
        });
        this.mountGradient(this.gradAurora, {
            width: 88, height: 86, gradType: 1, cornerRadius: 12,
            colors: ["#a8ff78", "#38bdf8", "#0f172a"]
        });
        this.mountGradient(this.gradConic, {
            width: 88, height: 86, gradType: 2, cornerRadius: 43,
            colors: ["#ff0080", "#7928ca", "#00dfd8"]
        });
        this.mountGradient(this.gradShimmer, {
            width: 88, height: 86, gradType: 3, angleDeg: 35, cornerRadius: 12,
            colors: ["#1e3a8a", "#3b82f6", "#93c5fd"], animated: true
        });
        this.mountGradient(this.gradSphere, {
            width: 88, height: 86, gradType: 4, cornerRadius: 43,
            colors: ["#ffffff", "#38bdf8", "#1e293b"]
        });
    }

    private mountGradient(holder: GGraph, options: IGradientShaderOptions): void {
        if (!holder) return;
        holder.setNativeObject(new GradientShaderSprite(options));
    }

    @EventOn(Laya.Event.LINK, "richTextSample")
    protected onRichLinkClick(url: string): void {
        if (this.richLinkStatus) {
            this.richLinkStatus.text = `超链接点击回执：已捕获事件 [${url}] (${new Date().toLocaleTimeString()})`;
        }
    }
}
