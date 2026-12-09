const Value2DBase: any = (Laya as any).Value2D;

/**
 * 通用动态 2D 着色器 Uniform 参数承载器 (DynamicValue2D)
 *
 * 继承 Laya.Value2D，自动支持任意命名的 Uniform 属性（float, vec2, vec3, vec4, mat4）。
 * LayaAir 2.x 在 Shader.upload 时会直接从 Value2D 实例上按名字读取对应字段并上传至 GPU 槽位。
 */
export class DynamicValue2D extends Value2DBase {
    public u_alpha: number = 1.0;

    constructor(shaderId: number) {
        super(shaderId, 0);
        this._attribLocation = ["posuv", 0, "attribColor", 1, "attribFlags", 2];
        this.ref = 2;

        // 通过 Proxy 拦截缺省 Uniform：LayaAir 2.x 的 Shader2X.upload 仅做 (value !== null) 判断，
        // 若属性为 undefined 会误入上传函数并引发 TypeError。将 undefined 兜底为 null 可安全跳过未声明参数。
        return new Proxy(this, {
            get(target: any, prop: string | symbol, receiver: any): any {
                const val = Reflect.get(target, prop, receiver);
                return val === undefined ? null : val;
            }
        });
    }

    /**
     * 单个设置 Uniform 属性
     */
    public setUniform(key: string, value: any): void {
        (this as any)[key] = value;
    }

    /**
     * 批量更新 Uniform 属性字典
     */
    public updateUniforms(uniforms: Record<string, any>): void {
        if (!uniforms) return;
        const keys = Object.keys(uniforms);
        for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            (this as any)[k] = uniforms[k];
        }
    }
}
