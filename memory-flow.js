import * as T from 'three';

const vertexShader = /* glsl */`
  attribute vec3 ink;
  attribute float life;
  attribute vec3 wake;
  uniform vec2 viewport;
  varying vec3 color;
  varying vec2 heading;
  varying vec2 style;
  void main() {
    vec4 eye = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * eye;
    vec4 tail = projectionMatrix * (eye - vec4(mat3(viewMatrix)*wake, 0.0));
    vec2 delta = (gl_Position.xy/max(.01,gl_Position.w)-tail.xy/max(.01,tail.w))*viewport*.5;
    float lengthPx = clamp(length(delta), 0.0, 9.0);
    heading = normalize(vec2(delta.x, -delta.y) + vec2(.0001));
    float core = clamp(viewport.y*.0043, 2.9, 5.2);
    gl_PointSize = core + lengthPx;
    color = ink;
    style = vec2(life*smoothstep(.025,.13,-eye.z), core/gl_PointSize);
  }
`;
const fragmentShader = /* glsl */`
  uniform vec2 viewport;
  uniform sampler2D roomDepth;
  uniform bool hasDepth;
  varying vec3 color;
  varying vec2 heading;
  varying vec2 style;
  void main() {
    if (hasDepth && gl_FragCoord.z > texture2D(roomDepth,gl_FragCoord.xy/viewport).x+.00009) discard;
    vec2 p = gl_PointCoord - .5;
    vec2 q = vec2(dot(p,heading), dot(p,vec2(-heading.y,heading.x)));
    float core = style.y;
    float tip = (1.0-core)*.29;
    float head = 1.0-smoothstep(.05,.49,length((q-vec2(tip,0.0))/core));
    float trail = (1.0-smoothstep(core*.10,core*.32,abs(q.y))) *
      smoothstep(-.48,tip,q.x)*(1.0-smoothstep(tip,tip+.13,q.x))*(1.0-core);
    float glow = (1.0-smoothstep(0.0,.5,length(q-vec2(tip,0.0))))*.23;
    gl_FragColor = vec4(color*1.24, min(1.0,head+trail*.58+glow)*style.x);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Draw the intact silhouettes and their detached particles in the same stream.
export function createMemoryFlow(overlay, depth, viewport, reducedMotion) {
  const capacity = 6000;
  const geometry = new T.BufferGeometry();
  for (const [key, width] of [['position', 3], ['ink', 3], ['life', 1], ['wake', 3]]) {
    geometry.setAttribute(key, new T.BufferAttribute(new Float32Array(capacity * width), width).setUsage(T.DynamicDrawUsage));
  }
  const material = new T.ShaderMaterial({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: !depth,
    uniforms: {viewport: {value: viewport}, roomDepth: {value: depth ?? null}, hasDepth: {value: !!depth}},
  });
  const cloud = new T.Points(geometry, material);
  cloud.frustumCulled = false;
  cloud.renderOrder = 20;
  overlay.add(cloud);
  geometry.setDrawRange(0, 0);
  const {position, ink, life, wake} = geometry.attributes;
  const detached = [];
  const world = new T.Vector3(), trail = new T.Vector3(), field = new T.Vector3();
  let count = 0, clock = 0;

  function write(point, color, alpha, tail) {
    if (count >= capacity) return;
    position.setXYZ(count, point.x, point.y, point.z);
    ink.setXYZ(count, color.r, color.g, color.b);
    life.setX(count, alpha);
    wake.setXYZ(count, tail.x, tail.y, tail.z);
    count++;
  }

  return {
    begin(dt) { clock += dt; count = 0; },
    draw(samples, age, dissolveAt, fadeIn, velocity, color) {
      for (const sample of samples) {
        if (sample.released) continue;
        world.copy(sample.local).applyMatrix4(sample.part.matrixWorld);
        const release = dissolveAt + sample.edge;
        if (age >= release) {
          sample.released = true;
          const speed = reducedMotion ? .5 : 1;
          detached.push({
            point: world.clone(), velocity: velocity.clone().multiplyScalar(.27 * speed),
            seed: sample.seed, color, age: 0, duration: 1.18 + sample.seed * .96,
          });
        } else {
          trail.copy(velocity).multiplyScalar(.004 * sample.seed);
          write(world, color, fadeIn * (.68 + sample.seed * .31), trail);
        }
      }
    },
    end(dt) {
      for (let i = detached.length - 1; i >= 0; i--) {
        const drop = detached[i];
        drop.age += dt;
        if (drop.age >= drop.duration) { detached.splice(i, 1); continue; }
        const {x, y, z} = drop.point;
        const phase = clock * 1.35;
        // Nearby particles share the larger eddies while fine deviations split their wakes.
        field.set(
          Math.sin(y*8.3 + z*3.9 + phase) + .22*Math.cos(drop.seed*18 + phase),
          .72 + .40*Math.cos(z*7.5 - x*3.2 + phase*.83),
          Math.sin(x*7.1 - y*5.6 - phase) + .17*Math.sin(drop.seed*26 - phase)
        ).multiplyScalar(reducedMotion ? .06 : .17);
        drop.velocity.lerp(field, 1 - Math.exp(-dt * 2.55));
        drop.point.addScaledVector(drop.velocity, dt);
        const t = drop.age / drop.duration;
        trail.copy(drop.velocity).multiplyScalar((.055 + t*.14) * (1 - t));
        write(drop.point, drop.color, (.68 + drop.seed*.22) * (1 - T.MathUtils.smoothstep(t, .08, 1)), trail);
      }
      geometry.setDrawRange(0, count);
      if (count) for (const attribute of Object.values(geometry.attributes)) attribute.needsUpdate = true;
    },
    clear() { detached.length = 0; geometry.setDrawRange(0, 0); },
    get active() { return detached.length > 0; },
  };
}

function sample(part, local, edge) {
  return {part, local, edge, seed: Math.random(), released: false};
}

export function sampleCrane(bird) {
  const samples = [];
  bird.traverse(part => {
    if (!part.isMesh) return;
    const position = part.geometry.attributes.position;
    const [a, b, c] = Array.from({length: 3}, (_, i) => new T.Vector3().fromBufferAttribute(position, i));
    const ab = b.clone().sub(a), ac = c.clone().sub(a);
    const area = ab.clone().cross(ac).length() / 2;
    for (let i = 0; i < Math.ceil(area * 2700); i++) {
      const u = Math.sqrt(Math.random()), v = Math.random();
      const local = a.clone().addScaledVector(ab, u*(1-v)).addScaledVector(ac, u*v);
      samples.push(sample(part, local, .84*(1-Math.min(1, Math.abs(local.x)/.40)) + Math.random()*.28));
    }
  });
  return samples;
}

export function sampleNote(part, double) {
  const samples = [];
  function stroke(n, width, curve) {
    for (let i = 0; i <= n; i++) {
      for (let row = -1; row <= 1; row++) {
        const [x, y] = curve(i/n);
        const local = new T.Vector3(x + row*width, y + (Math.random()-.5)*width, (Math.random()-.5)*.002);
        samples.push(sample(part, local, (1-T.MathUtils.smoothstep(y, -.035, .065))*.54 + Math.random()*.32));
      }
    }
  }
  const head = (x, y) => stroke(29, .0022, t => {
    const r = Math.sqrt(t), a = t * 97 * Math.PI;
    return [x + Math.cos(a)*.013*r, y + Math.sin(a)*.008*r];
  });
  head(-.021, -.034);
  stroke(23, .0015, t => [-.011, -.032+t*.092]);
  if (double) {
    head(.024, -.021);
    stroke(23, .0015, t => [.034, -.019+t*.094]);
    stroke(17, .002, t => [-.011+t*.045, .059+t*.015]);
    stroke(17, .002, t => [-.011+t*.045, .047+t*.015]);
  } else {
    stroke(24, .0015, t => [-.011+.032*Math.sin(t*2.45), .06-.036*t]);
  }
  return samples;
}
