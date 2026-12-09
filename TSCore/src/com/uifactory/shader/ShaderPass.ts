import { DynamicValue2D } from "./DynamicValue2D";

export interface IShaderPassOptions {
    blendMode?: string;
    enabled?: boolean;
}

/**
 * 独立的 2D 着色器渲染通道 (ShaderPass)
 */
export class ShaderPass {
    public readonly name: string;
    public readonly vs: string;
    public readonly fs: string;
    public readonly shaderId: number;
    public readonly value2D: DynamicValue2D;
    public enabled: boolean = true;
    public blendMode: string = "";

    constructor(
        name: string,
        vs: string,
        fs: string,
        shaderId: number,
        uniforms?: Record<string, any>,
        options?: IShaderPassOptions
    ) {
        this.name = name;
        this.vs = vs;
        this.fs = fs;
        this.shaderId = shaderId;
        this.value2D = new DynamicValue2D(shaderId);

        if (options) {
            if (options.enabled !== undefined) this.enabled = options.enabled;
            if (options.blendMode) this.blendMode = options.blendMode;
        }

        if (uniforms) {
            this.updateUniforms(uniforms);
        }
    }

    /**
     * 单个设置 Uniform 参数
     */
    public setUniform(key: string, value: any): void {
        this.value2D.setUniform(key, value);
    }

    /**
     * 批量更新 Uniform 参数
     */
    public updateUniforms(uniforms: Record<string, any>): void {
        this.value2D.updateUniforms(uniforms);
    }
}
