export const particleMotionGLSL = /* glsl */ `
  vec3 grainFlutter(float seed, float time) {
    vec3 phase = 6.2831853 * fract(seed*vec3(113.7,257.1,493.6));
    return sin(time*vec3(1.72,1.44,1.21)+phase)
      + .34*sin(time*vec3(2.39,2.72,2.16)+phase.yzx);
  }

  vec3 grainSwell(vec3 point, float time) {
    float swell = dot(point,vec3(2.38,.57,1.43)) - time*1.23;
    float undertow = dot(point,vec3(-1.49,.81,2.22)) - time*.84;
    float crest = sin(swell+.39*sin(undertow));
    return vec3(cos(swell),crest+.29*sin(undertow),sin(undertow)*.53);
  }

  vec2 grainOffset(vec2 projection, vec3 flutter, float height) {
    float scale = clamp(height/760.0,.70,1.55);
    vec2 offset = projection + flutter.xy*2.35*scale;
    float limit = 8.20*scale;
    return offset * (limit / (limit + length(offset)));
  }

  vec2 grainBrush(vec2 distancePx, float radius, vec2 cursorFlow) {
    vec2 eddy = vec2(-distancePx.y,distancePx.x)/radius;
    return vec2(.56,-.27) + cursorFlow*1.25 + eddy*.45;
  }
`;
