import {reachDistance} from './room-reach.js';
import * as T from 'three';

const count = 105;
const firstDelay = 8000;
const interval = 2800;
const duration = 2750;

export function createRoomGuide(overlay, viewport, depth, invalidate, reducedMotion) {
  const geometry = new T.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const strengths = new Float32Array(count);
  const glyphs = new Float32Array(count);
  const rotations = new Float32Array(count);
  const sizes = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    glyphs[i] = i === 0 ? 0 : i % 3 === 0 ? 1 : 2;
    sizes[i] = i === 0 ? 39 : glyphs[i] === 1 ? 9 + i % 12 : 6 + i % 10;
    rotations[i] = i * 2.39996;
  }
  geometry.setAttribute('position', new T.BufferAttribute(positions,3).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('strength', new T.BufferAttribute(strengths,1).setUsage(T.DynamicDrawUsage));
  geometry.setAttribute('glyph', new T.BufferAttribute(glyphs,1));
  geometry.setAttribute('spin', new T.BufferAttribute(rotations,1));
  geometry.setAttribute('size', new T.BufferAttribute(sizes,1));
  const material = new T.ShaderMaterial({
    uniforms: {viewport:{value:viewport}, roomDepth:{value:depth}, hasDepth:{value:!!depth}},
    transparent:true, blending:T.AdditiveBlending, depthTest:false, depthWrite:false,
    vertexShader:`
      attribute float strength,glyph,spin,size;
      uniform vec2 viewport;
      varying vec4 sprite;
      void main() {
        vec4 eye = modelViewMatrix * vec4(position,1.0);
        gl_Position = projectionMatrix * eye;
        gl_PointSize = max(1.0, size * clamp(viewport.y / 720.0, .67, 1.8) / sqrt(max(.85,-eye.z)));
        sprite = vec4(strength * smoothstep(.25,.75,-eye.z),glyph,spin,size);
      }
    `,
    fragmentShader:`
      uniform vec2 viewport;
      uniform sampler2D roomDepth;
      uniform bool hasDepth;
      varying vec4 sprite;
      void main() {
        if (sprite.x < .005) discard;
        if (hasDepth && gl_FragCoord.z > texture2D(roomDepth,gl_FragCoord.xy/viewport).x + .00011) discard;
        vec2 p = 2.0*gl_PointCoord-1.0;
        float r = length(p);
        float c = cos(sprite.z), s = sin(sprite.z);
        vec2 q = mat2(c,-s,s,c)*p;
        vec3 gold = vec3(1.0,.57,.19);
        float alpha;
        vec3 color;
        if (sprite.y < .5) {
          vec2 beam = q*vec2(.84,1.65);
          float core = exp(-19.0*dot(beam,beam));
          float halo = exp(-4.2*dot(beam,beam))*(1.0-smoothstep(.66,1.0,r));
          alpha = core*.95+halo*.44;
          color = mix(gold,vec3(1.0,.94,.68),core);
        } else if (sprite.y < 1.5) {
          float crosshair = exp(-15.0*abs(q.x)-4.0*abs(q.y))+exp(-15.0*abs(q.y)-4.0*abs(q.x));
          alpha = (.48*crosshair+.34*exp(-7.0*r*r))*(1.0-smoothstep(.7,1.0,r));
          color = mix(vec3(.58,.87,1.0),vec3(1.0,.82,.45),step(.38,fract(sprite.z*.51)));
        } else {
          q.x += .22*q.y*q.y;
          float width = .34*(1.0-smoothstep(.19,.84,abs(q.y)));
          float petal = (1.0-smoothstep(width*.70,width+.04,abs(q.x)))*(1.0-smoothstep(.68,.87,abs(q.y)));
          alpha = petal*.71+exp(-8.0*r*r)*.14;
          color = mix(vec3(1.0,.75,.55),vec3(1.0,.96,.82),step(.41,fract(sprite.z*.32)));
        }
        gl_FragColor = vec4(color, clamp(alpha*sprite.x,0.0,1.0));
      }
    `,
  });
  const light = new T.Points(geometry,material);
  light.name = 'StoryGuide';
  light.frustumCulled = false;
  light.visible = false;
  light.renderOrder = 8;
  overlay.add(light);
  const curve = new T.CubicBezierCurve3();
  const forward = new T.Vector3(), side = new T.Vector3(), direction = new T.Vector3();
  const end = new T.Vector3(), sample = new T.Vector3(), up = new T.Vector3(0,1,0);
  const lead = new T.Vector3(), rear = new T.Vector3();
  let goal, wake, due = Infinity, started;

  function defer(ms, delay) {
    due = ms+delay;
    window.clearTimeout(wake);
    wake = window.setTimeout(invalidate,delay+20);
  }

  function clear() {
    window.clearTimeout(wake);
    goal = started = undefined;
    due = Infinity;
    light.visible = false;
  }

  return {
    clear,
    get active() { return light.visible; },
    update(ms, camera, item) {
      const cameraDistance = item ? camera.position.distanceTo(item.point) : 0;
      const distantTarget = item && reachDistance(camera.position,item.point) > item.reach ? item : undefined;
      if (goal !== distantTarget) {
        const wasVisible = light.visible;
        clear();
        goal = distantTarget;
        if (goal) defer(ms,firstDelay);
        return wasVisible;
      }
      if (!goal) return false;
      if (ms >= due) {
        started = ms;
        defer(ms,interval);
      }
      if (started === undefined) return false;
      if (ms-started >= duration) {
        light.visible = false;
        started = undefined;
        return true;
      }
      const t = (ms-started)/duration;
      const envelope = T.MathUtils.smoothstep(t,0,.13)*(1-T.MathUtils.smoothstep(t,.78,1));
      camera.getWorldDirection(forward);
      side.crossVectors(forward,up).normalize();
      direction.subVectors(item.point,camera.position).normalize();
      const turn = direction.dot(side) < 0 ? -1 : 1;
      curve.v0.copy(camera.position).addScaledVector(forward,Math.min(1.45,cameraDistance*.44)).addScaledVector(side,turn*.31);
      curve.v0.y -= .25;
      end.copy(item.point);
      end.y += .08;
      curve.v1.copy(curve.v0).addScaledVector(forward,.96).addScaledVector(side,turn*Math.min(.9,cameraDistance*.22));
      curve.v2.copy(end).lerp(curve.v0,.24);
      curve.v2.y += .32;
      curve.v3.copy(end);
      const head = reducedMotion ? .83 : T.MathUtils.smoothstep(t,0,.92);
      curve.getPoint(Math.min(1,head+.006),lead).project(camera);
      curve.getPoint(Math.max(0,head-.006),rear).project(camera);
      rotations[0]=Math.atan2((rear.y-lead.y)*viewport.y,(lead.x-rear.x)*viewport.x);
      for (let i = 0; i < count; i++) {
        const lag = i/(count-1);
        const u = head-lag*(reducedMotion ? .72 : .49);
        if (u < 0) {
          strengths[i]=0;
          continue;
        }
        curve.getPoint(u,sample);
        const spread = lag * (.032+(i%9)*.013);
        const angle = rotations[i]+(reducedMotion?0:t*.55);
        sample.addScaledVector(side,Math.cos(angle)*spread).addScaledVector(up,Math.sin(angle)*spread);
        sample.toArray(positions,i*3);
        strengths[i]=envelope*(i===0 ? 1.45 : (.85-lag*.61)*(.60+(i%7)*.068));
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.strength.needsUpdate = true;
      geometry.attributes.spin.needsUpdate = true;
      light.visible = true;
      return true;
    },
  };
}
