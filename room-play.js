import * as T from 'three';

const firstJoint = 1;

export function createRoomPlay({openChapter,complete, invalidate, screens, overlay, depth, viewport}) {
  const games = new Map();
  const cast = new T.Raycaster();
  let room, lighting;
  const tasks = new Map();

  function animate(item, duration, draw, after = () => complete(item.id)) {
    tasks.set(item, {elapsed:0, duration, draw, after});
    invalidate();
  }

  function tableRun(item) {
    const p = item.object.position;
    const ray = new T.Raycaster(undefined, undefined, 0, .30);
    const down = new T.Vector3(0,-1,0);
    const origin = new T.Vector3();
    const own = new Set(item.meshes);
    const surfaces = room.blockers.filter(mesh => !own.has(mesh));
    let best = {yaw:item.object.rotation.y, distance:0};
    for (const offset of [0,.32,-.32,Math.PI,-Math.PI/2,Math.PI/2]) {
      const yaw = item.object.rotation.y+offset;
      const sin=Math.sin(yaw), cos=Math.cos(yaw);
      let distance = 0;
      for (let step=.07; step<=.61; step+=.045) {
        const supported=[-.024,0,.024].every(side=>{
          origin.set(p.x+sin*step+cos*side,p.y+.105,p.z+cos*step-sin*side);
          ray.set(origin,down);
          const floor=ray.intersectObjects(surfaces,false)[0];
          return floor && Math.abs(floor.point.y-p.y)<.012;
        });
        if (!supported) break;
        distance=Math.max(0,step-.06);
      }
      if (distance>best.distance) best={yaw,distance};
      if (distance>=.45) break;
    }
    return best;
  }

  function car(item, state) {
    if (state.running) return;
    const {key,wheels}=item.prop.userData.car;
    if ((state.turns ?? 0)<3) {
      state.turns=(state.turns??0)+1;
      const start=key.rotation.x;
      animate(item,.22,t=>{key.rotation.x=T.MathUtils.lerp(start,-state.turns*Math.PI*.8,t);},()=>{});
      return;
    }
    const route=tableRun(item);
    if (route.distance < .04) {
      state.blocked = true;
      return;
    }
    state.turns=0;
    state.blocked=false;
    state.running=true;
    const start=item.object.position.clone();
    const anchor=item.point.clone();
    const initialYaw=item.object.rotation.y;
    const keyStart=key.rotation.x;
    const delta=new T.Vector3();
    let previous=0;
    animate(item,2.6,t=>{
      const u=T.MathUtils.clamp((t-.10)/.90,0,1);
      const traveled=route.distance*(1-Math.pow(1-u,2.2))*(1-Math.exp(-u*36));
      item.object.rotation.y=T.MathUtils.lerp(initialYaw,route.yaw,T.MathUtils.smoothstep(t,0,.16));
      item.object.position.set(start.x+Math.sin(route.yaw)*traveled,start.y,start.z+Math.cos(route.yaw)*traveled);
      item.point.copy(anchor).add(item.object.position).sub(start);
      delta.set(Math.sin(route.yaw)*(traveled-previous),0,Math.cos(route.yaw)*(traveled-previous));
      item.bounds.translate(delta);
      for (const wheel of wheels) wheel.rotation.x+=(traveled-previous)/.0102;
      key.rotation.x=keyStart*(1-u);
      previous=traveled;
    },()=>{
      state.running=false;
      complete(item.id);
    });
  }

  const centers=[];
  function jointCollisions(parts, joint) {
    for (let i=0;i<parts.length;i++) {
      centers[i]??=new T.Vector3();
      centers[i].set(.0063,.0063,.0095).applyQuaternion(parts[i].quaternion).add(parts[i].position);
    }
    let collisions=0;
    for (let i=0;i<=joint;i++) {
      for (let j=Math.max(joint+1,i+2);j<parts.length;j++) {
        if (centers[j].distanceToSquared(centers[i])<.000060) collisions++;
      }
    }
    return collisions;
  }

  function ruler(item, state, segment) {
    if (tasks.has(item)) return;
    const {turns,parts,pose}=item.prop.userData.ruler;
    const joint=state.joint=T.MathUtils.clamp(segment ?? state.joint ?? firstJoint,0,turns.length-1);
    const from=turns[joint];
    const baseline=jointCollisions(parts,joint);
    let destination=from;
    for (const quarter of [1,2,3]) {
      turns[joint]=from+quarter*Math.PI/2;
      pose();
      if (jointCollisions(parts,joint)<=baseline) { destination=turns[joint]; break; }
    }
    turns[joint]=from;
    pose();
    state.blocked=from===destination;
    if (state.blocked) return;
    state.used??=new Set();
    animate(item,.36,t=>{
      turns[joint]=T.MathUtils.lerp(from,destination,t);
      pose();
      item.bounds.setFromObject(item.object).expandByScalar(.055);
    },()=>{
      state.used.add(joint);
      if (state.used.size>=3) complete(item.id);
    });
  }

  function returnFireflies(item,state) {
    const jar=new T.Group();
    const glass=new T.MeshPhysicalMaterial({color:0xd4ead8,transparent:true,opacity:.28,roughness:.19,depthWrite:false});
    const profile=[[.002,0],[.023,0],[.025,.006],[.025,.061],[.019,.069],[.019,.078]];
    jar.add(new T.Mesh(new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),20),glass));
    const rim=new T.Mesh(new T.TorusGeometry(.019,.0018,6,22),new T.MeshStandardMaterial({color:0xb59361}));
    rim.rotation.x=Math.PI/2;rim.position.y=.078;jar.add(rim);
    const grain=new T.SphereGeometry(.0023,6,6),gold=new T.MeshBasicMaterial({color:0xffdf83});
    for(let i=0;i<5;i++){
      const fly=new T.Mesh(grain,gold);
      fly.position.set(Math.cos(i*2.4)*.012,.014+i*.009,Math.sin(i*2.4)*.012);jar.add(fly);
    }
    jar.position.set(.107,0,0);item.object.add(jar);
    state.hasFireflies=true;
    stars(item,state);
  }

  function stars(item, state) {
    if (!state.projection) {
      const xyz=[];
      const origin=item.point.clone().add(new T.Vector3(0,.075,0));
      const axis=new T.Vector3(), east=new T.Vector3(), north=new T.Vector3(), center=new T.Vector3();
      const surface=room.blockers.filter(mesh=>!item.meshes.includes(mesh));
      function stamp(size, rotation) {
        east.set(1,0,0).addScaledVector(north,-north.x);
        if (east.lengthSq()<.05) east.set(0,0,1).addScaledVector(north,-north.z);
        east.normalize();
        const up=new T.Vector3().crossVectors(north,east);
        const points=Array.from({length:10},(_,j)=>{
          const a=j*Math.PI/5+rotation, r=size*(j%2?.37:1);
          return center.clone().addScaledVector(east,Math.cos(a)*r).addScaledVector(up,Math.sin(a)*r);
        });
        for (let j=0;j<10;j++) xyz.push(...center.toArray(),...points[j].toArray(),...points[(j+1)%10].toArray());
      }
      const rayCount=420;
      for (let i=0;i<rayCount;i++) {
        const yaw=i*2.39996323, height=-.11+1.10*(i+.5)/rayCount;
        const span=Math.sqrt(1-height*height);
        axis.set(Math.cos(yaw)*span,height,Math.sin(yaw)*span);
        cast.set(origin,axis);
        cast.far=5.5;
        const hit=cast.intersectObjects(surface,false)[0];
        if (hit && (hit.point.y<.53 || hit.distance<.22)) continue;
        if (hit?.face) {
          north.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
          if (north.dot(axis)>0) north.negate();
          center.copy(hit.point).addScaledVector(north,.006);
        } else {
          if (height<.20) continue;
          const distance=(2.085-origin.y)/height;
          center.copy(origin).addScaledVector(axis,distance);
          if (center.x < -4.65 || center.x > .48 || center.z < -4.30 || center.z > -.08) continue;
          north.set(0,-1,0);
        }
        const size=(i%11===0?.028:.007)+(i%4)*.002+Math.min(3.8,hit?.distance??2)*.002;
        stamp(size,yaw);
      }
      const sample=new T.Vector3(), upward=new T.Vector3(0,1,0);
      // Spread smaller stars across the bedroom ceiling as well as the lamp's outward rays.
      for (let i=0;i<180;i++) {
        const u=(i+.5)/180, v=(i*.61803398875)%1;
        sample.set(-4.54+5.03*u,1.78,-4.22+4.06*v);
        cast.set(sample,upward);
        const hit=cast.intersectObjects(surface,false)[0];
        if (!hit?.face || hit.point.y<2.02) continue;
        north.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
        if (Math.abs(north.y)<.76) continue;
        if (north.y>0) north.negate();
        center.copy(hit.point).addScaledVector(north,.007);
        stamp(i%12===0?.022:.010+i%5*.0015,i*2.39996323);
      }
      axis.set(-.28,1,.23).normalize();
      cast.set(origin,axis);
      const ceiling=cast.intersectObjects(surface,false).find(hit=>hit.point.y>1.8 && hit.distance>.75);
      if (ceiling) center.copy(ceiling.point).addScaledVector(axis,-.011);
      else center.copy(origin).addScaledVector(axis,(2.079-origin.y)/axis.y);
      const moon = new T.Shape();
      moon.moveTo(.044,.106);
      moon.bezierCurveTo(.172,.040,.098,-.124,-.021,-.112);
      moon.bezierCurveTo(-.072,-.108,-.109,-.069,-.112,-.011);
      moon.bezierCurveTo(-.037,-.070,.055,-.030,.044,.106);
      const crescent=new T.ShapeGeometry(moon,16);
      const lunarPoints=crescent.toNonIndexed();
      for (let i=0;i<lunarPoints.attributes.position.count;i++) {
        xyz.push(center.x+lunarPoints.attributes.position.getX(i),center.y,center.z+lunarPoints.attributes.position.getY(i));
      }
      lunarPoints.dispose();
      crescent.dispose();
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
      const goldLight=new T.Color('#ffe19b').multiplyScalar(2.7);
      const material=new T.MeshBasicMaterial({color:goldLight,side:T.DoubleSide});
      state.projection=new T.Mesh(geometry,material);
      state.projection.name='星空灯投影';
      // The point-cloud compositor removes solid surfaces. Keep the projected shapes at their original depth.
      const glow=new T.ShaderMaterial({
        uniforms:{roomDepth:{value:depth},viewport:{value:viewport},gold:{value:goldLight}},
        side:T.DoubleSide,depthTest:false,depthWrite:false,
        vertexShader:`
          void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
        `,
        fragmentShader:`
          uniform sampler2D roomDepth;
          uniform vec2 viewport;
          uniform vec3 gold;
          void main() {
            if (gl_FragCoord.z > texture2D(roomDepth,gl_FragCoord.xy/viewport).x + .00005) discard;
            gl_FragColor = vec4(gold,1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }
        `,
      });
      state.projectionOverlay=new T.Mesh(geometry,glow);
      overlay.add(state.projectionOverlay);
      state.bulb=new T.PointLight('#ffd48a',1.75,2.65,2);
      state.bulb.name='星空灯光源';
      state.bulb.position.copy(origin).add(new T.Vector3(0,-.026,0));
      room.group.parent.add(state.projection,state.bulb);
    }
    state.on=!state.on;
    state.projection.visible=state.on;
    state.projectionOverlay.visible=state.on;
    state.bulb.visible=state.on;
    item.prop.userData.action(state.on);
    lighting.setDimmed(state.on);
    screens.suppressLight(state.on);
    if (state.on) complete(item.id);
  }

  return {
    setRoom(next, lights) {
      room=next;
      lighting=lights;
      const state=games.get(room.items.find(item=>item.id==='nightlight'));
      if (state?.on) {
        lighting.setDimmed(true);
        screens.suppressLight(true);
        state.projection.visible=state.projectionOverlay.visible=true;
        state.bulb.visible=true;
      }
    },
    leave() {
      const state=games.get(room?.items.find(item=>item.id==='nightlight'));
      if (state?.projection) state.projection.visible=state.projectionOverlay.visible=state.bulb.visible=false;
      screens.suppressLight(false);
      for (const [item] of tasks) {
        item.move?.(0);
        const state=games.get(item);
        if (state) {
          if(item.id==='chair')state.swing=state.velocity=0;
          state.running=false;
          state.ripples?.forEach(ring=>{ring.material.opacity=0;});
        }
      }
      tasks.clear();
    },
    get active() { return tasks.size>0; },
    update(dt) {
      const changed=tasks.size>0;
      for (const [item,task] of tasks) {
        if(item.id==='chair') {
          const seat=games.get(item);
          const steps=Math.max(1,Math.ceil(dt*90)), h=dt/steps;
          for(let i=0;i<steps;i++){
            seat.velocity+=(-22*seat.swing-1.55*seat.velocity)*h;
            seat.swing+=seat.velocity*h;
          }
          item.object.rotation.x=seat.swing;
        }
        task.elapsed+=dt;
        const t=Math.min(1,task.elapsed/task.duration);
        task.draw(T.MathUtils.smoothstep(t,0,1));
        if (t===1) {
          tasks.delete(item);
          task.after();
        }
      }
      return changed;
    },
    action(item, ray, segment) {
      let state=games.get(item);
      if (!state) games.set(item,state={});
      if (item.id==='car') car(item,state);
      else if (item.id==='snake') ruler(item,state,segment);
      else if (['toy','paper','board','comics','marble','boots','flowers','computer'].includes(item.id)) {
        openChapter(item.id,done=>{if(done)complete(item.id);});
      }
      else if (item.id==='nightlight') {
        if(state.hasFireflies) stars(item,state);
        else openChapter('nightlight',done=>{if(done)returnFireflies(item,state);});
      }
      else if (item.id==='tv') screens.changeChannel(()=>complete(item.id));
      else if (item.id==='chair') {
        state.velocity=Math.min(1.05,(state.velocity??0)+.64);
        state.swing??=0;
        animate(item,5.4,()=>{},()=>{item.object.rotation.x=0;state.swing=state.velocity=0;complete(item.id);});
      } else if (tasks.has(item)) return;
      else {
        item.prop?.userData.action?.();
        complete(item.id);
      }
      invalidate();
    },
    stepJoint(item, direction) {
      if (!item || item.id!=='snake') return false;
      const state=games.get(item)??{};
      const count=item.prop.userData.ruler.turns.length;
      state.joint=((state.joint??firstJoint)+direction+count)%count;
      state.blocked=false;
      games.set(item,state);
      const parts=item.prop.userData.ruler.parts;
      if (state.accent) {
        state.accent.material.dispose();
        state.accent.material=state.material;
      }
      state.accent=parts[state.joint];
      state.material=state.accent.material;
      state.accent.material=state.material.clone();
      state.accent.material.emissive.set('#f6c36b');
      state.accent.material.emissiveIntensity=.55;
      invalidate();
      return true;
    },
    hint(item) {
      const state=games.get(item);
      if (item.id==='car') return state?.blocked?'桌沿挡住了车':state?.running?'小车行驶中':(state?.turns??0)>=3?'松手放车':'上弦 '+(state?.turns??0)+'/3';
      if (item.id==='snake') {
        const progress=Math.min(3,state?.used?.size??0);
        return '第 '+((state?.joint??firstJoint)+1)+' 节 · '+progress+'/3 · '+(state?.blocked?'换一个关节':'点色块或用 Z/X 换节');
      }
      if (item.id==='board') return '打开画板';
      if (item.id==='nightlight') return state?.on?'关灯':state?.hasFireflies?'用萤火点灯':'提着空罐去捉萤火虫';
      if (item.id==='chair') return '轻推椅背 · 再推一下可续摇';
      if (item.id==='tv') return screens.channelLabel;
      return item.action;
    },
  };
}
