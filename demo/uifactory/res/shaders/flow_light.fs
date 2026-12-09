#if defined(GL_FRAGMENT_PRECISION_HIGH)
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_uv;
varying vec2 cliped;

uniform float u_time;
uniform float u_angle;
uniform vec4 u_lightColor;
uniform float u_bandWidth;
uniform float u_alpha;

void main() {
    if (cliped.x < 0.0 || cliped.x > 1.0 || cliped.y < 0.0 || cliped.y > 1.0) discard;

    vec2 dir = vec2(cos(u_angle), sin(u_angle));
    float proj = dot(v_uv - 0.5, dir);
    float sweepPos = fract(u_time * 0.5) * 2.6 - 1.3;
    float dist = abs(proj - sweepPos);
    float width = max(u_bandWidth, 0.01);
    float intensity = exp(-pow(dist / width * 3.0, 2.0));

    if (intensity <= 0.005) discard;

    float a = intensity * u_lightColor.a * u_alpha;
    gl_FragColor = vec4(u_lightColor.rgb * a, a);
}
