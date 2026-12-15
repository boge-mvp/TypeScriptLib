import GGraph = fgui.GGraph;
import { ShaderSprite2D } from "../shader/ShaderSprite2D";
import { ShaderPass, IShaderPassOptions } from "../shader/ShaderPass";

/**
 * GPU 2D 着色器复合图元组件 (ShaderGraph)
 *
 * 架构定位与核心优势：
 * 1. 继承 fgui.GGraph，底层显示对象重写为 ShaderSprite2D，彻底接管原生渲染流与光栅化顺序；
 * 2. 原生矢量绘图（drawRect / drawEllipse / drawPolygon / drawLine / drawText）与任意多 Pass 2D Shader 在单节点物理合一；
 * 3. 提供完备的 Shader 增删改查 (CRUD) 与底层光栅化层叠顺序调配 API（如 setRenderOrder / setShaderEnabled）。
 */
export class ShaderGraph extends GGraph {
    /**
     * 重写底层显示对象工厂：实例化兼具原生绘图与 Shader 多通道能力的 ShaderSprite2D
     */
    protected override createDisplayObject(): void {
        this._displayObject = new ShaderSprite2D();
        this._displayObject["$owner"] = this;
    }

    /**
     * 强类型获取底层的混合宿主精灵
     */
    public get shaderSprite(): ShaderSprite2D {
        return this._displayObject as ShaderSprite2D;
    }

    /**
     * 获取原生矢量绘制画布 (Laya.Graphics)
     */
    public get graphics(): Laya.Graphics {
        return this.shaderSprite.graphics;
    }

    /**
     * 获取指定命名矢量图层的 Laya.Graphics 画布（默认返回 "graphics" 层）
     */
    public getVectorGraphics(layerName: string = "graphics"): Laya.Graphics {
        return this.shaderSprite.getOrCreateVectorLayer(layerName).graphics;
    }

    /**
     * 绘制矩形或圆角矩形（支持末尾指定 layerName 自动分层，默认为 "graphics"）
     */
    public override drawRect(
        lineSize: number,
        lineColor: string,
        fillColor: string,
        corner?: number[],
        layerName: string = "graphics"
    ): void {
        if (!layerName || layerName === "graphics") {
            super.drawRect(lineSize, lineColor, fillColor, corner);
            return;
        }
        const g = this.shaderSprite.getOrCreateVectorLayer(layerName).graphics;
        const w = this.width;
        const h = this.height;
        const fc = fillColor || null;
        const lc = lineSize > 0 ? lineColor : null;
        if (corner && corner.length >= 4) {
            const paths = [
                ["moveTo", corner[0], 0],
                ["lineTo", w - corner[1], 0],
                ["arcTo", w, 0, w, corner[1], corner[1]],
                ["lineTo", w, h - corner[3]],
                ["arcTo", w, h, w - corner[3], h, corner[3]],
                ["lineTo", corner[2], h],
                ["arcTo", 0, h, 0, h - corner[2], corner[2]],
                ["lineTo", 0, corner[0]],
                ["arcTo", 0, 0, corner[0], 0, corner[0]],
                ["closePath"]
            ];
            g.drawPath(
                0,
                0,
                paths,
                fc ? { fillStyle: fc } : null,
                lc ? { strokeStyle: lc, lineWidth: lineSize } : null
            );
        } else {
            g.drawRect(0, 0, w, h, fc, lc, lineSize);
        }
        this._displayObject.repaint();
    }

    /**
     * 绘制独立圆角矩形（支持末尾指定 layerName 自动分层）
     */
    drawRoundRect(
        lineSize: number,
        lineColor: string,
        fillColor: string,
        topLeftRadius: number,
        topRightRadius: number,
        bottomLeftRadius: number,
        bottomRightRadius: number,
        layerName: string = "graphics"
    ): void {
        if (!layerName || layerName === "graphics") {
            super.drawRoundRect(lineSize, lineColor, fillColor, topLeftRadius, topRightRadius, bottomLeftRadius, bottomRightRadius);
            return;
        }
        this.drawRect(
            lineSize,
            lineColor,
            fillColor,
            [topLeftRadius, topRightRadius, bottomLeftRadius, bottomRightRadius],
            layerName
        );
    }

    /**
     * 绘制正圆 / 椭圆（支持末尾指定 layerName 自动分层）
     */
    public override drawEllipse(
        lineSize: number,
        lineColor: string,
        fillColor: string,
        layerName: string = "graphics"
    ): void {
        if (!layerName || layerName === "graphics") {
            super.drawEllipse(lineSize, lineColor, fillColor);
            return;
        }
        const g = this.shaderSprite.getOrCreateVectorLayer(layerName).graphics;
        const w = this.width;
        const h = this.height;
        g.drawCircle(w / 2, h / 2, w / 2, fillColor || null, lineSize > 0 ? lineColor : null, lineSize);
        this._displayObject.repaint();
    }

    /**
     * 绘制任意多边形（支持末尾指定 layerName 自动分层）
     */
    public override drawPolygon(
        lineSize: number,
        lineColor: string,
        fillColor: string,
        points: number[],
        layerName: string = "graphics"
    ): void {
        if (!layerName || layerName === "graphics") {
            super.drawPolygon(lineSize, lineColor, fillColor, points);
            return;
        }
        const g = this.shaderSprite.getOrCreateVectorLayer(layerName).graphics;
        g.drawPoly(0, 0, points, fillColor || null, lineSize > 0 ? lineColor : null, lineSize);
        this._displayObject.repaint();
    }

    /**
     * 绘制正多边形 / 星形（支持末尾指定 layerName 自动分层）
     */
    public override drawRegularPolygon(
        lineSize: number,
        lineColor: string,
        fillColor: string,
        sides: number,
        startAngle: number = 0,
        distances?: number[],
        layerName: string = "graphics"
    ): void {
        if (!layerName || layerName === "graphics") {
            super.drawRegularPolygon(lineSize, lineColor, fillColor, sides, startAngle, distances);
            return;
        }
        const g = this.shaderSprite.getOrCreateVectorLayer(layerName).graphics;
        const radius = Math.min(this.width, this.height) / 2;
        const pts: number[] = [];
        let angle = Laya.Utils.toRadian(startAngle);
        const deltaAngle = (2 * Math.PI) / sides;
        for (let i = 0; i < sides; i++) {
            const dist = distances && !isNaN(distances[i]) ? distances[i] : 1;
            pts.push(radius + radius * dist * Math.cos(angle), radius + radius * dist * Math.sin(angle));
            angle += deltaAngle;
        }
        g.drawPoly(0, 0, pts, fillColor || null, lineSize > 0 ? lineColor : null, lineSize);
        this._displayObject.repaint();
    }

    /**
     * 直接在指定矢量图层绘制直线（默认为 "graphics"）
     */
    public drawLine(
        fromX: number,
        fromY: number,
        toX: number,
        toY: number,
        lineColor: string,
        lineWidth: number = 2,
        layerName: string = "graphics"
    ): void {
        const g = this.shaderSprite.getOrCreateVectorLayer(layerName).graphics;
        g.drawLine(fromX, fromY, toX, toY, lineColor, lineWidth);
        this._displayObject.repaint();
    }

    /**
     * 直接在指定矢量图层绘制文字（默认为 "graphics"）
     */
    public drawText(
        text: string,
        x: number,
        y: number,
        font: string = "14px Arial",
        color: string = "#ffffff",
        align: string = "center",
        borderColor?: string,
        lineWidth: number = 2,
        lineHeight: number = 18,
        layerName: string = "graphics"
    ): void {
        const g = this.shaderSprite.getOrCreateVectorLayer(layerName).graphics;
        const lines = String(text).split("\n");
        for (let i = 0; i < lines.length; i++) {
            const lineY = y + i * lineHeight;
            if (borderColor) {
                g.fillBorderText(lines[i], x, lineY, font, color, align, lineWidth, borderColor);
            } else {
                g.fillText(lines[i], x, lineY, font, color, align);
            }
        }
        this._displayObject.repaint();
    }

    // ==================== 1. 增 (Create / Add) ====================

    /**
     * 追加一个命名的 Shader 渲染通道
     * @param name 唯一标识名称（用于后续查、改、删、调序）
     * @param vs 顶点着色器源码字符串（可通过 import 导入）
     * @param fs 片段着色器源码字符串（可通过 import 导入）
     * @param uniforms 初始 Uniform 变量字典
     * @param options 配置选项（如混合模式 blendMode、是否启用 enabled）
     */
    public addShader(
        name: string,
        vs: string,
        fs: string,
        uniforms?: Record<string, any>,
        options?: IShaderPassOptions
    ): ShaderPass {
        return this.shaderSprite.addPass(name, vs, fs, uniforms, options);
    }

    /**
     * 在指定通道索引插入 Shader 通道
     */
    public addShaderAt(
        index: number,
        name: string,
        vs: string,
        fs: string,
        uniforms?: Record<string, any>,
        options?: IShaderPassOptions
    ): ShaderPass {
        return this.shaderSprite.addPassAt(index, name, vs, fs, uniforms, options);
    }

    /**
     * 单独设置（独占模式）：清空其他所有着色器通道，仅激活当前 Shader
     */
    public setShader(
        name: string,
        vs: string,
        fs: string,
        uniforms?: Record<string, any>,
        keepGraphics: boolean = true
    ): ShaderPass {
        return this.shaderSprite.setShader(name, vs, fs, uniforms, keepGraphics);
    }

    // ==================== 2. 删 (Delete / Remove) ====================

    /**
     * 按名称或实例移除指定的 Shader 通道
     */
    public removeShader(nameOrPass: string | ShaderPass): boolean {
        return this.shaderSprite.removePass(nameOrPass);
    }

    /**
     * 按通道索引移除指定的 Shader 通道
     */
    public removeShaderAt(index: number): Nullable<ShaderPass> {
        return this.shaderSprite.removePassAt(index);
    }

    /**
     * 清空指定原生矢量图层，或不传参清空所有原生矢量图层（保留 Shader 通道）
     */
    clearGraphics(layerName?: string): void {
        if (layerName === undefined || layerName === "graphics") {
            super.clearGraphics();
        }
        this.shaderSprite.clearVectorLayer(layerName);
    }

    /**
     * 清空所有 Shader 通道（保留原生矢量图层）
     */
    public clearShaders(): void {
        this.shaderSprite.clearPasses();
    }

    /**
     * 双模式全量清空：同时清空全部原生矢量图层与全部 Shader 通道
     */
    public clear(): void {
        this.clearGraphics();
        this.clearShaders();
    }

    // ==================== 3. 改 (Update / Modify) ====================

    /**
     * 批量更新 ShaderPass 的 Uniform 变量
     */
    public updateUniforms(uniforms: Record<string, any>, nameOrPass?: string | ShaderPass): void {
        this.shaderSprite.updateUniforms(uniforms, nameOrPass);
    }

    /**
     * 快捷修改单个 Uniform 变量值
     */
    public setUniform(key: string, value: any, nameOrPass?: string | ShaderPass): void {
        this.updateUniforms({ [key]: value }, nameOrPass);
    }

    /**
     * 动态启用或禁用指定 ShaderPass
     */
    public setShaderEnabled(nameOrPass: string | ShaderPass, enabled: boolean): void {
        const pass = typeof nameOrPass === "string" ? this.getShader(nameOrPass) : nameOrPass;
        if (pass) {
            pass.enabled = enabled;
        }
    }

    /**
     * 修改指定 ShaderPass 的混合模式（如 "lighter" 等）
     */
    public setShaderBlendMode(nameOrPass: string | ShaderPass, blendMode: string): void {
        const pass = typeof nameOrPass === "string" ? this.getShader(nameOrPass) : nameOrPass;
        if (pass) {
            pass.blendMode = blendMode;
        }
    }

    /**
     * 调整 ShaderPass 的层级索引
     */
    public setShaderIndex(nameOrPass: string | ShaderPass, newIndex: number): void {
        const pass = typeof nameOrPass === "string" ? this.getShader(nameOrPass) : nameOrPass;
        if (!pass) return;
        this.removeShader(pass);
        this.addShaderAt(newIndex, pass.name, pass.vs, pass.fs, undefined, {
            enabled: pass.enabled,
            blendMode: pass.blendMode
        });
    }

    /**
     * 交换两个 ShaderPass 的渲染层级
     */
    public swapShaders(nameOrPass1: string | ShaderPass, nameOrPass2: string | ShaderPass): void {
        const p1 = typeof nameOrPass1 === "string" ? this.getShader(nameOrPass1) : nameOrPass1;
        const p2 = typeof nameOrPass2 === "string" ? this.getShader(nameOrPass2) : nameOrPass2;
        if (!p1 || !p2 || p1 === p2) return;
        const passes = [...this.shaderSprite.passes];
        const idx1 = passes.indexOf(p1);
        const idx2 = passes.indexOf(p2);
        if (idx1 >= 0 && idx2 >= 0) {
            passes[idx1] = p2;
            passes[idx2] = p1;
            this.setRenderOrder(["graphics", ...passes]);
        }
    }

    /**
     * 统一设置任意图层（原生矢量层或 ShaderPass）的显隐状态
     */
    public setLayerEnabled(name: string, enabled: boolean): boolean {
        return this.shaderSprite.setLayerEnabled(name, enabled);
    }

    /**
     * 自由设置原生矢量图层与各个 Shader 的层叠光栅化顺序
     * 例如：["bg", "glow", "text"] 或 ["bgShader", "graphics", "topLight"]
     */
    public setRenderOrder(order: Array<string | ShaderPass>): void {
        this.shaderSprite.setRenderOrder(order);
    }

    /**
     * 获取当前所有已注册图层名称（包含所有矢量层与 ShaderPass）
     */
    public getLayerNames(): string[] {
        return this.shaderSprite.getLayerNames();
    }

    // ==================== 4. 查 (Read / Query) ====================

    /**
     * 根据名称获取 ShaderPass
     */
    public getShader(name: string): Nullable<ShaderPass> {
        return this.shaderSprite.getPass(name);
    }

    /**
     * 根据通道索引获取 ShaderPass
     */
    public getShaderAt(index: number): Nullable<ShaderPass> {
        return this.shaderSprite.getPassAt(index);
    }

    /**
     * 检查是否存在指定名称的 ShaderPass
     */
    public hasShader(name: string): boolean {
        return this.shaderSprite.hasPass(name);
    }

    /**
     * 获取当前挂载的 ShaderPass 总数量
     */
    public getShaderCount(): number {
        return this.shaderSprite.passes.length;
    }

    /**
     * 获取所有挂载的 ShaderPass 名称列表
     */
    public getShaderNames(): string[] {
        return this.shaderSprite.passes.map(p => p.name);
    }

    /**
     * 获取所有挂载的 ShaderPass 只读列表
     */
    public getAllShaders(): ReadonlyArray<ShaderPass> {
        return this.shaderSprite.passes;
    }
}
