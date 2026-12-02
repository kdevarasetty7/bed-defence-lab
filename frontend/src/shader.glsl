#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#endif

precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;
uniform float u_blastTime;

void main() {
    vec2 uv = gl_FragCoord.xy / u_resolution.xy;
    vec2 cell = fract(gl_FragCoord.xy / 32.0);
    float lineX = step(cell.x, 0.035) + step(0.965, cell.x);
    float lineY = step(cell.y, 0.035) + step(0.965, cell.y);
    float gridMask = clamp(lineX + lineY, 0.0, 1.0);

    vec3 bg = vec3(0.02, 0.032, 0.068);
    vec3 gridCol = vec3(0.065, 0.11, 0.19);
    vec3 color = mix(bg, gridCol, gridMask * 0.7);

    if (u_blastTime > 0.0) {
        float dt = u_time - u_blastTime;
        if (dt >= 0.0 && dt < 0.85) {
            vec2 center = vec2(0.5, 0.35);
            float dist = distance(uv, center);
            float ring = smoothstep(0.07, 0.0, abs(dist - dt * 1.15));
            float fade = 1.0 - (dt / 0.85);
            color += vec3(0.22, 0.74, 0.97) * ring * fade * 0.95;
        }
    }

    gl_FragColor = vec4(color, 1.0);
}
