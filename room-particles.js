import * as T from 'three';
import {createSurfaceCloud} from './surface-cloud.js?v=performance-1';

const vertex = /* glsl */`
  attribute vec3 tint;
  attribute float seed;
  attribute float kind;
  uniform float clock, height, motion, steam, disturbance, impulse, cloudView;
  uniform vec3 cursorOrigin, cursorDirection, burstOrigin;
  varying vec3 vTint;
  varying float opacity;

  void main() {
    float phase = seed * 40.0;
    float t = clock * mix(.26, 1.0, motion);
    vec3 p = position;
    vec3 flow = vec3(sin(.68*t + phase), cos(.47*t + phase*1.94), sin(.57*t - phase*1.52));
    bool vapor = kind > 1.5;
    p += flow * (vapor ? -.072 : .088);
    float strength = disturbance;
    if (vapor) {
      float rise = fract(clock * .52 + seed);
      p += vec3(sin(phase) * rise * .079, rise * .34, cos(phase) * rise * .066);
      p.xz += flow.xz * (.012 + rise * .022);
      opacity = steam * smoothstep(0.0,.19,rise) * (1.0-rise) * .28;
    } else {
      opacity = mix(.13,.25,cloudView) * (.53 + .47*sin(phase + t*.7));
    }
    vec3 cursor = cursorOrigin + cursorDirection * max(0.0, dot(p - cursorOrigin, cursorDirection));
    vec3 offset = p - cursor;
    float d = length(offset);
    float pulse = length(p - burstOrigin);
    p += offset * (1.0-smoothstep(.03,.49,d)) * strength * motion * 1.5;
    p += normalize(p - burstOrigin + vec3(.0001)) * (1.0-smoothstep(.0,1.13,pulse)) * impulse * motion * .22;
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * eye;
    float size = vapor ? 34.0 : 7.3 * (.65 + seed*.59);
    gl_PointSize = clamp(size * height / 1080.0 / max(.45,-eye.z), .8, vapor ? 26.0 : 4.6);
    opacity *= smoothstep(.28,.65,-eye.z);
    vTint = tint * (1.0 + .4 * strength * (1.0-smoothstep(.05,.45,d)));
  }
`;

const fragment = /* glsl */`
  uniform sampler2D roomDepth;
  uniform vec2 viewport;
  uniform bool hasRoomDepth;
  varying vec3 vTint;
  varying float opacity;
  void main() {
    if (hasRoomDepth && gl_FragCoord.z > texture2D(roomDepth, gl_FragCoord.xy/viewport).x + .000045) discard;
    float falloff = 1.0-smoothstep(.04,.5,length(gl_PointCoord-.5));
    if (falloff*opacity < .004) discard;
    gl_FragColor = vec4(vTint, falloff*falloff*opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createRoomParticles(overlay, {depth, surfaceColor}, reducedMotion, compact) {
  let modeTarget = reducedMotion ? 0 : 1;
  const uniforms = {
    clock: {value: 0}, height: {value: 1080}, motion: {value: reducedMotion ? .22 : 1},
    roomDepth: {value: depth ?? null}, hasRoomDepth: {value: !!depth},
    surfaceColor: {value: surfaceColor ?? null}, hasSurfaceColor: {value: !!surfaceColor},
    viewport: {value: new T.Vector2(1920, 1080)}, steam: {value: 0}, disturbance: {value: 0},
    impulse: {value: 0}, sweep: {value: 1}, arrival: {value: 1}, cloudView: {value: modeTarget},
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

  return {
    setRoom(model, view, tea, objects) {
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
      const tint = new T.Color('#ecc185');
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
      cloud.setRoom(model, view, objects, rng);
    },
    sync(camera) {
      uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
      if (showCloud) cloud.sync();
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
      cloud.show(false, true);
    },
    setMode(value) {
      modeTarget = Number(value);
      if (!value) uniforms.arrival.value = uniforms.sweep.value = 1;
      if (reducedMotion) uniforms.cloudView.value = modeTarget;
    },
    get presentation() { return uniforms.cloudView.value; },
    get active() {
      return !!(modeTarget || showCloud || steamTarget || uniforms.steam.value > .002);
    },
    update(dt) {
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
      cloud.show(showCloud, style.value < .5);
      if (showCloud && !previous) cloud.sync();
    },
  };
}
