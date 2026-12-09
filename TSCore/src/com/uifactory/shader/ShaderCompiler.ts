/**
 * 通用 2D Shader 动态编译与缓存管理器
 */
export class ShaderCompiler {
    private static _cache: Map<string, number> = new Map();
    private static _sources: Map<string, string> = new Map();
    private static _nextShaderId: number = 0x5000;

    /**
     * 注册单份着色器源码（供 JSON 配置中通过 key/路径 引用，推荐配合静态 import 使用）
     */
    public static registerSource(key: string, source: string): void {
        if (key && source) {
            this._sources.set(key, source);
        }
    }

    /**
     * 批量注册着色器源码字典
     */
    public static registerSources(map: Record<string, string>): void {
        if (!map) return;
        for (const key in map) {
            if (Object.prototype.hasOwnProperty.call(map, key) && map[key]) {
                this._sources.set(key, map[key]);
            }
        }
    }

    /**
     * 根据 key 获取已注册的着色器源码；若未注册则原样返回（支持直接传入 GLSL 源码字符串）
     */
    public static getSource(keyOrSource: string): string {
        return this._sources.get(keyOrSource) ?? keyOrSource;
    }

    /**
     * 根据顶点着色器和片段着色器源码获取缓存的 Shader ID，若未编译则自动调用 preCompile2D 编译
     */
    public static getOrCompile(vs: string, fs: string): number {
        const key = vs + "###" + fs;
        let id = this._cache.get(key);
        if (id === undefined) {
            id = this._nextShaderId++;
            (Laya as any).Shader.preCompile2D(0, id, vs, fs, null);
            this._cache.set(key, id);
        }
        return id;
    }
}
