precision mediump float;
varying vec2 v_uv;
varying vec2 cliped;

uniform float u_time;
uniform vec4 u_haloColor;
uniform vec2 u_rectSize;

void main() {
    if (cliped.x < 0.0 || cliped.x > 1.0 || cliped.y < 0.0 || cliped.y > 1.0) discard;

    vec2 p = v_uv - vec2(0.5, 0.5);
    p.x *= (u_rectSize.x / u_rectSize.y);
    float dist = length(p);

    // 动态呼吸脉冲 (0.24 ~ 0.32)
    float pulse = 0.28 + 0.04 * sin(u_time * 2.5);
    // 柔和高斯光晕衰减与中心高光核
    float intensity = exp(-dist * 9.0 / pulse);
    float core = smoothstep(0.10 * pulse, 0.0, dist);

    vec4 col = u_haloColor * intensity + vec4(1.0, 1.0, 1.0, 1.0) * core * 0.75;
    col.a = clamp(col.a * (intensity * 1.2 + core), 0.0, 1.0);
    if (col.a <= 0.01) discard;

    gl_FragColor = col;
}
