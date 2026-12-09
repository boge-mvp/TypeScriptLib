#if defined(GL_FRAGMENT_PRECISION_HIGH)
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_uv;
varying vec2 cliped;

uniform float u_time;
uniform vec2 u_rectSize;
uniform vec4 u_pulseColor;

void main() {
    if (cliped.x < 0.0 || cliped.x > 1.0 || cliped.y < 0.0 || cliped.y > 1.0) discard;

    vec2 px = v_uv * u_rectSize;
    float distEdge = min(min(px.x, u_rectSize.x - px.x), min(px.y, u_rectSize.y - px.y));
    float borderMask = 1.0 - smoothstep(1.5, 6.0, distEdge);
    float pulse = 0.55 + 0.45 * sin(u_time * 4.2 + (v_uv.x + v_uv.y) * 6.28318);
    float scan = 0.22 * exp(-pow((fract(u_time * 0.6) - v_uv.y) * 14.0, 2.0));

    float alpha = clamp(borderMask * pulse * u_pulseColor.a + scan, 0.0, 1.0);
    if (alpha <= 0.002) discard;

    gl_FragColor = vec4(u_pulseColor.rgb * alpha, alpha);
}
