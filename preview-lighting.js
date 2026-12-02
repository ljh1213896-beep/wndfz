import * as T from 'three';
import {RGBELoader} from './vendor/RGBELoader.js';

function interiorProbe(sky) {
  const {width, height, data} = sky.image;
  const w = Math.min(512, width);
  const h = Math.min(256, height);
  const pixels = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const source = 4 * (Math.floor((y + .5) * height / h) * width + Math.floor((x + .5) * width / w));
      const target = 4 * (y * w + x);
      const r = T.DataUtils.fromHalfFloat(data[source]);
      const g = T.DataUtils.fromHalfFloat(data[source + 1]);
      const b = T.DataUtils.fromHalfFloat(data[source + 2]);
      const neutral = (.2126 * r + .7152 * g + .0722 * b) * .55;
      // The blue-biased environment is the window bounce in the reflections.
      pixels[target] = T.DataUtils.toHalfFloat((r * .55 + neutral) * .13);
      pixels[target + 1] = T.DataUtils.toHalfFloat((g * .50 + neutral) * .145);
      pixels[target + 2] = T.DataUtils.toHalfFloat((b * .52 + neutral) * .19);
      pixels[target + 3] = data[source + 3];
    }
  }
  const probe = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.HalfFloatType);
  probe.mapping = T.EquirectangularReflectionMapping;
  probe.colorSpace = T.LinearSRGBColorSpace;
  probe.flipY = sky.flipY;
  probe.minFilter = probe.magFilter = T.LinearFilter;
  probe.needsUpdate = true;
  return probe;
}

function makeDaylightSky() {
  const width = 384, height = 192;
  const pixels = new Uint16Array(width * height * 4);
  const blue = new T.Color('#7eb4e0');
  const horizon = new T.Color('#c5deed');
  const distantLand = new T.Color('#a3b4a5');
  const cloud = new T.Color('#fff8eb').multiplyScalar(1.16);
  const base = new T.Color(), sample = new T.Color();
  const {smoothstep} = T.MathUtils;
  for (let y = 0; y < height; y++) {
    const elevation = Math.sin(Math.PI * ((y + .5) / height - .5));
    base.copy(horizon)
      .lerp(blue, smoothstep(elevation, -.02, .72))
      .lerp(distantLand, smoothstep(-elevation, 0, .43));
    for (let x = 0; x < width; x++) {
      const azimuth = 2 * Math.PI * x / width;
      const bank = elevation - .14 - .11 * Math.sin(azimuth * 2 + .8);
      const breaks = Math.sin(azimuth * 3 + elevation * 11) * .65 +
        Math.sin(azimuth * 7 - elevation * 14) * .25 + Math.cos(azimuth * 13) * .10;
      const mist = (1 - smoothstep(Math.abs(bank), .02, .18)) * smoothstep(breaks, -.25, .52);
      sample.copy(base).lerp(cloud, mist * .64);
      const index = 4 * (y * width + x);
      pixels[index] = T.DataUtils.toHalfFloat(sample.r);
      pixels[index + 1] = T.DataUtils.toHalfFloat(sample.g);
      pixels[index + 2] = T.DataUtils.toHalfFloat(sample.b);
      pixels[index + 3] = T.DataUtils.toHalfFloat(1);
    }
  }
  const texture = new T.DataTexture(pixels, width, height, T.RGBAFormat, T.HalfFloatType);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.colorSpace = T.LinearSRGBColorSpace;
  texture.minFilter = texture.magFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// A pane-sized light mask keeps the mullion and leaf shadows attached to the room as the camera moves.
function windowPattern(){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,256,256);
  let seed=5923;
  const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  ctx.filter='blur(2px)';
  for(let i=0;i<150;i++){
    const x=rand()*280-12, y=rand()*256;
    if(y>58+.32*x+24*Math.sin(x*.042) && x>28)continue;
    ctx.fillStyle='rgba(22,38,28,.46)';ctx.beginPath();
    ctx.ellipse(x,y,4+rand()*9,2+rand()*4,rand()*3.14,0,Math.PI*2);ctx.fill();
  }
  ctx.filter='blur(1px)';ctx.fillStyle='#47483d';
  for(const x of [62,130,198])ctx.fillRect(x,0,4,256);
  ctx.fillRect(0,106,256,5);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;
}

export async function createPreviewLighting(renderer, scene) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const sky = await new RGBELoader().loadAsync('./plates/venice-sunset.hdr');
  sky.mapping = T.EquirectangularReflectionMapping;
  const daySky = makeDaylightSky();
  scene.background = sky;
  scene.backgroundIntensity = .025;
  scene.backgroundBlurriness = .072;
  // Three.js prefilters the environment with PMREM for roughness-dependent reflections.
  const nightProbe = interiorProbe(sky);
  const dayProbe = interiorProbe(daySky);
  scene.environment = nightProbe;

  const ambience = new T.HemisphereLight('#dfbd9e', '#79513f', .19);
  const windowLight = new T.SpotLight('#afc8f8', 1.88, 7, 1.16, .94, 2);
  windowLight.map=windowPattern();
  windowLight.castShadow=true;
  windowLight.shadow.normalBias=.014;windowLight.shadow.bias=-.0003;
  const fixtures = new T.Group();
  const disc = new T.CircleGeometry(1, 56).rotateX(Math.PI / 2);
  const lampSurfaces = new Map();
  const shadeMaterials = new WeakMap();
  scene.add(ambience, windowLight, windowLight.target, fixtures);

  return (rig, nodes) => {
    for (const child of fixtures.children) {
      if (child.isLight) child.dispose();
    }
    fixtures.clear();
    const light=rig.daylight;
    const nightWindow=rig.night?.window ?? 1;
    scene.backgroundIntensity=rig.side===1?.21:rig.side===-1?.34:.39;
    ambience.color.set(light.sky);ambience.groundColor.set(light.bounce);
    windowLight.color.set(light.sun);windowLight.penumbra=.75;
    windowLight.position.fromArray(rig.window);
    windowLight.target.position.fromArray(rig.windowTarget);

    const switches = [];
    const surfaces = [];
    const fixturesOn = rig.lamps.map(()=>true);
    const applyLevels = [];
    let dimmed=false, daytime=false;
    for (const spec of rig.lamps) {
      const lamp = new T.SpotLight(spec.color, spec.intensity, 8.5, spec.angle, .52, 2);
      lamp.position.fromArray(spec.position);
      lamp.target.position.fromArray(spec.target);
      lamp.castShadow = !!spec.shadow;
      if (lamp.castShadow) {
        lamp.shadow.mapSize.set(1280, 1280);
        lamp.shadow.normalBias = .017;
        lamp.shadow.bias = -.00023;
        lamp.shadow.camera.near = .035;
      }
      const spill = new T.PointLight(spec.color, spec.intensity * .046, 3.3, 2);
      spill.position.copy(lamp.position);
      fixtures.add(lamp, lamp.target, spill);
      let surface;
      if (spec.glow) {
        if (!lampSurfaces.has(spec)) {
          const material = new T.MeshBasicMaterial({
            color: new T.Color(spec.color).multiplyScalar(spec.glow),
            side: T.DoubleSide,
          });
          const face = new T.Mesh(disc, material);
          face.userData.ceilingGlow = !!spec.ceiling;
          face.scale.setScalar(spec.radius);
          face.position.copy(lamp.position);
          face.position.y += spec.glowOffset ?? .005;
          lampSurfaces.set(spec, face);
        }
        surface = lampSurfaces.get(spec);
        surface.visible = true;
        surfaces.push(surface);
        fixtures.add(surface);
      }
      const shades = [];
      if (spec.shade) {
        nodes.get(spec.shade.node)?.traverse(mesh => {
          if (!mesh.isMesh || mesh.material.name !== spec.shade.material) return;
          if (!shadeMaterials.has(mesh)) {
            const material = mesh.material.clone();
            material.emissive.set(spec.color);
            mesh.material = material;
            mesh.userData.ceilingGlow = true;
            shadeMaterials.set(mesh, material);
          }
          shades.push(shadeMaterials.get(mesh));
        });
      }
      const index = switches.length;
      const apply = () => {
        const level = fixturesOn[index] && !dimmed ? (daytime ? .48 : 1) : 0;
        const nightScale = daytime ? 1 : (spec.nightScale ?? (spec.shadow ? 1 : .55));
        lamp.intensity = spec.intensity * light.fixture * level * nightScale;
        spill.intensity = lamp.intensity * .046;
        if (surface) surface.visible = level > .5;
        for (const shade of shades) shade.emissiveIntensity = level > .5 ? spec.shade.glow : 0;
      };
      applyLevels.push(apply);
      switches.push(enabled => {
        fixturesOn[index] = enabled;
        apply();
        renderer.shadowMap.needsUpdate = true;
      });
    }
    renderer.shadowMap.needsUpdate = true;
    const nightSky=rig.side===1?.21:rig.side===-1?.34:.39;
    function refreshLighting(){
      const daylight = daytime && !dimmed;
      ambience.color.set(daylight?'#eff6ff':light.sky);
      ambience.groundColor.set(daylight?'#b5a58b':light.bounce);
      windowLight.color.set(daylight?'#fff0d3':light.sun);
      ambience.intensity=dimmed?.028:daytime?1.42:light.ambient;
      windowLight.intensity=dimmed?.19:daytime?light.strength*2.45:light.strength*nightWindow;
      scene.background = daylight ? daySky : sky;
      scene.backgroundBlurriness = daylight ? .026 : .072;
      scene.environment = daylight ? dayProbe : nightProbe;
      scene.environmentIntensity=dimmed?.18:daytime?1.35:1;
      scene.backgroundIntensity=dimmed?.05:daytime?1.06:nightSky;
      applyLevels.forEach(apply=>apply());
      renderer.shadowMap.needsUpdate=true;
    }
    refreshLighting();
    return {
      switches,surfaces,
      get daylight(){return daytime&&!dimmed;},
      get regularNight(){return !daytime&&!dimmed;},
      setDimmed(value){dimmed=value;refreshLighting();},
      setDaytime(value){daytime=value;refreshLighting();},
    };
  };
}

const fullscreen = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const viewDepth = /* glsl */`
  uniform sampler2D tDepth;
  uniform mat4 inverseProjection;
  varying vec2 vUv;

  vec3 cameraPoint(vec2 uv, float depth) {
    vec4 p = inverseProjection * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
`;

// Sample the scene depth in view space for local contact shading as the camera moves.
export function createContactShading(renderer) {
  function drawOverlay(overlay, camera) {
    if (!overlay) return;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(overlay, camera);
    renderer.autoClear = autoClear;
  }
  const lightBufferType = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
  const color = new T.WebGLRenderTarget(1, 1, {
    type: lightBufferType,
    samples: 2,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const occlusion = new T.WebGLRenderTarget(1, 1, {depthBuffer: false});
  const glare = new T.WebGLRenderTarget(1, 1, {type: lightBufferType, depthBuffer: false});
  const composite = new T.WebGLRenderTarget(1, 1, {type: lightBufferType, depthBuffer: false});
  const inverseProjection = {value: new T.Matrix4()};
  const tDepth = {value: color.depthTexture};
  const size = new T.Vector2();

  const measure = new T.ShaderMaterial({
    vertexShader: fullscreen,
    uniforms: {
      tDepth, inverseProjection,
      pixel: {value: new T.Vector2()}, projection: {value: new T.Matrix4()},
    },
    fragmentShader: /* glsl */`
      ${viewDepth}
      uniform vec2 pixel;
      uniform mat4 projection;

      vec3 samplePoint(vec2 uv) {
        return cameraPoint(uv, texture2D(tDepth, uv).x);
      }

      void main() {
        float depth = texture2D(tDepth, vUv).x;
        if (depth >= .99999) { gl_FragColor = vec4(1.0); return; }
        vec3 p = cameraPoint(vUv, depth);
        vec3 a = p - samplePoint(vUv - vec2(pixel.x, 0.0));
        vec3 b = samplePoint(vUv + vec2(pixel.x, 0.0)) - p;
        vec3 c = p - samplePoint(vUv - vec2(0.0, pixel.y));
        vec3 d = samplePoint(vUv + vec2(0.0, pixel.y)) - p;
        vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
        const float radius = .48;
        float projectedRadius = .5 * projection[1][1] * radius;
        if (projection[3][3] == 0.0) projectedRadius /= max(-p.z, .08);
        vec2 extent = projectedRadius * vec2(pixel.x / pixel.y, 1.0);
        float angle = 6.28319 * fract(dot(gl_FragCoord.xy, vec2(.244, .695)));
        float sum = 0.0;
        for (int i = 0; i < 16; i++) {
          float stepRadius = pow((float(i) + .65) / 16.0, 1.33);
          float theta = angle + float(i) * 2.39996;
          vec2 uv = vUv + vec2(cos(theta), sin(theta)) * extent * stepRadius;
          if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) continue;
          vec3 delta = samplePoint(uv) - p;
          float distanceToSample = length(delta);
          float alignment = dot(n, delta) / max(distanceToSample, .0001);
          sum += max(0.0, alignment - .12) * (1.0 - smoothstep(.07, radius, distanceToSample));
        }
        gl_FragColor = vec4(vec3(max(.54, 1.0 - sum * .145)), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const highlights = new T.ShaderMaterial({
    vertexShader: fullscreen,
    uniforms: {tColor: {value: color.texture}, radius: {value: new T.Vector2()}},
    fragmentShader: /* glsl */`
      varying vec2 vUv;
      uniform sampler2D tColor;
      uniform vec2 radius;

      vec3 source(vec2 uv) {
        return max(texture2D(tColor, uv).rgb - vec3(1.2), vec3(0.0));
      }

      void main() {
        vec3 halo = source(vUv) * .16;
        for (int i = 0; i < 12; i++) {
          float angle = float(i) * .523599;
          vec2 direction = vec2(cos(angle), sin(angle)) * radius;
          halo += source(vUv + direction * .38) * .037;
          halo += source(vUv + direction) * .018;
          halo += source(vUv + direction * 1.8) * .008;
        }
        gl_FragColor = vec4(halo, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });

  const blend = new T.ShaderMaterial({
    vertexShader: fullscreen,
    uniforms: {
      tDepth, inverseProjection, tColor: {value: color.texture}, tAO: {value: occlusion.texture},
      tGlare: {value: glare.texture}, regularNight: {value: 0},
      texel: {value: new T.Vector2()},
    },
    fragmentShader: /* glsl */`
      ${viewDepth}
      uniform sampler2D tColor;
      uniform sampler2D tAO;
      uniform sampler2D tGlare;
      uniform float regularNight;
      uniform vec2 texel;

      void main() {
        vec3 rgb = texture2D(tColor, vUv).rgb;
        float depth = texture2D(tDepth, vUv).x;
        if (depth < .99999) {
          float eyeZ = cameraPoint(vUv, depth).z;
          float shade = 0.0;
          float weight = 0.0;
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec2 uv = vUv + vec2(float(x), float(y)) * texel;
              float sampleZ = cameraPoint(uv, texture2D(tDepth, uv).x).z;
              float w = exp(-16.0 * abs(eyeZ - sampleZ));
              shade += texture2D(tAO, uv).r * w;
              weight += w;
            }
          }
          rgb *= shade / max(.001, weight);
        }
        rgb += texture2D(tGlare, vUv).rgb * .12;
        float luma = dot(rgb,vec3(.2126,.7152,.0722));
        vec3 graded = max(vec3(0.0),mix(vec3(luma),rgb,1.12));
        graded /= 1.0+.24*max(0.0,luma-.85);
        gl_FragColor = vec4(mix(rgb,graded,regularNight),1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const present = new T.ShaderMaterial({
    vertexShader: fullscreen,
    uniforms: {
      image: {value: composite.texture}, lampGlow: {value: glare.texture}, tDepth,
      cloud: {value: 0}, daytime: {value: 0},
    },
    fragmentShader: /* glsl */`
      uniform sampler2D image, lampGlow, tDepth;
      uniform float cloud, daytime;
      varying vec2 vUv;
      void main() {
        vec3 room = texture2D(image, vUv).rgb;
        float vignette = 1.0-smoothstep(.12,.78,length(vUv-.5));
        vec3 field = vec3(.0045) * (.35+vignette*.65);
        field += min(vec3(.26),texture2D(lampGlow,vUv).rgb) * .022;
        // The mesh provides color and depth samples. A separate backdrop lets gaps between points stay visible.
        float height = smoothstep(.03,.93,vUv.y);
        vec3 daylightField = mix(vec3(.018,.022,.027),vec3(.037,.044,.051),height);
        // A ray through a window sees exactly the same environment in both presentations.
        float surface = 1.0-step(.999998,texture2D(tDepth,vUv).x);
        gl_FragColor = vec4(mix(room,mix(field,daylightField,daytime),cloud*surface),1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
  const post = new T.Scene();
  const screen = new T.Camera();
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), measure);
  quad.frustumCulled = false;
  post.add(quad);

  let valid = false;
  return {
    depth: color.depthTexture,
    surfaceColor: composite.texture,
    resize() {
      renderer.getDrawingBufferSize(size);
      color.setSize(size.x, size.y);
      composite.setSize(size.x, size.y);
      occlusion.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      glare.setSize(Math.ceil(size.x / 8), Math.ceil(size.y / 8));
      highlights.uniforms.radius.value.set(.018 * size.y / size.x, .018);
      measure.uniforms.pixel.value.set(1 / size.x, 1 / size.y);
      blend.uniforms.texel.value.set(1 / occlusion.width, 1 / occlusion.height);
      valid = false;
    },
    render(scene, camera, refresh = true, overlay, cloud = 0, daytime = false, regularNight = false) {
      if (refresh || !valid || blend.uniforms.regularNight.value !== Number(regularNight)) {
        blend.uniforms.regularNight.value = Number(regularNight);
        inverseProjection.value.copy(camera.projectionMatrixInverse);
        measure.uniforms.projection.value.copy(camera.projectionMatrix);
        renderer.setRenderTarget(color);
        renderer.render(scene, camera);
        quad.material = measure;
        renderer.setRenderTarget(occlusion);
        renderer.render(post, screen);
        quad.material = highlights;
        renderer.setRenderTarget(glare);
        renderer.render(post, screen);
        quad.material = blend;
        renderer.setRenderTarget(composite);
        renderer.render(post, screen);
        valid = true;
      }
      quad.material = present;
      present.uniforms.cloud.value = cloud;
      present.uniforms.daytime.value = Number(daytime);
      renderer.setRenderTarget(null);
      renderer.render(post, screen);
      drawOverlay(overlay, camera);
    },
  };
}
