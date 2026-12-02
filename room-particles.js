import {reachDistance} from './room-reach.js';
import * as T from 'three';
import {createSurfaceCloud} from './surface-cloud.js?v=rural-wall-hdri-1';

const vertex = /* glsl */`
  attribute vec3 tint;
  attribute float seed;
  attribute float kind;
  uniform float clock, height, motion, steam, disturbance, impulse, cloudView, regularNight;
  uniform vec3 cursorOrigin, cursorDirection, burstOrigin;
  varying vec3 vTint;
  varying float opacity;
  varying float glint;

  void main() {
    float phase = seed * 40.0;
    float t = clock * mix(.26, 1.0, motion);
    vec3 p = position;
    vec3 flow = vec3(sin(.68*t + phase), cos(.47*t + phase*1.94), sin(.57*t - phase*1.52));
    bool vapor = kind > 1.5;
    vTint = tint;
    glint = 0.0;
    float strength = disturbance;
    if (vapor) {
      p -= flow*.072;
      float rise = fract(clock * .52 + seed);
      p += vec3(sin(phase) * rise * .079, rise * .34, cos(phase) * rise * .066);
      p.xz += flow.xz * (.012 + rise * .022);
      opacity = steam * smoothstep(0.0,.19,rise) * (1.0-rise) * .28;
    } else {
      float driftTime = t*.58;
      p += vec3(sin(.61*driftTime+phase),cos(.43*driftTime+phase*1.94),
        sin(.55*driftTime-phase*1.52))*vec3(.095,.14,.095);
      float breath = .5+.5*sin(phase+driftTime*.84);
      float haze = regularNight*cloudView;
      opacity = mix(.13,.31,cloudView)*(.28+.58*breath);
      float flicker = breath*breath*breath;
      glint = step(.90,seed)*haze*flicker;
      opacity += haze*.07*breath + glint*.17;
      // A few blue or lavender flecks catch the light among the amber dust.
      float coolFleck = step(.978,seed)*haze;
      vec3 cool = mix(vec3(.22,.63,.76),vec3(.58,.34,.72),step(.989,seed));
      vTint *= mix(vec3(1.03,.94,.87),vec3(.96,1.02,1.07),fract(seed*23.0));
      vTint = mix(vTint,cool,coolFleck*.72);
    }
    vec3 cursor = cursorOrigin + cursorDirection * max(0.0, dot(p - cursorOrigin, cursorDirection));
    vec3 offset = p - cursor;
    float d = length(offset);
    float pulse = length(p - burstOrigin);
    p += offset * (1.0-smoothstep(.03,.49,d)) * strength * motion * 1.5;
    p += normalize(p - burstOrigin + vec3(.0001)) * (1.0-smoothstep(.0,1.13,pulse)) * impulse * motion * .22;
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * eye;
    float size = vapor ? 34.0 : 7.3 * (.65 + seed*.59) * (1.0+glint*.85);
    gl_PointSize = clamp(size * height / 1080.0 / max(.45,-eye.z), .8, vapor ? 26.0 : 4.6+glint*2.8);
    opacity *= smoothstep(.28,.65,-eye.z);
    vTint *= 1.0 + .4 * strength * (1.0-smoothstep(.05,.45,d));
  }
`;

const fragment = /* glsl */`
  uniform sampler2D roomDepth;
  uniform vec2 viewport;
  uniform bool hasRoomDepth;
  varying vec3 vTint;
  varying float opacity;
  varying float glint;
  void main() {
    if (hasRoomDepth && gl_FragCoord.z > texture2D(roomDepth, gl_FragCoord.xy/viewport).x + .000045) discard;
    vec2 xy = abs(gl_PointCoord-.5);
    float falloff = 1.0-smoothstep(.04,.5,length(xy));
    float ray = (1.0-smoothstep(.0,.075,min(xy.x,xy.y))) *
      (1.0-smoothstep(.05,.43,max(xy.x,xy.y)));
    float alpha = (falloff*falloff+glint*ray*.26)*opacity;
    if (alpha < .004) discard;
    gl_FragColor = vec4(vTint, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createRoomParticles(overlay, {depth, surfaceColor}, reducedMotion, compact) {
  let modeTarget = reducedMotion ? 0 : 1;
  const uniforms = {
    daylight: {value: 0},
    regularNight: {value: 0},
    clock: {value: 0}, height: {value: 1080}, motion: {value: reducedMotion ? .22 : 1},
    roomDepth: {value: depth ?? null}, hasRoomDepth: {value: !!depth},
    surfaceColor: {value: surfaceColor ?? null}, hasSurfaceColor: {value: !!surfaceColor},
    viewport: {value: new T.Vector2(1920, 1080)}, steam: {value: 0}, disturbance: {value: 0},
    impulse: {value: 0}, sweep: {value: 1}, arrival: {value: 1}, cloudView: {value: modeTarget},
    interactionGlow: {value: new Float32Array(32)},
    roomCenter: {value: new T.Vector3()}, burstOrigin: {value: new T.Vector3()},
    cursorUv: {value: new T.Vector2(.5, .5)}, cursorFlow: {value: new T.Vector2()},
    inverseProjection: {value: new T.Matrix4()},
  };
  const material = new T.ShaderMaterial({
    vertexShader: vertex, fragmentShader: fragment, uniforms, transparent: true, depthWrite: false, depthTest: !depth,
  });
  const points = new T.Points(new T.BufferGeometry(), material);
  points.frustumCulled = false;
  overlay.add(points);
  const cloud = createSurfaceCloud(overlay, uniforms, compact ? 168000 : 265000);
  let steamTarget = 0;
  const cursorUv = new T.Vector2(), flow = new T.Vector2();
  let showCloud = !!modeTarget, pointerInside = false;
  let interactionItems = [];

  return {
    setRoom(model, view, tea, objects, items) {
      let state = Math.round(view.eye[0] * 100) >>> 0;
      function rng() {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 4294967296;
      }
      const positions = [], colors = [], seeds = [], kinds = [];
      function append(pos, color, type) {
        positions.push(pos.x, pos.y, pos.z);
        colors.push(color.r, color.g, color.b);
        seeds.push(rng());
        kinds.push(type);
      }
      const tint = new T.Color('#efcf9d');
      for (const lamp of view.lamps) {
        for (let i = 0; i < 100; i++) {
          const h = rng(), angle = rng() * Math.PI * 2, radius = Math.sqrt(rng()) * h * .69;
          const [x, y, z] = lamp.position;
          const pos = new T.Vector3(x + Math.cos(angle) * radius, y - .13 - h * Math.min(1.55, y - .26), z + Math.sin(angle) * radius);
          append(pos, tint, 0);
        }
      }
      if (tea) {
        const pos = new T.Vector3(...tea.position);
        const vaporTint = new T.Color('#dfcbb9');
        for (let i = 0; i < 68; i++) append(pos, vaporTint, 2);
      }
      points.geometry.dispose();
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('tint', new T.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds, 1));
      geometry.setAttribute('kind', new T.Float32BufferAttribute(kinds, 1));
      points.geometry = geometry;
      uniforms.clock.value = uniforms.steam.value = uniforms.impulse.value = uniforms.disturbance.value = steamTarget = 0;
      uniforms.sweep.value = 1;
      uniforms.arrival.value = modeTarget && !reducedMotion ? .12 : 1;
      uniforms.cloudView.value = modeTarget;
      uniforms.roomCenter.value.fromArray(view.target);
      pointerInside = false;
      uniforms.cursorFlow.value.set(0, 0);
      uniforms.interactionGlow.value.fill(0);
      cloud.setRoom(model, view, objects, items.map(item => item.object), rng);
      interactionItems = items;
    },
    sync(camera) {
      uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
      for (let i = 0; i < interactionItems.length; i++) {
        const {point, reach} = interactionItems[i];
        const distance=reachDistance(camera.position,point);
        uniforms.interactionGlow.value[i + 1] = .08 + .92 * T.MathUtils.smoothstep(distance, reach * .60, reach * 1.55);
      }
      if (showCloud || interactionItems.length) cloud.sync();
    },
    resize(size) {
      uniforms.viewport.value.copy(size);
      uniforms.height.value = size.y;
      cloud.resize(size);
    },
    move(pointer) {
      pointerInside = true;
      cursorUv.copy(pointer).multiplyScalar(.5).addScalar(.5);
      if (uniforms.disturbance.value > .09) {
        flow.copy(cursorUv).sub(uniforms.cursorUv.value).multiplyScalar(13).clampLength(0, 1);
        uniforms.cursorFlow.value.lerp(flow, .65);
      } else {
        uniforms.cursorFlow.value.set(0, 0);
      }
      uniforms.cursorUv.value.copy(cursorUv);
    },
    leave() { pointerInside = false; },
    pulse(position) {
      uniforms.burstOrigin.value.copy(position);
      uniforms.impulse.value = 1;
    },
    scatterAll() {
      uniforms.arrival.value = 1;
      uniforms.sweep.value = 0;
    },
    showSteam(value) { steamTarget = Number(value); },
    disableCloud() {
      modeTarget = uniforms.cloudView.value = 0;
      uniforms.arrival.value = uniforms.sweep.value = 1;
      showCloud = false;
      interactionItems = [];
      cloud.show(false, true, false);
    },
    setMode(value) {
      modeTarget = Number(value);
      if (!value) uniforms.arrival.value = uniforms.sweep.value = 1;
      if (reducedMotion) uniforms.cloudView.value = modeTarget;
    },
    get presentation() { return uniforms.cloudView.value; },
    get active() {
      return !!(modeTarget || showCloud || (!reducedMotion && interactionItems.length) || steamTarget || uniforms.steam.value > .002);
    },
    update(dt, lighting) {
      uniforms.daylight.value = Number(lighting.daylight);
      uniforms.regularNight.value = Number(lighting.regularNight);
      uniforms.clock.value += dt;
      uniforms.disturbance.value = T.MathUtils.damp(uniforms.disturbance.value, pointerInside ? 1 : 0, 6.5, dt);
      uniforms.cursorFlow.value.multiplyScalar(Math.exp(-dt * 3.1));
      uniforms.impulse.value *= Math.exp(-dt * 2.5);
      uniforms.arrival.value = Math.min(1, uniforms.arrival.value + dt / 3.1);
      uniforms.sweep.value = Math.min(1, uniforms.sweep.value + dt / (reducedMotion ? 2.2 : 4.4));
      uniforms.steam.value = T.MathUtils.damp(uniforms.steam.value, steamTarget, 3.3, dt);
      const previous = showCloud;
      const style = uniforms.cloudView;
      style.value = T.MathUtils.damp(style.value, modeTarget, 8.5, dt);
      if (Math.abs(style.value-modeTarget) < .003) style.value = modeTarget;
      showCloud = style.value > 0;
      cloud.show(showCloud, style.value < .5, interactionItems.length > 0 && style.value < 1);
      if (showCloud && !previous) cloud.sync();
    },
  };
}
