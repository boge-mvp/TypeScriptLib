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
        float sphereMask = smoothstep(1.0, 0.96, r2);
        if (sphereMask <= 0.001) discard;
        shapeAlpha *= sphereMask;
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
