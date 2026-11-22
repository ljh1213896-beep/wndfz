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
      // Keep the HDRI legible in reflections without lifting the room's night shadows.
      pixels[target] = T.DataUtils.toHalfFloat((r * .45 + neutral) * .085);
      pixels[target + 1] = T.DataUtils.toHalfFloat((g * .45 + neutral) * .10);
      pixels[target + 2] = T.DataUtils.toHalfFloat((b * .45 + neutral) * .13);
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

export async function createPreviewLighting(renderer, scene) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;

  const sky = await new RGBELoader().loadAsync('./plates/venice-sunset.hdr');
  sky.mapping = T.EquirectangularReflectionMapping;
  scene.background = sky;
  scene.backgroundIntensity = .018;
  scene.backgroundBlurriness = .072;
  // Three.js prefilters the environment with PMREM for roughness-dependent reflections.
  scene.environment = interiorProbe(sky);

  const ambience = new T.HemisphereLight('#dfbd9e', '#79513f', .10);
  const windowLight = new T.SpotLight('#afc8f8', 1.4, 7, 1.16, .94, 2);
  const fixtures = new T.Group();
  const disc = new T.CircleGeometry(1, 56).rotateX(Math.PI / 2);
  const lampSurfaces = new Map();
  scene.add(ambience, windowLight, windowLight.target, fixtures);

  return (rig) => {
    for (const child of fixtures.children) {
      if (child.isLight) child.dispose();
    }
    fixtures.clear();
    windowLight.position.fromArray(rig.window);
    windowLight.target.position.fromArray(rig.windowTarget);

    const switches = [];
    const surfaces = [];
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
          face.scale.setScalar(spec.radius);
          face.position.copy(lamp.position);
          face.position.y += .005;
          lampSurfaces.set(spec, face);
        }
        surface = lampSurfaces.get(spec);
        surface.visible = true;
        surfaces.push(surface);
        fixtures.add(surface);
      }
      switches.push(enabled => {
        lamp.intensity = enabled ? spec.intensity : 0;
        spill.intensity = enabled ? spec.intensity * .046 : 0;
        if (surface) surface.visible = enabled;
        renderer.shadowMap.needsUpdate = true;
      });
    }
    renderer.shadowMap.needsUpdate = true;
    return {switches, surfaces};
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
  if (!renderer.capabilities.isWebGL2 || !renderer.extensions.has('EXT_color_buffer_float')) {
    return {
      resize() {},
      render(scene, camera, _, overlay, cloud) {
        if (cloud < .5) renderer.render(scene, camera);
        else renderer.clear();
        drawOverlay(overlay, camera);
      },
    };
  }
  const color = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    samples: 2,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const occlusion = new T.WebGLRenderTarget(1, 1, {depthBuffer: false});
  const glare = new T.WebGLRenderTarget(1, 1, {type: T.HalfFloatType, depthBuffer: false});
  const composite = new T.WebGLRenderTarget(1, 1, {type: T.HalfFloatType, depthBuffer: false});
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
      tGlare: {value: glare.texture},
      texel: {value: new T.Vector2()},
    },
    fragmentShader: /* glsl */`
      ${viewDepth}
      uniform sampler2D tColor;
      uniform sampler2D tAO;
      uniform sampler2D tGlare;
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
        gl_FragColor = vec4(rgb + texture2D(tGlare, vUv).rgb * .12, 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const present = new T.ShaderMaterial({
    vertexShader: fullscreen,
    uniforms: {image: {value: composite.texture}, lampGlow: {value: glare.texture}, cloud: {value: 0}},
    fragmentShader: /* glsl */`
      uniform sampler2D image, lampGlow;
      uniform float cloud;
      varying vec2 vUv;
      void main() {
        vec3 room = texture2D(image, vUv).rgb;
        float vignette = 1.0-smoothstep(.12,.78,length(vUv-.5));
        vec3 field = vec3(.00072,.00093,.0018) * (.35+vignette*.65);
        field += min(vec3(.26),texture2D(lampGlow,vUv).rgb) * .022;
        gl_FragColor = vec4(mix(room,field,cloud),1.0);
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
    render(scene, camera, refresh = true, overlay, cloud = 0) {
      if (refresh || !valid) {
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
      renderer.setRenderTarget(null);
      renderer.render(post, screen);
      drawOverlay(overlay, camera);
    },
  };
}
