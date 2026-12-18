import View = tsCore.View;
import GComponent = fgui.GComponent;
import GGraph = fgui.GGraph;
import GTextField = fgui.GTextField;
import GButton = fgui.GButton;
import ShaderGraph = tsCore.ShaderGraph;
import flowVs from "../../res/shaders/flow_light.vs";
import neonPulseFs from "../../res/shaders/neon_pulse.fs";

/**
 * 图层定义接口
 */
interface ILayerItem {
    id: string; // "bg" | "grid" | "flow" | "halo"
    name: string;
    type: "vector" | "shader";
    enabled: boolean;
    color: string;
    row?: GComponent;
}

/**
 * 2. 矢量图元与 GPU 着色器统一视图控制器 (GraphView)
 *
 * 对应布局文件: res/layout/graphPanel.json
 * 展示：
 * 2.1 原生多态几何（矩形/独立对角圆角/圆/椭圆/正三五六边形/调制五角星/八角星/菱形）；
 * 2.2 ShaderGraph 着色器复合图元（单节点物理合一：自绘矢量+准星+文字、动态增删 Pass、原生拖拽调序与独立显隐）；
 * 2.3 ShaderGraph 2D 渐变展厅（全声明式 type="shadergraph" 零纹理着色器实现 6 大高保真渐变）。
 */
@UIBindView("res/layout/graphPanel.json")
export class GraphView extends View {

    // ---------- 2.2 ShaderGraph 核心多 Pass 着色器控件 ----------
    @Fgui("shaderGraphDemo")
    private shaderGraphDemo!: ShaderGraph;

    @Fgui("btnResetOrder")
    private btnResetOrder!: GButton;

    @Fgui("btnChangeColor")
    private btnChangeColor!: GButton;

    @Fgui("btnTogglePulsePass")
    private btnTogglePulsePass!: GButton;

    @Fgui("txtEGraphStatus")
    private txtEGraphStatus!: GTextField;

    // ---------- 2.3 ShaderGraph 2D 渐变展厅 ----------
    @Fgui("gradSunset")
    private gradSunset!: ShaderGraph;

    @Fgui("gradCyber")
    private gradCyber!: ShaderGraph;

    @Fgui("gradAurora")
    private gradAurora!: ShaderGraph;

    @Fgui("gradConic")
    private gradConic!: ShaderGraph;

    @Fgui("gradShimmer")
    private gradShimmer!: ShaderGraph;

    @Fgui("gradSphere")
    private gradSphere!: ShaderGraph;

    @Fgui("txtShaderStatus")
    private txtShaderStatus!: GTextField;

    // 内部状态
    private currentSunsetAngle: number = 45;
    private isShimmerAnimating: boolean = true;
    private shimmerTime: number = 0;
    private hasPulsePass: boolean = false;

    // 2.2 图层管线状态（UI 从上到下：索引 0 为最顶层，索引 5 为最底层；3 个独立矢量层 + 3 个 ShaderPass）
    private layers: ILayerItem[] = [
        { id: "title", name: "1. 描边文本层", type: "vector", enabled: true, color: "#f8fafc" },
        { id: "reticle", name: "2. 科技准星层", type: "vector", enabled: true, color: "#38bdf8" },
        { id: "halo", name: "3. 全息呼吸光核", type: "shader", enabled: true, color: "#60a5fa" },
        { id: "flow", name: "4. 45° 动态扫光", type: "shader", enabled: true, color: "#f472b6" },
        { id: "grid", name: "5. 赛博扫描网格", type: "shader", enabled: true, color: "#34d399" },
        { id: "bg", name: "6. 原生矢量底板", type: "vector", enabled: true, color: "#fbbf24" }
    ];

    private draggingRow: GComponent | null = null;
    private readonly rowStartX: number = 382;
    private readonly rowStartY: number = 260;
    private readonly rowStepY: number = 27;
    private currentColorIndex: number = 0;
    private egraphClickCount: number = 0;
    private elapsedTime: number = 0;

    private readonly lightColors = [
        { name: "冰蓝流光", val: new Float32Array([0.22, 0.74, 0.97, 1.0]) },
        { name: "极光辉金", val: new Float32Array([0.98, 0.85, 0.38, 1.0]) },
        { name: "霓虹荧紫", val: new Float32Array([0.91, 0.33, 0.98, 1.0]) },
        { name: "翡翠流翠", val: new Float32Array([0.20, 0.92, 0.56, 1.0]) }
    ];

    protected override onConstruct(): void {
        super.onConstruct();

        // 2.2 与 2.3 的 Shader/矢量图层均已由 graphPanel.json 声明式构建并自动挂载，此处仅绑定交互与帧循环
        Laya.timer.frameLoop(1, this, this.onEGraphFrame);
        this.setupLayerConsoleUI();
        this.applyLayersToRenderPipeline();
    }

    /**
     * 初始化图层控制台交互绑定（直接采用 FGUI 原生组件拖拽 draggable + dragBounds + DRAG_* 事件）
     */
    protected setupLayerConsoleUI(): void {
        for (let i = 0; i < this.layers.length; i++) {
            const row = this.getChild(`layerRow_${i}`) as GComponent;
            if (!row) continue;

            this.layers[i].row = row;

            // FGUI 原生拖拽生命周期事件（整行容器已声明 opaque: true, draggable: true）
            row.on(fgui.Events.DRAG_START, this, () => this.onLayerDragStart(row));
            row.on(fgui.Events.DRAG_MOVE, this, () => this.onLayerDragMove(row));
            row.on(fgui.Events.DRAG_END, this, () => this.onLayerDragEnd(row));

            // 右侧操作按钮：阻断 MOUSE_DOWN 避免触发整行拖拽，按当前行索引动态响应
            const btnUp = row.getChild("btnUp") as GButton;
            const btnDown = row.getChild("btnDown") as GButton;
            const btnVis = row.getChild("btnVis") as GButton;

            if (btnUp) {
                btnUp.on(Laya.Event.MOUSE_DOWN, this, (e: Laya.Event) => e.stopPropagation());
                btnUp.onClick(this, () => this.moveLayerStep(this.layers.findIndex(l => l.row === row), -1));
            }
            if (btnDown) {
                btnDown.on(Laya.Event.MOUSE_DOWN, this, (e: Laya.Event) => e.stopPropagation());
                btnDown.onClick(this, () => this.moveLayerStep(this.layers.findIndex(l => l.row === row), 1));
            }
            if (btnVis) {
                btnVis.on(Laya.Event.MOUSE_DOWN, this, (e: Laya.Event) => e.stopPropagation());
                btnVis.onClick(this, () => this.toggleLayerVisibility(this.layers.findIndex(l => l.row === row)));
            }
        }
        this.refreshLayerListUI();
    }

    protected onLayerDragStart(row: GComponent): void {
        // FGUI dragBounds 基于 GRoot 全局坐标系，实时转换确保严格锁定垂直轨道
        const maxIdx = this.layers.length - 1;
        row.dragBounds = this.localToGlobalRect(this.rowStartX, this.rowStartY, 278, this.rowStepY * maxIdx + 25);
        this.draggingRow = row;
        this.setChildIndex(row, this.numChildren - 1);
        this.refreshLayerListUI();
    }

    protected onLayerDragMove(row: GComponent): void {
        const currentIdx = this.layers.findIndex(l => l.row === row);
        if (currentIdx < 0) return;

        const maxIdx = this.layers.length - 1;
        const targetIdx = Math.max(0, Math.min(maxIdx, Math.round((row.y - this.rowStartY) / this.rowStepY)));
        if (targetIdx !== currentIdx) {
            const [item] = this.layers.splice(currentIdx, 1);
            this.layers.splice(targetIdx, 0, item);
            this.applyLayersToRenderPipeline();
        }
    }

    protected onLayerDragEnd(_row: GComponent): void {
        this.draggingRow = null;
        this.refreshLayerListUI();
    }

    /**
     * 点击 ▲ / ▼ 按钮单步上下移动图层
     */
    protected moveLayerStep(index: number, delta: number): void {
        const target = index + delta;
        if (index < 0 || target < 0 || target >= this.layers.length) return;

        const [item] = this.layers.splice(index, 1);
        this.layers.splice(target, 0, item);
        this.applyLayersToRenderPipeline();
    }

    /**
     * 切换指定图层的独立显隐
     */
    protected toggleLayerVisibility(index: number): void {
        if (index < 0 || index >= this.layers.length) return;
        this.layers[index].enabled = !this.layers[index].enabled;
        this.applyLayersToRenderPipeline();
    }

    /**
     * 将当前图层顺序与显隐应用到 ShaderGraph 渲染管线
     */
    protected applyLayersToRenderPipeline(): void {
        if (!this.shaderGraphDemo) return;

        // 1. 各独立矢量图层与 Shader 通道显隐控制
        for (const layer of this.layers) {
            if (layer.type === "vector") {
                this.shaderGraphDemo.setLayerEnabled(layer.id, layer.enabled);
            } else {
                this.shaderGraphDemo.setShaderEnabled(layer.id, layer.enabled);
            }
        }

        // 2. 渲染队列顺序（UI 从上到下为顶层->底层；光栅化提交从底到顶）
        const renderOrder: string[] = [];
        for (let i = this.layers.length - 1; i >= 0; i--) {
            renderOrder.push(this.layers[i].id);
        }
        if (this.hasPulsePass) {
            renderOrder.push("neon_pulse");
        }

        this.shaderGraphDemo.setRenderOrder(renderOrder);
        this.refreshLayerListUI();
        this.refreshEGraphStatus();
    }

    /**
     * 刷新图层列表 UI 的坐标排布、标签与按钮状态
     */
    protected refreshLayerListUI(): void {
        for (let i = 0; i < this.layers.length; i++) {
            const layer = this.layers[i];
            const row = layer.row;
            if (!row) continue;

            const isDragged = (row === this.draggingRow);
            if (!isDragged) {
                row.setXY(this.rowStartX, this.rowStartY + i * this.rowStepY);
            }

            const rowBg = row.getChild("bg") as GGraph;
            const rowTitle = row.getChild("title") as GTextField;
            const btnVis = row.getChild("btnVis") as GButton;

            if (rowBg) {
                const borderColor = isDragged ? "#38bdf8" : (layer.enabled ? "#334155" : "#1e293b");
                const bgColor = isDragged ? "#0f3a5c" : (layer.enabled ? "#1e293b" : "#0d1527");
                rowBg.drawRect(isDragged ? 2 : 1, borderColor, bgColor, [4, 4, 4, 4]);
            }
            if (rowTitle) {
                const maxIdx = this.layers.length - 1;
                const prefix = i === 0 ? "🔝" : (i === maxIdx ? "🔻" : "↕️");
                const typeTag = layer.type === "vector" ? "[矢量]" : "[Pass]";
                rowTitle.text = `${prefix} ${typeTag} ${layer.name.slice(3)}`;
                rowTitle.color = layer.enabled ? layer.color : "#64748b";
            }
            if (btnVis) {
                btnVis.title = layer.enabled ? "👁 显示" : "🚫 隐藏";
            }
        }

        // 动态感知默认层级状态，提示用户可一键重置
        const btnReset = this.getChild("btnResetOrder") as GButton;
        if (btnReset) {
            const defaultOrder = ["title", "reticle", "halo", "flow", "grid", "bg"];
            const isDefault = this.layers.length === defaultOrder.length &&
                this.layers.every((l, idx) => l.id === defaultOrder[idx] && l.enabled);

            btnReset.title = isDefault ? "↺ 恢复默认" : "↺ 恢复 (已改)";
        }
    }

    private onEGraphFrame(): void {
        const delta = Math.min(Laya.timer.delta, 100) * 0.001;
        this.elapsedTime += delta;

        // 统一更新 2.2 ShaderGraph 着色器通道的 u_time Uniform
        if (this.shaderGraphDemo) {
            this.shaderGraphDemo.updateUniforms({ u_time: this.elapsedTime });
        }

        // 统一更新 2.3 流光扫射 ShaderGraph 的 u_time Uniform
        if (this.isShimmerAnimating && this.gradShimmer) {
            this.shimmerTime += delta;
            this.gradShimmer.setUniform("u_time", this.shimmerTime, "gradient");
        }
    }

    private refreshEGraphStatus(): void {
        if (!this.txtEGraphStatus || !this.shaderGraphDemo) return;

        const count = this.shaderGraphDemo.getShaderCount();
        const activeNames = this.layers.filter(l => l.enabled).map(l => l.name.slice(3)).join(" ➔ ");
        const colorName = this.lightColors[this.currentColorIndex].name;
        const pulseText = this.hasPulsePass ? " | +脉冲Pass" : "";

        this.txtEGraphStatus.text =
            `【监控】通道:${count}${pulseText} | 扫光:${colorName} | 变色:#${this.egraphClickCount}\n` +
            `• 顶➜底: ${this.layers.map((l) => `${l.name.slice(3, 7)}(${l.enabled ? "✔" : "✖"})`).join(" | ")}\n` +
            `• 链路: ${activeNames || "(全部隐藏)"}`;
    }

    @ClickOn("btnResetOrder")
    protected onResetOrderClick(): void {
        const defaultOrder = ["title", "reticle", "halo", "flow", "grid", "bg"];
        this.layers.sort((a, b) => defaultOrder.indexOf(a.id) - defaultOrder.indexOf(b.id));
        for (const layer of this.layers) {
            layer.enabled = true;
        }
        this.applyLayersToRenderPipeline();
    }

    @ClickOn("btnChangeColor")
    protected onChangeColorClick(): void {
        this.currentColorIndex = (this.currentColorIndex + 1) % this.lightColors.length;
        const target = this.lightColors[this.currentColorIndex];
        // 增删改查之“改”：更新扫光与全息光核颜色
        this.shaderGraphDemo.setUniform("u_lightColor", target.val, "flow");
        this.shaderGraphDemo.setUniform("u_haloColor", target.val, "halo");
        if (this.btnChangeColor) {
            this.btnChangeColor.title = `🎨 ${target.name.slice(0, 2)}`;
        }
        this.refreshEGraphStatus();
    }

    @ClickOn("btnTogglePulsePass")
    protected onTogglePulsePassClick(): void {
        if (!this.shaderGraphDemo) return;
        this.hasPulsePass = !this.hasPulsePass;

        if (this.hasPulsePass) {
            // 增删改查之“增”：运行时动态追加第 4 个霓虹脉冲描边着色器 Pass
            this.shaderGraphDemo.addShader("neon_pulse", flowVs, neonPulseFs, {
                u_time: this.elapsedTime,
                u_rectSize: [this.shaderGraphDemo.width, this.shaderGraphDemo.height],
                u_pulseColor: new Float32Array([0.91, 0.33, 0.98, 0.95])
            });
            if (this.btnTogglePulsePass) {
                this.btnTogglePulsePass.title = "✨ -脉冲Pass";
            }
        } else {
            // 增删改查之“删”：运行时动态移除霓虹脉冲着色器 Pass
            this.shaderGraphDemo.removeShader("neon_pulse");
            if (this.btnTogglePulsePass) {
                this.btnTogglePulsePass.title = "✨ +脉冲Pass";
            }
        }
        this.refreshEGraphStatus();
    }

    @ClickOn("shaderGraphDemo")
    protected onEGraphClick(): void {
        if (!this.shaderGraphDemo) return;
        this.egraphClickCount++;
        const bgColors = ["#0f2042", "#064e3b", "#4c1d95", "#701a75", "#78350f"];
        const borderColors = ["#38bdf8", "#34d399", "#c084fc", "#f472b6", "#fbbf24"];
        const idx = this.egraphClickCount % bgColors.length;
        const bgColor = bgColors[idx];
        const borderColor = borderColors[idx];
        const w = this.shaderGraphDemo.width;
        const h = this.shaderGraphDemo.height;

        // 仅局部清理并重绘 "bg" 与 "reticle" 独立矢量层，保留 "title" 与全部 Shader 完好无损
        this.shaderGraphDemo.clearGraphics("bg");
        this.shaderGraphDemo.drawRoundRect(2, borderColor, bgColor, 8, 8, 8, 8, "bg");

        this.shaderGraphDemo.clearGraphics("reticle");
        const pad = 10;
        const len = 14;
        this.shaderGraphDemo.drawLine(pad, pad, pad + len, pad, borderColor, 2, "reticle");
        this.shaderGraphDemo.drawLine(pad, pad, pad, pad + len, borderColor, 2, "reticle");
        this.shaderGraphDemo.drawLine(w - pad, pad, w - pad - len, pad, borderColor, 2, "reticle");
        this.shaderGraphDemo.drawLine(w - pad, pad, w - pad, pad + len, borderColor, 2, "reticle");
        this.shaderGraphDemo.drawLine(pad, h - pad, pad + len, h - pad, borderColor, 2, "reticle");
        this.shaderGraphDemo.drawLine(pad, h - pad, pad, h - pad - len, borderColor, 2, "reticle");
        this.shaderGraphDemo.drawLine(w - pad, h - pad, w - pad - len, h - pad, borderColor, 2, "reticle");
        this.shaderGraphDemo.drawLine(w - pad, h - pad, w - pad, h - pad - len, borderColor, 2, "reticle");

        this.refreshEGraphStatus();
    }

    @ClickOn("btnToggleAnim")
    protected onToggleAnimClick(): void {
        this.isShimmerAnimating = !this.isShimmerAnimating;

        if (this.txtShaderStatus) {
            this.txtShaderStatus.text = this.isShimmerAnimating
                ? "流光动画状态：已恢复播放 (ShaderGraph.setUniform 正在驱动 u_time 实时自增)"
                : "流光动画状态：已暂停 (u_time 冻结，显卡维持最后渲染帧状态)";
        }
    }

    @ClickOn("btnChangeAngle")
    protected onChangeAngleClick(): void {
        if (!this.gradSunset) return;
        this.currentSunsetAngle = (this.currentSunsetAngle + 45) % 360;
        this.gradSunset.setUniform("u_angle", (this.currentSunsetAngle * Math.PI) / 180, "gradient");
        if (this.txtShaderStatus) {
            this.txtShaderStatus.text = `日落渐变角度：已动态更新为 ${this.currentSunsetAngle}° (ShaderGraph Uniform 即时响应)`;
        }
    }

    public override dispose(): void {
        Laya.timer.clear(this, this.onEGraphFrame);
        super.dispose();
    }
}
