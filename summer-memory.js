import * as T from 'three';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';
import {landscape} from './summer-landscape.js';

function lanternHands(side,model,rig) {
  const sign=side==='left'?-1:1;
  const skin=new T.MeshStandardMaterial({color:0xc78e71,roughness:.63});
  model.traverse(n=>{if(n.isMesh){n.material=skin;n.frustumCulled=false;}});
  const wrist=model.getObjectByName('wrist');
  // The XR model stores joints as siblings. Bend each finger about successive joints in armature coordinates.
  for(const finger of ['pinky','ring','middle','index','thumb']){
    const names=finger==='thumb'?['thumb-metacarpal','thumb-phalanx-proximal','thumb-phalanx-distal','thumb-tip']:
      ['metacarpal','phalanx-proximal','phalanx-intermediate','phalanx-distal','tip'].map(part=>finger+'-finger-'+part);
    const chain=names.map(name=>model.getObjectByName(name));
    if(chain.some(j=>!j))continue;
    const rest=chain.map(b=>{b.updateMatrix();return b.matrix.clone();});
    let current=new T.Matrix4();
    chain.forEach((joint,i)=>{
      const relative=i===0?rest[0]:rest[i-1].clone().invert().multiply(rest[i]);
      const curl=finger==='thumb'?[.09,.22,.25,0]:[0,.38,.75,.53,0];
      current.multiply(relative).multiply(new T.Matrix4().makeRotationX(-curl[i]));
      current.decompose(joint.position,joint.quaternion,joint.scale);
    });
  }
  const anchor=new T.Vector3(sign*.069,-.047,.058),holder=new T.Group();
  holder.rotation.set(1.86,sign*.21,0,'XYZ');holder.scale.setScalar(.77);
  holder.position.copy(anchor).sub(wrist.position.clone().multiplyScalar(.77).applyQuaternion(holder.quaternion));
  holder.add(model);rig.add(holder);
  const elbow=new T.Vector3(sign*.142,-.182,.153),vec=elbow.clone().sub(anchor);
  const sleeve=new T.Mesh(new T.CylinderGeometry(.033,.040,vec.length(),24),
    new T.MeshStandardMaterial({color:0x976047,roughness:.92}));
  sleeve.position.copy(anchor).lerp(elbow,.51);sleeve.quaternion.setFromUnitVectors(new T.Vector3(0,-1,0),vec.normalize());rig.add(sleeve);
  const bandMat=new T.MeshStandardMaterial({color:0xc0b498,roughness:.93});
  for(const t of [.14,.23,.36]){const stripe=new T.Mesh(new T.CylinderGeometry(.0341,.0349,.009,24),bandMat);
    stripe.position.copy(anchor).lerp(elbow,t);stripe.quaternion.copy(sleeve.quaternion);rig.add(stripe);}
  const cuff=new T.Mesh(new T.TorusGeometry(.032,.0034,8,32),new T.MeshStandardMaterial({color:0xb69c61,roughness:.65}));
  cuff.position.copy(anchor).lerp(elbow,.06);cuff.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),vec);rig.add(cuff);
}

export async function summerField({scene,camera,status,button,listen,canvas,pick,finish,tone,canvasActive,keyLight,fillLight}){
  const loader=new GLTFLoader(),dir='./vendor/summer-field/';
  const [field,left,right]=await Promise.all([landscape(scene),loader.loadAsync(dir+'left.glb'),loader.loadAsync(dir+'right.glb')]);
  if(!canvasActive())return {step(){}};
  camera.fov=53;camera.position.set(0,1.36,5.4);camera.rotation.order='YXZ';camera.rotation.x=-.035;
  camera.updateProjectionMatrix();scene.add(camera);
  keyLight.position.set(-12,5.2,-15);keyLight.color.set(0xffcf88);fillLight.color.set(0xc7ddf4);
  const jar=new T.Group();camera.add(jar);jar.position.set(0,-.123,-.48);
  const glass=new T.MeshPhysicalMaterial({color:0xfff9df,roughness:.075,transmission:.96,thickness:.006,
    ior:1.48,envMapIntensity:1.3,clearcoat:1,clearcoatRoughness:.06});
  const profile=[[.0002,-.070],[.039,-.070],[.046,-.065],[.047,-.056],[.047,.042],[.046,.05],
    [.041,.059],[.039,.064],[.039,.074],[.0365,.074],[.0365,.064],[.043,.048],[.044,-.056],[.040,-.064],[.0002,-.064]];
  const body=new T.Mesh(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),64),glass);jar.add(body);
  const metal=new T.MeshStandardMaterial({color:0xa09b88,metalness:.76,roughness:.37});
  const lid=new T.Group();jar.add(lid);lid.position.y=.075;
  const top=new T.Mesh(new T.CylinderGeometry(.042,.042,.013,64),metal);lid.add(top);
  for(const y of [-.006,.006]){const edge=new T.Mesh(new T.TorusGeometry(.0418,.0016,6,64),metal);
    edge.position.y=y;edge.rotation.x=Math.PI/2;lid.add(edge);}
  lanternHands('left',left.scene,jar);lanternHands('right',right.scene,jar);
  const bulb=new T.PointLight(0xffd252,0,.68,2);bulb.position.y=-.016;jar.add(bulb);
  const image=document.createElement('canvas');image.width=image.height=64;
  const ctx=image.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
  for(const [p,col] of [[0,'#ffffff'],[.08,'#ffffcf'],[.19,'#f8ff9c'],[.37,'#e2f65783'],[.68,'#e9f55022'],[1,'#fcff5000']])g.addColorStop(p,col);
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  const tex=new T.CanvasTexture(image),flies=[];
  const rand=(i,k)=>T.MathUtils.euclideanModulo(Math.sin(i*67.2+k*18.7)*7437.21,1);
  for(let i=0;i<98;i++){
    const catchable=i<21, sprite=new T.Sprite(new T.SpriteMaterial({map:tex,depthWrite:false,transparent:true,blending:T.AdditiveBlending,toneMapped:false}));
    const x=(rand(i,1)-.5)*(catchable?8:38),y=.56+rand(i,2)*(catchable?1.5:1.3),z=catchable?2.7-rand(i,3)*7:-6-rand(i,3)*18;
    sprite.scale.setScalar(catchable?.119:.15);scene.add(sprite);
    flies.push({sprite,x,y,z,catchable,caught:false});
  }
  let count=0,clock=0,dusk=0,timeOfCatch=-3,returning=false,delivered=false,drag,heading=0,pitch=-.035;
  const keys=new Set(),home=new T.Vector3(9.5,1.36,-11.55),dest=new T.Vector3(),offset=new T.Vector3();
  status('点按萤火入罐 · 0 / 5 · 拖动环顾，WASD 漫步');
  function catchFly(e){
    if(count===5)return;
    const hit=pick(e,flies.filter(f=>f.catchable&&!f.caught).map(f=>f.sprite))[0];if(!hit)return;
    const fly=flies.find(f=>f.sprite===hit.object);fly.caught=true;count++;timeOfCatch=clock;tone([64,67,69,71,76][count-1]);
    status('已收进玻璃罐 · '+count+' / 5');
    if(count===5){status('把这一罐夏夜，带回亮着灯的门廊。');button('提灯回家',()=>{returning=true;});}
  }
  listen(canvas,'pointerdown',e=>{drag={x:e.clientX,y:e.clientY,yaw:heading,pitch,id:e.pointerId,moved:false};canvas.setPointerCapture(e.pointerId);});
  listen(canvas,'pointermove',e=>{if(!drag||drag.id!==e.pointerId||returning)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>4)drag.moved=true;
    if(drag.moved){heading=drag.yaw-dx*.0035;pitch=T.MathUtils.clamp(drag.pitch-dy*.003,-.98,1.12);}});
  listen(canvas,'pointerup',e=>{if(drag&&!drag.moved)catchFly(e);drag=null;});
  listen(canvas,'pointercancel',()=>{drag=null;});
  listen(window,'keydown',e=>{if(['KeyW','KeyA','KeyS','KeyD'].includes(e.code)){keys.add(e.code);e.preventDefault();}});
  listen(window,'keyup',e=>keys.delete(e.code));listen(window,'blur',()=>keys.clear());
  return {step(dt){
    clock+=dt;dusk=T.MathUtils.damp(dusk,Math.min(1,count*.155+clock*.0008),1.2,dt);
    field.step(clock,dusk);keyLight.intensity=2.35-dusk*1.85;fillLight.intensity=1.12-dusk*.58;
    if(returning){dest.copy(home).sub(camera.position);const distance=dest.length();
      heading=T.MathUtils.damp(heading,Math.atan2(-dest.x,-dest.z),2.5,dt);pitch=T.MathUtils.damp(pitch,.04,2,dt);
      if(distance>.1)camera.position.addScaledVector(dest,Math.min(1,dt*4.1/distance));
    }else{
      const x=+keys.has('KeyD')-keys.has('KeyA'),z=+keys.has('KeyS')-keys.has('KeyW');
      const stride=dt*2.5/Math.max(1,Math.hypot(x,z));
      camera.position.x=T.MathUtils.clamp(camera.position.x+stride*(x*Math.cos(heading)+z*Math.sin(heading)),-13,15);
      camera.position.z=T.MathUtils.clamp(camera.position.z+stride*(z*Math.cos(heading)-x*Math.sin(heading)),-12.3,8);
    }
    camera.rotation.set(pitch,heading,0,'YXZ');jar.rotation.z=Math.sin(clock*1.4)*.016;
    const lift=Math.sin(Math.PI*T.MathUtils.clamp((clock-timeOfCatch)/.95,0,1));lid.position.y=.075+lift*.043;lid.rotation.z=-lift*.29;
    bulb.intensity=count*.008;jar.updateWorldMatrix(true,false);
    if(count===5&&!delivered&&camera.position.distanceTo(home)<.43){delivered=true;finish('窗边的星空灯，等到了它的光。');}
    flies.forEach((fly,i)=>{const s=fly.sprite,t=clock*.73+i*2.4;
      if(fly.caught){offset.set(Math.sin(t)*.026,-.012+.035*Math.sin(1.37*t),Math.cos(t)*.025);jar.localToWorld(offset);
        s.position.lerp(offset,1-Math.exp(-dt*10));s.scale.setScalar(.017);}
      else {s.position.set(fly.x+.21*Math.sin(t),fly.y+.15*Math.cos(t*.94),fly.z+.14*Math.cos(t*1.2));
        s.material.opacity=(fly.catchable?.58:.17)+.4*(.5+.5*Math.sin(t*2));}
    });
  }};
}
