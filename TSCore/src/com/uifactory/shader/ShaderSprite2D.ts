import { ShaderPass, IShaderPassOptions } from "./ShaderPass";
import { ShaderCompiler } from "./ShaderCompiler";

/**
 * 命名原生矢量图层槽位
 */
export interface IVectorLayer {
    name: string;
    graphics: Laya.Graphics;
    enabled: boolean;
}

/**
 * 原生矢量绘制与多 Pass 着色器全权接管宿主精灵 (ShaderSprite2D)
 *
 * 核心定位与设计哲学：
 * 本组件专门用于彻底接替原始渲染顺序（Full Pipeline Takeover）：
 * 1. 渲染全权接管：全部渲染（包含多个独立命名的 Laya.Graphics 矢量层与多个 ShaderPass）100% 由本类的 customRender 自主驱动；
 * 2. 物理屏蔽外部引擎：自动剥离 Laya 引擎外部的 SpriteConst.GRAPHICS 阶段，彻底杜绝“底层强行绘制”导致的无法调整矢量层级或无法独立隐藏底板的缺陷；
 * 3. 自由调配层级：通过 setRenderOrder(["bg", "flow", "text", ...]) 或 setLayerEnabled(name, enabled)，即可任意调整各矢量层与各个 Shader 之间的前后光栅化顺序与独立显隐。
 */
export class ShaderSprite2D extends Laya.Sprite {
    private _passes: ShaderPass[] = [];
    private _vectorLayers: Map<string, IVectorLayer> = new Map();
    private _renderQueue: Array<IVectorLayer | ShaderPass> = [];

    constructor() {
        super();
        // 彻底接管渲染流：始终开启自定义渲染管线
        this.customRenderEnable = true;
        this._renderType &= ~(Laya.SpriteConst as any).GRAPHICS;
        // 预先注册默认 "graphics" 图层槽位，指向宿主自身 graphics
        this.getOrCreateVectorLayer("graphics");
    }

    /**
     * 重写渲染入口：彻底屏蔽引擎外部默认的 GRAPHICS 阶段，
     * 确保原生矢量的光栅化权 100% 归还给内部 _renderQueue
     */
    public override render(ctx: Laya.Context, x: number, y: number): void {
        if (this._renderType & (Laya.SpriteConst as any).GRAPHICS) {
            this._renderType &= ~(Laya.SpriteConst as any).GRAPHICS;
        }
        super.render(ctx, x, y);
    }

    /**
     * 获取或创建指定名称的独立原生矢量图层槽位
     * - "graphics" 默认复用宿主自身的 this.graphics，兼容 FGUI 原生 drawRect 等方法
     * - 其它自定义名称自动创建独立的 Laya.Graphics 实例并纳入渲染队列
     */
    public getOrCreateVectorLayer(name: string = "graphics"): IVectorLayer {
        const key = name || "graphics";
        let layer = this._vectorLayers.get(key);
        if (!layer) {
            const g = key === "graphics" ? this.graphics : new Laya.Graphics();
            layer = { name: key, graphics: g, enabled: true };
            this._vectorLayers.set(key, layer);
            this._renderQueue.push(layer);
        }
        return layer;
    }

    /** 获取指定名称的矢量图层（不存在则返回 null） */
    public getVectorLayer(name: string): Nullable<IVectorLayer> {
        return this._vectorLayers.get(name) || null;
    }

    /** 清空指定名称或全部矢量图层的绘制指令 */
    public clearVectorLayer(name?: string): void {
        if (name !== undefined) {
            const layer = this._vectorLayers.get(name);
            if (layer) {
                layer.graphics.clear();
                this.repaint();
            }
            return;
        }
        this._vectorLayers.forEach((layer) => {
            layer.graphics.clear();
        });
        this.repaint();
    }

    /** 当前挂载的所有着色器通道（只读列表） */
    public get passes(): ReadonlyArray<ShaderPass> {
        return this._passes;
    }

    /**
     * 追加一个命名的 Shader 通道
     */
    public addPass(
        name: string,
        vs: string,
        fs: string,
        uniforms?: Record<string, any>,
        options?: IShaderPassOptions
    ): ShaderPass {
        this.removePass(name);
        const shaderId = ShaderCompiler.getOrCompile(vs, fs);
        const pass = new ShaderPass(name, vs, fs, shaderId, uniforms, options);
        this._passes.push(pass);
        this._renderQueue.push(pass);
        return pass;
    }

    /**
     * 在指定索引位置插入一个命名的 Shader 通道
     */
    public addPassAt(
        index: number,
        name: string,
        vs: string,
        fs: string,
        uniforms?: Record<string, any>,
        options?: IShaderPassOptions
    ): ShaderPass {
        this.removePass(name);
        const shaderId = ShaderCompiler.getOrCompile(vs, fs);
        const pass = new ShaderPass(name, vs, fs, shaderId, uniforms, options);
        const safeIdx = Math.max(0, Math.min(index, this._passes.length));
        this._passes.splice(safeIdx, 0, pass);
        this._renderQueue.push(pass);
        return pass;
    }

    /**
     * 按名称或实例移除指定的 Shader 通道
     */
    public removePass(nameOrPass: string | ShaderPass): boolean {
        const idx = typeof nameOrPass === "string"
            ? this._passes.findIndex(p => p.name === nameOrPass)
            : this._passes.indexOf(nameOrPass);
        if (idx >= 0) {
            const pass = this._passes.splice(idx, 1)[0];
            const qIdx = this._renderQueue.indexOf(pass);
            if (qIdx >= 0) this._renderQueue.splice(qIdx, 1);
            return true;
        }
        return false;
    }

    /**
     * 按索引移除指定的 Shader 通道
     */
    public removePassAt(index: number): Nullable<ShaderPass> {
        if (index >= 0 && index < this._passes.length) {
            const pass = this._passes.splice(index, 1)[0];
            const qIdx = this._renderQueue.indexOf(pass);
            if (qIdx >= 0) this._renderQueue.splice(qIdx, 1);
            return pass;
        }
        return null;
    }

    /**
     * 清空所有 Shader 通道（保留矢量图层队列）
     */
    public clearPasses(): void {
        this._passes = [];
        this._renderQueue = this._renderQueue.filter((item) => !(item instanceof ShaderPass));
        this.repaint();
    }

    /**
     * 独占模式设置单个 Shader
     */
    public setShader(
        name: string,
        vs: string,
        fs: string,
        uniforms?: Record<string, any>,
        keepGraphics: boolean = true
    ): ShaderPass {
        this.clearPasses();
        const pass = this.addPass(name, vs, fs, uniforms);
        if (!keepGraphics) {
            this._renderQueue = [pass];
        }
        return pass;
    }

    /** 按名称查找通道 */
    public getPass(name: string): Nullable<ShaderPass> {
        return this._passes.find(p => p.name === name) || null;
    }

    /** 按索引查找通道 */
    public getPassAt(index: number): Nullable<ShaderPass> {
        return this._passes[index] || null;
    }

    /** 是否存在指定名称通道 */
    public hasPass(name: string): boolean {
        return this._passes.some(p => p.name === name);
    }

    /**
     * 统一设置任意图层（原生矢量层或 ShaderPass）的显隐状态
     */
    public setLayerEnabled(name: string, enabled: boolean): boolean {
        const vectorLayer = this._vectorLayers.get(name);
        if (vectorLayer) {
            vectorLayer.enabled = enabled;
            this.repaint();
            return true;
        }
        const pass = this.getPass(name);
        if (pass) {
            pass.enabled = enabled;
            this.repaint();
            return true;
        }
        return false;
    }

    /**
     * 获取当前所有已注册图层名称（包含所有矢量层与 ShaderPass）
     */
    public getLayerNames(): string[] {
        const names: string[] = [];
        this._vectorLayers.forEach((_, key) => names.push(key));
        for (const p of this._passes) {
            names.push(p.name);
        }
        return names;
    }

    /**
     * 更新 Uniform 参数
     * @param uniforms 参数键值对
     * @param nameOrPass 指定通道；不传则默认更新所有已挂载通道
     */
    public updateUniforms(uniforms: Record<string, any>, nameOrPass?: string | ShaderPass): void {
        if (nameOrPass !== undefined) {
            const pass = typeof nameOrPass === "string" ? this.getPass(nameOrPass) : nameOrPass;
            if (pass) pass.updateUniforms(uniforms);
            return;
        }
        for (const p of this._passes) {
            p.updateUniforms(uniforms);
        }
    }

    /**
     * 自定义渲染顺序（自由排列各命名矢量图层与各个 Shader 通道的光栅化前后层级）
     */
    public setRenderOrder(order: Array<string | ShaderPass>): void {
        const nextQueue: Array<IVectorLayer | ShaderPass> = [];
        for (const item of order) {
            if (typeof item === "string") {
                const vLayer = this._vectorLayers.get(item);
                if (vLayer) {
                    if (!nextQueue.includes(vLayer)) {
                        nextQueue.push(vLayer);
                    }
                    continue;
                }
                const pass = this.getPass(item);
                if (pass && !nextQueue.includes(pass)) {
                    nextQueue.push(pass);
                }
            } else if (item instanceof ShaderPass) {
                if (this._passes.includes(item) && !nextQueue.includes(item)) {
                    nextQueue.push(item);
                }
            }
        }
        this._renderQueue = nextQueue;
        this.repaint();
    }

    /**
     * 核心双轨自定义光栅化：
     * 完全按照 _renderQueue 的顺序，依次提交各独立矢量图层或各 ShaderPass 的 WebGL 批次指令
     */
    public override customRender(context: Laya.Context, x: number, y: number): void {
        const w = this.width;
        const h = this.height;
        const ctx: any = context;

        for (let i = 0; i < this._renderQueue.length; i++) {
            const item = this._renderQueue[i];

            if (!(item instanceof ShaderPass)) {
                if (item.enabled && item.graphics) {
                    const style: any = this._style;
                    const px = style ? style.pivotX : 0;
                    const py = style ? style.pivotY : 0;
                    (item.graphics as any)._render(this, context, x - px, y - py);
                }
                continue;
            }

            if (!item.enabled || w <= 0 || h <= 0) continue;

            if (ctx._mesh.vertNum + 4 > (Laya.Context as any)._MAXVERTNUM) {
                ctx._mesh = (Laya as any).MeshQuadTexture.getAMesh(ctx.isMain);
                ctx.meshlist.push(ctx._mesh);
            }

            // 1. 补齐 Laya 原生仿射变换：将局部 (x, y, w, h) 映射到全局屏幕顶点坐标 _transedPoints
            ctx.transformQuad(x, y, w, h, 0, ctx._curMat, ctx._transedPoints);
            if (ctx.clipedOff(ctx._transedPoints)) continue;

            // 2. 自动补充尺寸 Uniform（若尚未设置）
            if (item.value2D && item.value2D["u_rectSize"] == null) {
                item.value2D["u_rectSize"] = [w, h];
            }

            // 3. 写入标准全 0-1 UV 矩形顶点到当前 Mesh
            ctx._mesh.addQuad(ctx._transedPoints, Laya.Texture.DEF_UV, 0xffffffff, false);

            // 4. 创建并入队独立 Submit，同步全局裁剪矩阵
            const submit = (Laya as any).Submit.create(ctx, ctx._mesh, item.value2D);
            ctx._copyClipInfo(submit, ctx._globalClipMatrix);
            submit._numEle += 6;
            ctx._mesh.indexNum += 6;
            ctx._mesh.vertNum += 4;
            ctx._submits[ctx._submits._length++] = submit;
            ctx._curSubmit = (Laya as any).SubmitBase.RENDERBASE;
        }
    }

    public override destroy(destroyChild: boolean = true): void {
        this._vectorLayers.forEach((layer, key) => {
            if (key !== "graphics" && layer.graphics) {
                layer.graphics.destroy();
            }
        });
        this._vectorLayers.clear();
        this._passes = [];
        this._renderQueue = [];
        super.destroy(destroyChild);
    }
}
