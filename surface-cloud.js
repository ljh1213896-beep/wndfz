import * as T from 'three';
import {particleMotionGLSL} from './particle-motion.js';

const vertex = /* glsl */`
  attribute vec3 tint;
  attribute float seed;
  attribute float weight;
  attribute float interaction;
  attribute float emittingFixture;
  uniform float clock, height, motion, disturbance, impulse, sweep, arrival, cloudView, daylight, regularNight;
  uniform float interactionGlow[32];
  uniform vec3 burstOrigin, roomCenter;
  uniform vec2 cursorUv, viewport, cursorFlow;
  uniform mat4 inverseProjection;
  uniform sampler2D roomDepth, surfaceColor;
  uniform bool hasRoomDepth, hasSurfaceColor;
  varying vec3 pointColor;
  varying float opacity;
  varying float glow;
  varying float fixtureGlow;
  varying vec3 sprite;

  ${particleMotionGLSL}

  void main() {
    vec3 anchor = position;
    vec3 color = tint * .31;
    glow = 0.0;
    fixtureGlow = 0.0;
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
          color = texture2D(surfaceColor, source.xy).rgb;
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
    float wave = sin(stage*3.14159265);
    wave *= wave;
    float gathering = 1.0-smoothstep(lag*.76, .70+lag*.67, arrival);
    float scatter = max(wave, gathering) * cloudView;

    float t = clock * .58;
    vec3 current = vec3(sin(q.z*1.7+q.y*1.32+t), cos(q.x*1.26+q.z*1.74-t),
      sin(q.y*2.45-q.x*1.7+t*.71));
    vec3 radial = normalize(q*vec3(1.0,.68,1.0) + vec3(.002));
    vec3 arc = cross(vec3(.25,1.0,-.16), radial);
    vec3 stream = normalize(radial*.66 + arc*.81 + current*.39 + vec3(.05,.33,.02));
    float local = exp(-cursorDistance/cursorRadius) * disturbance * reach;
    vec3 fromBurst = anchor-burstOrigin;
    float pulse = (1.0-smoothstep(.04,.74,length(fromBurst))) * impulse;
    vec3 ring = normalize(fromBurst+current*.11+vec3(.0001));
    float lift = smoothstep(.13,.42,seed);
    vec3 drift = stream*scatter*(.045+lift*(.53+seed*.98)) + ring*pulse*.44;
    float grainTime = clock*.64;
    vec3 flutter = grainFlutter(seed,grainTime);
    vec3 swell = grainSwell(q,grainTime);
    #ifndef GLOW_ONLY
      // A small fraction of points can loosen from each surface in daylight.
      float loosen = daylight*cloudView*visibleSurface*smoothstep(.83,.99,seed);
      drift += (flutter*.035+swell*.021)*loosen;
    #endif
    vec3 p = anchor + normalize(cameraPosition-anchor+vec3(.0001))*.003;
    p += drift * motion;
    eye = modelViewMatrix * vec4(p,1.0);
    gl_Position = projectionMatrix * eye;

    vec3 driftInRoom = flutter*.023 + swell*.034*(.67+.33*seed);
    vec4 micro = projectionMatrix * vec4(mat3(viewMatrix)*driftInRoom,0.0);
    vec2 projectedDrift = micro.xy/max(.02,gl_Position.w)*viewport*.5;
    vec2 pixelNudge = grainOffset(projectedDrift,flutter,height) * motion;
    vec2 brush = grainBrush(cursorPixels,sqrt(cursorRadius),cursorFlow);
    gl_Position.xy += (pixelNudge + brush*local*motion)*2.0*gl_Position.w/viewport;

    float energy = max(scatter, pulse);
    vec3 direction = normalize(drift + stream*.009);
    vec4 along = projectionMatrix * vec4(eye.xyz+mat3(viewMatrix)*direction*.10,1.0);
    vec2 projected = (along.xy/max(.02,along.w)-gl_Position.xy/max(.02,gl_Position.w))*viewport;
    vec2 heading = normalize(projected + vec2(.001));
    float scale = clamp(height/760.0,.66,1.65);
    float core = (2.34+seed*1.03+contour*.49) * scale * clamp(inversesqrt(max(.45,-eye.z)*.37),.76,1.45);
    #if !defined(VISIBLE_SAMPLES) && !defined(GLOW_ONLY)
      fixtureGlow = emittingFixture*regularNight*cloudView*visibleSurface*(1.0-scatter*.65);
      core += fixtureGlow*.9*scale;
    #endif
    #ifndef VISIBLE_SAMPLES
      float breath = mix(1.0,.86+.14*sin(clock*1.38+interaction*2.4),smoothstep(.3,1.0,motion));
      glow = interactionGlow[int(interaction)] * visibleSurface * (1.0-scatter*.45) * breath * .55;
      #ifndef GLOW_ONLY
        glow *= cloudView;
      #endif
      core += scale * glow * 3.2;
    #endif
    float filament = smoothstep(.58,1.0,seed);
    float trail = scale * energy * energy * (2.3+seed*3.8+filament*12.0) * motion;
    gl_PointSize = clamp(core+trail,1.65,21.0);
    sprite = vec3(heading.x,-heading.y,clamp(trail/gl_PointSize,0.0,.84));

    // Sample the lit room before the points move so each grain carries its surface radiance.
    pointColor = color;
    float weave = .94+.06*sin(seed*87.0+grainTime*1.25);
    float depthFade = smoothstep(.10,.41,-eye.z);
    float silhouette = mix(.010+scatter*.014,1.0,visibleSurface);
    float surface = (.84+contour*.16)*cloudView;
    float accent = pulse*(.30+.19*cloudView);
    opacity = silhouette * weight * weave * (surface + accent + scatter*.08) * depthFade;
    #ifdef GLOW_ONLY
      opacity = weight * glow * (1.0-cloudView) * depthFade * .70;
      pointColor = vec3(1.0,.78,.42);
    #endif
    #ifdef VISIBLE_SAMPLES
      float remain = 1.0-smoothstep(.12,.78,scatter)*mix(.53,.97,lift);
      opacity = cloudView * remain * weave * (.86+contour*.14) * depthFade;
      opacity *= 1.0-smoothstep(.05,.94,energy)*(.18+lift*.31);
      float detailSize = 1.37+seed*1.22+contour*.67+energy*3.5;
      gl_PointSize = min(gl_PointSize,detailSize*mix(1.0,.89,daylight));
    #endif
  }
`;

const fragment = /* glsl */`
  uniform sampler2D roomDepth;
  uniform vec2 viewport;
  uniform float cloudView, regularNight;
  uniform bool hasRoomDepth;
  varying vec3 pointColor;
  varying float opacity;
  varying float glow;
  varying float fixtureGlow;
  varying vec3 sprite;
  void main() {
    if (opacity < .003) discard;
    vec2 xy = gl_PointCoord-.5;
    float x = dot(xy, sprite.xy);
    float y = dot(xy, vec2(-sprite.y,sprite.x));
    float stretch = sprite.z;
    float head = stretch*.24;
    float softEdge = 1.0-smoothstep(.04,.5,length(vec2(x-head*.75,y)));
    float shine = glow;
    float gap = 0.0;
    if (hasRoomDepth && (shine>.001 || cloudView<.99)) {
      gap = gl_FragCoord.z-texture2D(roomDepth,gl_FragCoord.xy/viewport).x;
    }
    shine *= 1.0-smoothstep(.00006,.00020,gap);
    float width = mix(.44,.112,stretch)*(1.0-shine*.34);
    float softGrain = regularNight*cloudView*(1.0-stretch)*(1.0-shine);
    #ifdef GLOW_ONLY
      softGrain = 0.0;
    #endif
    float disc = 1.0-smoothstep(width*mix(.24,.15,softGrain),width,length(vec2(x-head,y)));
    float tail = (1.0-smoothstep(width*.15,width*.73,abs(y))) *
      smoothstep(-.48,head,x) * (1.0-smoothstep(head,head+.08,x)) * stretch*.68;
    float halo = softEdge*(.13+stretch*.04+shine*.35);
    float intensity = (disc+tail+halo) * opacity * (1.0+.055*softGrain);
    if (cloudView < .99 && gap > .000065) intensity *= cloudView;
    if (intensity < .004) discard;
    vec3 yellow = vec3(1.0,.78,.42);
    vec3 color = mix(pointColor,yellow*1.36+min(pointColor,vec3(.45))*.27,shine*.78);
    color += yellow*shine*.32;
    gl_FragColor = vec4(color, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.a = min(1.0,intensity*(1.0+fixtureGlow*1.5));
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

function assemble(root, dynamicRoots, interactionRoots, rng, budget) {
  const moving = new Set();
  for (const object of dynamicRoots) object.traverse(part => {
    if (part.isMesh) moving.add(part);
  });
  const solids = new Set(moving);
  root.traverseVisible(part => {
    if (part.isMesh && !moving.has(part)) solids.add(part);
  });
  const interactions = new Map();
  interactionRoots.forEach((root,index)=>root?.traverse(part=>{
    if (part.isMesh) interactions.set(part,index+1);
  }));
  const interactionMass = new Float32Array(interactionRoots.length+1);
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
    const emits = Number(!!object.userData.ceilingGlow);
    const weight = Math.min(9, Math.pow(worldArea, .73)) * (1 + 2.1 * emits);
    const interaction=interactions.get(object) ?? 0;
    mass += weight;
    interactionMass[interaction] += weight;
    items.push({object, sample, weight, interaction, emits});
  }
  const minimum = 9;
  const reserved = 3_600;
  const marked = interactionMass.subarray(1).filter(weight=>weight>0).length;
  const bonus = marked ? reserved/marked : 0;
  const density = Math.max(0,budget-items.length*minimum-(marked ? reserved : 0))/Math.max(.001,mass);
  let total = 0;
  for (const item of items) {
    item.start = total;
    item.count = minimum + Math.floor(item.weight * density);
    if (item.interaction && item.weight>0) {
      item.count += Math.floor(bonus*item.weight/interactionMass[item.interaction]);
    }
    item.matrix = new T.Matrix4();
    total += item.count;
  }
  const local = new Float32Array(total * 3), world = new Float32Array(total * 3);
  const color = new Float32Array(total * 3), seeds = new Float32Array(total), weights = new Float32Array(total);
  const owners = new Uint8Array(total);
  const emitters = new Uint8Array(total);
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
      owners[i] = item.interaction;
      emitters[i] = item.emits;
    }
    transformRange(item, local, world);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(world, 3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('tint', new T.BufferAttribute(color, 3));
  geometry.setAttribute('seed', new T.BufferAttribute(seeds, 1));
  geometry.setAttribute('weight', new T.BufferAttribute(weights, 1));
  geometry.setAttribute('interaction',new T.BufferAttribute(owners,1));
  geometry.setAttribute('emittingFixture',new T.BufferAttribute(emitters,1));
  const glowGeometry = new T.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) glowGeometry.setAttribute(name, attribute);
  const markedItems = items.filter(item => item.interaction);
  const glowIndices = new Uint32Array(markedItems.reduce((count, item) => count + item.count, 0));
  let next = 0;
  for (const {start, count} of markedItems) {
    for (let i = start; i < start + count; i++) glowIndices[next++] = i;
  }
  glowGeometry.setIndex(new T.BufferAttribute(glowIndices, 1));
  return {local, world, geometry, glowGeometry, moving: items.filter(item => moving.has(item.object)), total, meshes: items.length};
}

export function createSurfaceCloud(overlay, uniforms, budget) {
  function field(defines = {}) {
    const dots = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, uniforms, defines, transparent: true,
      blending: T.NormalBlending,
      depthWrite: false, depthTest: !uniforms.hasRoomDepth.value,
    }));
    dots.frustumCulled = false;
    overlay.add(dots);
    return dots;
  }
  const points = field();
  points.name = 'RoomSurfaceCloud';
  const glows = field({GLOW_ONLY: 1});
  glows.name = 'InteractiveSurfaceGlow';
  const visible = uniforms.hasSurfaceColor.value ? field({VISIBLE_SAMPLES: 1}) : null;
  if (visible) visible.name = 'VisibleSurfaceSamples';
  const drawingSize = new T.Vector2();
  const cache = new Map();
  let room;
  return {
    setRoom(root, view, objects, interactionRoots, rng) {
      if (!cache.has(view)) {
        root.updateWorldMatrix(true,true);
        for (const object of objects) object.updateWorldMatrix(true,true);
        cache.set(view, {...assemble(root, objects, interactionRoots, rng, budget), objects});
      }
      if (!room) {
        points.geometry.dispose();
        glows.geometry.dispose();
      }
      room = cache.get(view);
      points.geometry = room.geometry;
      glows.geometry = room.glowGeometry;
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
    show(value, depthTest, showGlows) {
      points.visible = value;
      glows.visible = showGlows;
      if (visible) visible.visible = value;
      if (!uniforms.hasRoomDepth.value) points.material.depthTest = depthTest;
    },
  };
}
