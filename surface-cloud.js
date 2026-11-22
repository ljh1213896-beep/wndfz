import * as T from 'three';
import {particleMotionGLSL} from './particle-motion.js';

const vertex = /* glsl */`
  attribute vec3 tint;
  attribute float seed;
  attribute float weight;
  uniform float clock, height, motion, disturbance, impulse, sweep, arrival, cloudView;
  uniform vec3 burstOrigin, roomCenter;
  uniform vec2 cursorUv, viewport, cursorFlow;
  uniform mat4 inverseProjection;
  uniform sampler2D roomDepth, surfaceColor;
  uniform bool hasRoomDepth, hasSurfaceColor;
  varying vec3 pointColor;
  varying float opacity;
  varying vec3 sprite;

  ${particleMotionGLSL}

  void main() {
    vec3 anchor = position;
    vec3 color = tint * .21;
    vec4 eye;
    #ifdef VISIBLE_SAMPLES
      float sampleDepth = texture2D(roomDepth, position.xy).x;
      if (sampleDepth >= .999998) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = 1.0;
        opacity = 0.0;
        return;
      }
      eye = inverseProjection * vec4(position.xy*2.0-1.0, sampleDepth*2.0-1.0, 1.0);
      eye /= eye.w;
      anchor = cameraPosition+eye.xyz*mat3(viewMatrix);
      color = texture2D(surfaceColor, position.xy).rgb;
    #else
      eye = modelViewMatrix * vec4(anchor, 1.0);
    #endif
    vec4 clip = projectionMatrix * eye;
    if (anchor.y < -100.0 || clip.w <= .015) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 1.0;
      opacity = 0.0;
      return;
    }

    float visibleSurface = 1.0;
    float reach = 1.0;
    float contour = 0.0;
    vec3 source = clip.xyz / clip.w * .5 + .5;
    vec2 cursorPixels = (source.xy-cursorUv)*viewport;
    float cursorRadius = max(1.0,height*height*.006);
    float cursorDistance = dot(cursorPixels,cursorPixels);
    if (hasRoomDepth) {
      float here = texture2D(roomDepth, source.xy).x;
      float delta = source.z - here;
      #ifndef VISIBLE_SAMPLES
        visibleSurface = 1.0-smoothstep(.000045,.00021,delta);
      #endif
      if (hasSurfaceColor && abs(delta) < .00038) {
        #ifndef VISIBLE_SAMPLES
          color = mix(color, texture2D(surfaceColor, source.xy).rgb, .89);
        #endif
        vec2 stepUv = 2.0 / viewport;
        float across = texture2D(roomDepth, source.xy+vec2(stepUv.x,0.0)).x;
        float above = texture2D(roomDepth, source.xy+vec2(0.0,stepUv.y)).x;
        float slope = max(abs(across-here),abs(above-here));
        contour = smoothstep(.00010,.00054,slope);
      }
      if (disturbance > .008 && cursorDistance < cursorRadius*7.0) {
        float cursorDepth = texture2D(roomDepth, cursorUv).x;
        if (cursorDepth < .99999) {
          vec4 hit = inverseProjection * vec4(cursorUv*2.0-1.0, cursorDepth*2.0-1.0, 1.0);
          reach = 1.0-smoothstep(.12,.55,abs(-eye.z + hit.z/hit.w));
        }
      }
    }

    vec3 q = anchor - roomCenter;
    float distanceFromCenter = length(q * vec3(.83, 1.35, .85));
    float lag = clamp(distanceFromCenter*.09 + seed*.12, 0.0, .42);
    float stage = clamp((sweep-lag)/(1.0-lag), 0.0, 1.0);
    float wave = stage > 0.0 && stage < 1.0 ? sin(stage*3.14159265) : 0.0;
    wave *= wave;
    float gathering = 1.0-smoothstep(lag*.76, .70+lag*.67, arrival);
    float scatter = max(wave, gathering) * cloudView;

    float local = exp(-cursorDistance/cursorRadius) * disturbance * reach;
    vec3 fromBurst = anchor-burstOrigin;
    float pulse = impulse > 0.0 ? (1.0-smoothstep(.04,.74,length(fromBurst))) * impulse : 0.0;
    float lift = smoothstep(.13,.42,seed);
    float energy = max(scatter, pulse);
    vec3 drift = vec3(0.0);
    vec3 stream = vec3(0.0);
    // A settled point has a circular sprite and does not need a trail direction.
    if (energy > 0.0) {
      float t = clock * .58;
      vec3 current = vec3(sin(q.z*1.7+q.y*1.32+t), cos(q.x*1.26+q.z*1.74-t),
        sin(q.y*2.45-q.x*1.7+t*.71));
      vec3 radial = normalize(q*vec3(1.0,.68,1.0) + vec3(.002));
      vec3 arc = cross(vec3(.25,1.0,-.16), radial);
      stream = normalize(radial*.66 + arc*.81 + current*.39 + vec3(.05,.33,.02));
      vec3 ring = normalize(fromBurst+current*.11+vec3(.0001));
      drift = stream*scatter*(.045+lift*(.53+seed*.98)) + ring*pulse*.44;
    }
    vec3 p = anchor + normalize(cameraPosition-anchor+vec3(.0001))*.003;
    p += drift * motion;
    eye = modelViewMatrix * vec4(p,1.0);
    gl_Position = projectionMatrix * eye;

    vec3 flutter = grainFlutter(seed,clock);
    vec3 driftInRoom = flutter*.029 + grainSwell(q,clock)*.038*(.67+.33*seed);
    vec4 micro = projectionMatrix * vec4(mat3(viewMatrix)*driftInRoom,0.0);
    vec2 projectedDrift = micro.xy/max(.02,gl_Position.w)*viewport*.5;
    vec2 pixelNudge = grainOffset(projectedDrift,flutter,height) * motion;
    if (local > 0.0) pixelNudge += grainBrush(cursorPixels,sqrt(cursorRadius),cursorFlow)*local*motion;
    gl_Position.xy += pixelNudge*2.0*gl_Position.w/viewport;

    vec2 heading = vec2(1.0, 0.0);
    if (energy > 0.0) {
      vec3 direction = normalize(drift + stream*.009);
      vec4 along = projectionMatrix * vec4(eye.xyz+mat3(viewMatrix)*direction*.10,1.0);
      vec2 projected = (along.xy/max(.02,along.w)-gl_Position.xy/max(.02,gl_Position.w))*viewport;
      heading = normalize(projected + vec2(.001));
    }
    float scale = clamp(height/760.0,.66,1.65);
    float core = (2.24+seed*1.02+contour*.47) * scale * clamp(inversesqrt(max(.45,-eye.z)*.37),.76,1.45);
    float filament = smoothstep(.58,1.0,seed);
    float trail = scale * energy * energy * (2.3+seed*3.8+filament*12.0) * motion;
    gl_PointSize = clamp(core+trail,1.65,21.0);
    sprite = vec3(heading.x,-heading.y,clamp(trail/gl_PointSize,0.0,.84));

    float luminance = dot(color,vec3(.2126,.7152,.0722));
    float brightness = smoothstep(.006,.42,sqrt(max(0.0,luminance))*.73);
    vec3 balanced = color * vec3(.94,1.08,1.23);
    float peak = max(max(balanced.r,balanced.g),balanced.b);
    float saturation = (peak-min(min(balanced.r,balanced.g),balanced.b))/max(.024,peak);
    vec3 jade = vec3(.095,.47,.78);
    vec3 amber = vec3(.93,.48,.16);
    vec3 palette = mix(jade,amber,smoothstep(-.035,.07,balanced.r-balanced.b));
    vec3 chroma = balanced/max(.024,peak);
    vec3 enriched = max(vec3(.015),mix(vec3(luminance/max(.024,peak)),chroma,1.61));
    float materialColor = .54+.44*smoothstep(.09,.56,saturation);
    pointColor = mix(palette,enriched,materialColor)*(.41+brightness*1.34+contour*.29+energy*.23);
    float weave = .94+.06*sin(seed*87.0+clock*1.25);
    float depthFade = smoothstep(.10,.41,-eye.z);
    float silhouette = mix(.010+scatter*.014,1.0,visibleSurface);
    float surface = (.36+brightness*.41+contour*.24)*cloudView;
    float accent = pulse*(.30+.19*cloudView);
    opacity = silhouette * weight * weave * (surface + accent + scatter*.08) * depthFade;
    #ifdef VISIBLE_SAMPLES
      float remain = 1.0-smoothstep(.12,.78,scatter)*mix(.53,.97,lift);
      float value = max(.015,luminance);
      vec3 boosted = max(vec3(.003),mix(vec3(value),balanced,1.53));
      pointColor = boosted * (1.63+contour*.36) + palette*(.032+contour*.092);
      opacity = cloudView * remain * weave * (.41+brightness*.32+contour*.17) * depthFade;
      opacity *= 1.0-smoothstep(.05,.94,energy)*(.18+lift*.31);
      gl_PointSize = min(gl_PointSize,1.37+seed*1.22+contour*.67+energy*3.5);
    #endif
  }
`;

const fragment = /* glsl */`
  uniform sampler2D roomDepth;
  uniform vec2 viewport;
  uniform float cloudView;
  uniform bool hasRoomDepth;
  varying vec3 pointColor;
  varying float opacity;
  varying vec3 sprite;
  void main() {
    if (opacity < .003) discard;
    vec2 xy = gl_PointCoord-.5;
    float stretch = sprite.z;
    float intensity;
    if (stretch == 0.0) {
      float radius = length(xy);
      float disc = 1.0-smoothstep(.44*.24,.44,radius);
      float halo = (1.0-smoothstep(.04,.43,radius))*.13;
      intensity = (disc+halo)*opacity;
    } else {
      float x = dot(xy, sprite.xy);
      float y = dot(xy, vec2(-sprite.y,sprite.x));
      float head = stretch*.24;
      float width = mix(.44,.112,stretch);
      float disc = 1.0-smoothstep(width*.24,width,length(vec2(x-head,y)));
      float tail = (1.0-smoothstep(width*.15,width*.73,abs(y))) *
        smoothstep(-.48,head,x) * (1.0-smoothstep(head,head+.08,x)) * stretch*.68;
      float halo = (1.0-smoothstep(.04,.43,length(vec2(x-head*.75,y))))*(.13+stretch*.04);
      intensity = (disc+tail+halo) * opacity;
    }
    if (hasRoomDepth && cloudView < .99 &&
        gl_FragCoord.z > texture2D(roomDepth,gl_FragCoord.xy/viewport).x+.000065) intensity *= cloudView;
    if (intensity < .004) discard;
    gl_FragColor = vec4(pointColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb *= min(intensity,1.0);
  }
`;

const triangles = new WeakMap();

function dimensions(geometry) {
  if (triangles.has(geometry)) return triangles.get(geometry);
  const position = geometry.attributes.position;
  if (!position) return null;
  const index = geometry.index;
  const count = Math.floor((index?.count ?? position.count) / 3);
  const area = new Float64Array(count);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  let total = 0;
  for (let i = 0; i < count; i++) {
    const j = i * 3;
    a.fromBufferAttribute(position, index ? index.getX(j) : j);
    b.fromBufferAttribute(position, index ? index.getX(j + 1) : j + 1).sub(a);
    c.fromBufferAttribute(position, index ? index.getX(j + 2) : j + 2).sub(a);
    total += b.cross(c).length() * .5;
    area[i] = total;
  }
  const sampling = total > 0 ? {area, total, index, position} : null;
  triangles.set(geometry, sampling);
  return sampling;
}

function triangleAt(area, value) {
  let first = 0, last = area.length - 1;
  while (first < last) {
    const middle = (first + last) >>> 1;
    if (area[middle] <= value) first = middle + 1;
    else last = middle;
  }
  return first * 3;
}

function shown(object) {
  for (let node = object; node; node = node.parent) {
    if (!node.visible) return false;
  }
  return true;
}

function transformRange(entry, local, world) {
  const visible = shown(entry.object);
  const transform = entry.object.matrixWorld;
  if (entry.visible === visible && (!visible || entry.matrix.equals(transform))) return false;
  entry.visible = visible;
  entry.matrix.copy(transform);
  const m = transform.elements;
  for (let i = entry.start * 3, end = (entry.start + entry.count) * 3; i < end; i += 3) {
    const x = local[i], y = local[i + 1], z = local[i + 2];
    world[i] = m[0]*x + m[4]*y + m[8]*z + m[12];
    world[i + 1] = visible ? m[1]*x + m[5]*y + m[9]*z + m[13] : -999;
    world[i + 2] = m[2]*x + m[6]*y + m[10]*z + m[14];
  }
  return true;
}

function assemble(root, dynamicRoots, rng, budget) {
  const moving = new Set();
  for (const object of dynamicRoots) object.traverse(part => {
    if (part.isMesh) moving.add(part);
  });
  const solids = new Set(moving);
  root.traverseVisible(part => {
    if (part.isMesh && !moving.has(part)) solids.add(part);
  });
  const items = [];
  let mass = 0;
  for (const object of solids) {
    const sample = dimensions(object.geometry);
    if (!sample) continue;
    const e = object.matrixWorld.elements;
    const dx = Math.hypot(e[0], e[1], e[2]);
    const dy = Math.hypot(e[4], e[5], e[6]);
    const dz = Math.hypot(e[8], e[9], e[10]);
    const worldArea = sample.total * (dx*dy + dy*dz + dz*dx) / 3;
    const weight = Math.min(9, Math.pow(worldArea, .73));
    mass += weight;
    items.push({object, sample, weight});
  }
  const minimum = 9;
  const density = Math.max(0, budget - items.length * minimum) / Math.max(.001, mass);
  let total = 0;
  for (const item of items) {
    item.start = total;
    item.count = minimum + Math.floor(item.weight * density);
    item.matrix = new T.Matrix4();
    total += item.count;
  }
  const local = new Float32Array(total * 3), world = new Float32Array(total * 3);
  const color = new Float32Array(total * 3), seeds = new Float32Array(total), weights = new Float32Array(total);
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), point = new T.Vector3();
  const neutral = new T.Color('#cdb791');
  for (const item of items) {
    const {position, index, area, total: areaTotal} = item.sample;
    const tint = item.object.material.color ?? neutral;
    const weight = .54 + .46 * Math.sqrt(item.object.material.opacity ?? 1);
    for (let i = item.start; i < item.start + item.count; i++) {
      const j = triangleAt(area, rng() * areaTotal);
      a.fromBufferAttribute(position, index ? index.getX(j) : j);
      b.fromBufferAttribute(position, index ? index.getX(j + 1) : j + 1);
      c.fromBufferAttribute(position, index ? index.getX(j + 2) : j + 2);
      const u = Math.sqrt(rng()), v = rng();
      point.copy(a).multiplyScalar(1-u).addScaledVector(b,u*(1-v)).addScaledVector(c,u*v);
      point.toArray(local, i*3);
      tint.toArray(color, i*3);
      seeds[i] = rng();
      weights[i] = weight;
    }
    transformRange(item, local, world);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(world, 3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('tint', new T.BufferAttribute(color, 3));
  geometry.setAttribute('seed', new T.BufferAttribute(seeds, 1));
  geometry.setAttribute('weight', new T.BufferAttribute(weights, 1));
  return {local, world, geometry, moving: items.filter(item => moving.has(item.object)), total, meshes: items.length};
}

export function createSurfaceCloud(overlay, uniforms, budget) {
  function field(defines = {}) {
    const dots = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, uniforms, defines, transparent: true,
      blending: T.CustomBlending, blendSrc: T.OneMinusDstColorFactor, blendDst: T.OneFactor,
      depthWrite: false, depthTest: !uniforms.hasRoomDepth.value,
    }));
    dots.frustumCulled = false;
    overlay.add(dots);
    return dots;
  }
  const points = field();
  points.name = 'RoomSurfaceCloud';
  const visible = uniforms.hasSurfaceColor.value ? field({VISIBLE_SAMPLES: 1}) : null;
  if (visible) visible.name = 'VisibleSurfaceSamples';
  const drawingSize = new T.Vector2();
  const cache = new Map();
  let room;
  return {
    setRoom(root, view, objects, rng) {
      if (!cache.has(view)) {
        root.updateWorldMatrix(true,true);
        for (const object of objects) object.updateWorldMatrix(true,true);
        cache.set(view, {...assemble(root, objects, rng, budget), objects});
      }
      if (!room) points.geometry.dispose();
      room = cache.get(view);
      points.geometry = room.geometry;
      this.sync();
      return {points: room.total, meshes: room.meshes};
    },
    sync() {
      if (!room) return;
      for (const object of room.objects) object.updateWorldMatrix(true, true);
      const {moving, local, world, geometry} = room;
      let changed = false;
      // Moving props occupy the prefix, so the static room data stays resident.
      let end = 0;
      for (const entry of moving) {
        if (transformRange(entry, local, world)) {
          changed = true;
          end = Math.max(end, (entry.start + entry.count) * 3);
        }
      }
      if (changed) {
        const attr = geometry.attributes.position;
        if (attr.addUpdateRange) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, end);
        } else {
          attr.updateRange.offset = 0;
          attr.updateRange.count = end;
        }
        attr.needsUpdate = true;
      }
    },
    resize(size) {
      if (!visible || drawingSize.equals(size)) return;
      drawingSize.copy(size);
      // Evenly cover near foreground surfaces while the room samples retain their 3D positions.
      const interval = Math.max(1.68, Math.sqrt(size.x * size.y / 390000));
      const width = Math.max(1, Math.floor(size.x / interval));
      const height = Math.max(1, Math.floor(size.y / interval));
      const positions = new Float32Array(width * height * 3);
      const seeds = new Float32Array(width * height);
      let state = 23871;
      function random() {
        state = (Math.imul(state,1664525)+1013904223) >>> 0;
        return state / 4294967296;
      }
      for (let i = 0; i < seeds.length; i++) {
        positions[i*3] = (i % width + .12+random()*.76) / width;
        positions[i*3+1] = (Math.floor(i / width) + .12+random()*.76) / height;
        seeds[i] = random();
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(positions,3));
      geometry.setAttribute('seed',new T.BufferAttribute(seeds,1));
      visible.geometry.dispose();
      visible.geometry = geometry;
    },
    show(value, depthTest) {
      points.visible = value;
      if (visible) visible.visible = value;
      if (!uniforms.hasRoomDepth.value) points.material.depthTest = depthTest;
    },
  };
}
