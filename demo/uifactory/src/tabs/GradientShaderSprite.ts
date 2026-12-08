/**
 * 自定义 Shader 渐变色渲染精灵（基于 LayaAir 2.x 原生 2D Shader 管线）
 *
 * 通过 Shader.preCompile2D + Value2D + customRender 实现零纹理显存的矢量渐变与 SDF 圆角抗锯齿。
 */

const CUSTOM_SHADER_ID = 0x4000;
let shaderCompiled = false;

const GRADIENT_VS = `
attribute vec4 posuv;
attribute vec4 attribColor;
attribute vec4 attribFlags;

uniform vec4 clipMatDir;
uniform vec2 clipMatPos;
uniform vec2 size;
uniform vec2 clipOff;
#ifdef WORLDMAT
    uniform mat4 mmat;
#endif
#ifdef MVP3D
    uniform mat4 u_MvpMatrix;
#endif

varying vec2 v_uv;
varying vec2 cliped;

void main() {
    vec4 pos = vec4(posuv.xy, 0.0, 1.0);
#ifdef WORLDMAT
    pos = mmat * pos;
#endif
    vec4 pos1 = vec4((pos.x / size.x - 0.5) * 2.0, (0.5 - pos.y / size.y) * 2.0, 0.0, 1.0);
#ifdef MVP3D
    gl_Position = u_MvpMatrix * pos1;
#else
    gl_Position = pos1;
#endif

    v_uv = posuv.zw;

    float clipw = length(clipMatDir.xy);
    float cliph = length(clipMatDir.zw);
    vec2 clpos = clipMatPos.xy;
#ifdef WORLDMAT
    if (clipOff[0] > 0.0) {
        clpos.x += mmat[3].x;
        clpos.y += mmat[3].y;
    }
#endif
    vec2 clippos = pos.xy - clpos;
    if (clipw > 20000.0 && cliph > 20000.0) {
        cliped = vec2(0.5, 0.5);
    } else {
        cliped = vec2(
            dot(clippos, clipMatDir.xy) / clipw / clipw,
            dot(clippos, clipMatDir.zw) / cliph / cliph
        );
    }
}
`;

const GRADIENT_PS = `
#if defined(GL_FRAGMENT_PRECISION_HIGH)
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_uv;
varying vec2 cliped;

uniform float u_gradType;
uniform float u_angle;
uniform float u_time;
uniform vec2 u_rectSize;
uniform float u_cornerRadius;
uniform vec4 u_color0;
uniform vec4 u_color1;
uniform vec4 u_color2;
uniform float u_alpha;

float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

vec3 evalLinear3(float t) {
    if (t < 0.5) {
        return mix(u_color0.rgb, u_color1.rgb, smoothstep(0.0, 0.5, t));
    }
    return mix(u_color1.rgb, u_color2.rgb, smoothstep(0.5, 1.0, t));
}

void main() {
    if (cliped.x < 0.0 || cliped.x > 1.0 || cliped.y < 0.0 || cliped.y > 1.0) discard;

    vec2 halfSize = u_rectSize * 0.5;
    float r = min(u_cornerRadius, min(halfSize.x, halfSize.y));
    vec2 p = (v_uv - 0.5) * u_rectSize;
    float d = sdRoundedBox(p, halfSize, r);
    float shapeAlpha = smoothstep(1.0, -1.0, d);
    if (shapeAlpha <= 0.001) discard;

    vec3 col = u_color0.rgb;

    if (u_gradType < 0.5) {
        // 0: 线性三色渐变
        vec2 dir = vec2(cos(u_angle), sin(u_angle));
        float maxExtent = 0.5 * (abs(dir.x) + abs(dir.y));
        float proj = dot(v_uv - 0.5, dir);
        float t = clamp(proj / max(maxExtent, 0.0001) * 0.5 + 0.5, 0.0, 1.0);
        col = evalLinear3(t);
    } else if (u_gradType < 1.5) {
        // 1: 径向三色光晕渐变
        vec2 aspect = vec2(u_rectSize.x / max(u_rectSize.y, 1.0), 1.0);
        float dist = clamp(length((v_uv - 0.5) * aspect) * 1.4142, 0.0, 1.0);
        col = evalLinear3(dist);
    } else if (u_gradType < 2.5) {
        // 2: 圆锥 / 角度全息渐变
        vec2 dVec = v_uv - 0.5;
        float ang = atan(dVec.y, dVec.x) + u_angle;
        float t = fract(ang / 6.28318530718);
        float seg = t * 3.0;
        if (seg < 1.0) {
            col = mix(u_color0.rgb, u_color1.rgb, smoothstep(0.0, 1.0, seg));
        } else if (seg < 2.0) {
            col = mix(u_color1.rgb, u_color2.rgb, smoothstep(0.0, 1.0, seg - 1.0));
        } else {
            col = mix(u_color2.rgb, u_color0.rgb, smoothstep(0.0, 1.0, seg - 2.0));
        }
    } else if (u_gradType < 3.5) {
        // 3: 动态流光扫射渐变
        vec2 dir = vec2(cos(u_angle), sin(u_angle));
        float maxExtent = 0.5 * (abs(dir.x) + abs(dir.y));
        float proj = dot(v_uv - 0.5, dir);
        float t = clamp(proj / max(maxExtent, 0.0001) * 0.5 + 0.5, 0.0, 1.0);
        vec3 baseCol = evalLinear3(t);
        float sweepPos = fract(u_time * 0.45) * 2.4 - 0.7;
        float band = exp(-pow((t - sweepPos) * 7.5, 2.0));
        col = baseCol + vec3(0.85, 0.95, 1.0) * band * 0.75;
    } else {
        // 4: 3D 高光球体渐变
        vec2 aspect = vec2(u_rectSize.x / max(u_rectSize.y, 1.0), 1.0);
        vec2 uvA = (v_uv - 0.5) * aspect * 2.0;
        float r2 = dot(uvA, uvA);
        float z = sqrt(max(1.0 - min(r2, 1.0), 0.0));
        vec3 normal = normalize(vec3(uvA, z + 0.001));
        vec3 lightDir = normalize(vec3(-0.45, -0.5, 0.74));
        vec3 viewDir = vec3(0.0, 0.0, 1.0);
        vec3 halfVec = normalize(lightDir + viewDir);
        float diff = max(dot(normal, lightDir), 0.0);
        float spec = pow(max(dot(normal, halfVec), 0.0), 36.0);
        float rim = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.5);
        col = mix(u_color2.rgb, u_color1.rgb, smoothstep(0.0, 0.85, diff));
        col += u_color0.rgb * spec * 0.95;
        col += u_color1.rgb * rim * 0.45;
    }

    float finalAlpha = shapeAlpha * u_alpha;
    gl_FragColor = vec4(col * finalAlpha, finalAlpha);
}
`;

function ensureGradientShaderCompiled(): void {
    if (!shaderCompiled) {
        shaderCompiled = true;
        (Laya as any).Shader.preCompile2D(0, CUSTOM_SHADER_ID, GRADIENT_VS, GRADIENT_PS, null);
    }
}

function parseHexColor(hex: string): Float32Array {
    const clean = hex.replace("#", "").trim();
    let r = 1, g = 1, b = 1, a = 1;
    if (clean.length === 6 || clean.length === 8) {
        r = parseInt(clean.slice(0, 2), 16) / 255;
        g = parseInt(clean.slice(2, 4), 16) / 255;
        b = parseInt(clean.slice(4, 6), 16) / 255;
        if (clean.length === 8) {
            a = parseInt(clean.slice(6, 8), 16) / 255;
        }
    }
    return new Float32Array([r, g, b, a]);
}

const Value2DBase: any = (Laya as any).Value2D;

class GradientShaderValue extends Value2DBase {
    public u_gradType: number = 0;
    public u_angle: number = 0;
    public u_time: number = 0;
    public u_rectSize: number[] = [100, 100];
    public u_cornerRadius: number = 0;
    public u_color0: Float32Array = new Float32Array([1, 1, 1, 1]);
    public u_color1: Float32Array = new Float32Array([1, 1, 1, 1]);
    public u_color2: Float32Array = new Float32Array([1, 1, 1, 1]);
    public u_alpha: number = 1.0;

    constructor() {
        super(CUSTOM_SHADER_ID, 0);
        this._attribLocation = ["posuv", 0, "attribColor", 1, "attribFlags", 2];
    }
}

export interface IGradientShaderOptions {
    width: number;
    height: number;
    gradType: 0 | 1 | 2 | 3 | 4;
    angleDeg?: number;
    cornerRadius?: number;
    colors: [string, string, string];
    animated?: boolean;
}

export class GradientShaderSprite extends Laya.Sprite {
    private sv: GradientShaderValue;
    private elapsedTime: number = 0;

    constructor(options: IGradientShaderOptions) {
        super();
        ensureGradientShaderCompiled();

        this.size(options.width, options.height);
        this.customRenderEnable = true;

        this.sv = new GradientShaderValue();
        this.sv.ref = 2;
        this.sv.u_gradType = options.gradType;
        this.sv.u_angle = ((options.angleDeg ?? 0) * Math.PI) / 180;
        this.sv.u_time = 0;
        this.sv.u_rectSize = [options.width, options.height];
        this.sv.u_cornerRadius = options.cornerRadius ?? 0;
        this.sv.u_color0 = parseHexColor(options.colors[0]);
        this.sv.u_color1 = parseHexColor(options.colors[1]);
        this.sv.u_color2 = parseHexColor(options.colors[2]);
        this.sv.u_alpha = 1.0;

        if (options.animated === true) {
            Laya.timer.frameLoop(1, this, this.onAnimate);
        }
    }

    private onAnimate(): void {
        this.elapsedTime += Math.min(Laya.timer.delta, 100) * 0.001;
        this.sv.u_time = this.elapsedTime;
    }

    public customRender(context: Laya.Context, x: number, y: number): void {
        const ctx: any = context;
        this.sv.ref = 2;
        this.sv.u_alpha = ctx.globalAlpha ?? 1.0;

        if (ctx._mesh.vertNum + 4 > 60000) {
            ctx._mesh = (Laya as any).MeshQuadTexture.getAMesh(ctx.isMain);
            ctx.meshlist.push(ctx._mesh);
        }

        ctx.transformQuad(x, y, this.width, this.height, 0, ctx._curMat, ctx._transedPoints);
        if (!ctx.clipedOff(ctx._transedPoints)) {
            ctx._mesh.addQuad(ctx._transedPoints, Laya.Texture.DEF_UV, 0xffffffff, true);
            const submit = (Laya as any).Submit.create(ctx, ctx._mesh, this.sv);
            ctx._copyClipInfo(submit, ctx._globalClipMatrix);
            submit._numEle = 6;
            ctx._mesh.indexNum += 6;
            ctx._mesh.vertNum += 4;
            ctx._submits[ctx._submits._length++] = submit;
        }

        ctx._curSubmit = (Laya as any).SubmitBase.RENDERBASE;
    }

    public destroy(destroyChild?: boolean): void {
        Laya.timer.clearAll(this);
        super.destroy(destroyChild);
    }
}
