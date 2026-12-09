#if defined(GL_FRAGMENT_PRECISION_HIGH)
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_uv;
varying vec2 cliped;

uniform float u_time;
uniform vec4 u_gridColor;
uniform vec2 u_gridCount;
uniform float u_alpha;

void main() {
    if (cliped.x < 0.0 || cliped.x > 1.0 || cliped.y < 0.0 || cliped.y > 1.0) discard;

    vec2 g = fract(v_uv * u_gridCount);
    float lineX = step(0.92, g.x);
    float lineY = step(0.92, g.y);
    float grid = max(lineX, lineY);

    // 扫描波
    float scan = sin(v_uv.y * 20.0 - u_time * 4.0) * 0.5 + 0.5;
    float finalIntensity = grid * (0.4 + scan * 0.6);

    if (finalIntensity <= 0.01) discard;

    float a = finalIntensity * u_gridColor.a * u_alpha;
    gl_FragColor = vec4(u_gridColor.rgb * a, a);
}
