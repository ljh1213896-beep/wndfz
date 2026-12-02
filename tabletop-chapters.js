import * as T from 'three';
import {buildReferenceProp} from './reference-props.js?v=snow-route-2';

async function photo(file) {
  const texture=await new T.TextureLoader().loadAsync('./plates/'+file);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

async function tabletop(ctx) {
  const {scene,camera,mesh,keyLight,fillLight}=ctx;
  const loader=new T.TextureLoader();
  const [wood,grain]=await Promise.all(['diffuse','nor_gl'].map(name=>loader.loadAsync('./vendor/summer-field/wood_planks_grey-'+name+'.jpg')));
  wood.colorSpace=T.SRGBColorSpace;
  for(const texture of [wood,grain]){
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.repeat.set(3,2);
    texture.anisotropy=4;
  }
  const table=mesh(new T.BoxGeometry(20,.24,14),0xf1c99c,0,-.16,0);
  table.material.map=wood;
  table.material.normalMap=grain;
  table.material.normalScale.set(.24,.24);
  table.material.roughness=.75;
  scene.background=new T.Color(0x594a40);
  keyLight.position.set(-2,4,-1);
  keyLight.intensity=2.8;
  fillLight.intensity=1.1;
  camera.position.set(0,3.85,2.8);
  camera.lookAt(0,.08,0);
  return table.position.y+table.geometry.parameters.height/2;
}

let physics;
function loadPhysics(){
  if(!physics) physics=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='./vendor/matter/matter.min.js';
    script.onload=()=>resolve(window.Matter);
    script.onerror=()=>{physics=null;script.remove();reject(new Error('Matter.js could not be loaded'));};
    document.head.append(script);
  });
  return physics;
}

export async function marbleTray(ctx){
  const {scene,canvas,listen,status,finish,button,signal}=ctx;
  const [M,tableTop]=await Promise.all([loadPhysics(),tabletop(ctx)]);
  if(signal.aborted)return;
  const engine=M.Engine.create({positionIterations:10, velocityIterations:6});
  engine.gravity.x=engine.gravity.y=0;
  const tray=new T.Group();
  scene.add(tray);
  const mount=(object)=>{tray.add(object);return object;};
  const wood=scene.children.find(object=>object.isMesh)?.material;
  const boardWidth=3.6, boardDepth=2.54, surface=.14;
  const baseWidth=3.95, baseDepth=2.89, baseHeight=.21, baseY=-.035;
  const baseBottom=baseY-baseHeight/2;
  const clearance=.012;
  tray.position.y=tableTop+clearance-baseBottom;
  const start={x:-1.29,z:.57}, goal={x:1.22,z:-.60};
  const holes=[{x:-.93,z:-.69,r:.155},{x:.96,z:.71,r:.154}];

  const boardMaterial=new T.MeshStandardMaterial({color:'#c98b55',map:wood?.map,normalMap:wood?.normalMap,
    normalScale:new T.Vector2(.14,.14),roughness:.62});
  const frameMaterial=new T.MeshStandardMaterial({color:'#653f2a',map:wood?.map,normalMap:wood?.normalMap,
    normalScale:new T.Vector2(.24,.24),roughness:.52});
  const brass=new T.MeshStandardMaterial({color:'#dcaa5b',metalness:.67,roughness:.34});
  function piece(geo,material,x,y,z){
    const object=new T.Mesh(geo,material);object.position.set(x,y,z);return mount(object);
  }
  piece(new T.BoxGeometry(baseWidth,baseHeight,baseDepth),frameMaterial,0,baseY,0);
  for(const end of [-1,1]){
    piece(new T.BoxGeometry(3.85,.025,.075),brass,0,.075,end*1.34);
    piece(new T.BoxGeometry(.075,.025,2.62),brass,end*1.89,.075,0);
  }
  const shape=new T.Shape();
  const halfW=boardWidth/2,halfD=boardDepth/2;
  shape.moveTo(-halfW,-halfD);shape.lineTo(halfW,-halfD);shape.lineTo(halfW,halfD);shape.lineTo(-halfW,halfD);shape.closePath();
  holes.forEach(({x,z,r})=>{
    const hole=new T.Path();
    hole.absarc(x,-z,r,0,Math.PI*2,true);
    shape.holes.push(hole);
    const well=new T.MeshStandardMaterial({color:'#392015',side:T.BackSide,roughness:.96});
    piece(new T.CylinderGeometry(r,r,.09,40,1,true),well,x,surface-.045,z);
    piece(new T.CircleGeometry(r,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:'#352016'}),x,surface-.09,z);
    piece(new T.RingGeometry(r-.002,r+.012,40).rotateX(-Math.PI/2),frameMaterial,x,surface+.001,z);
  });
  const board=new T.ShapeGeometry(shape,36);
  const uv=board.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/boardWidth+.5,uv.getY(i)/boardDepth+.5);
  piece(board.rotateX(-Math.PI/2),boardMaterial,0,surface,0);

  const unit=100;
  function rail(x,z,w,d,height=.118){
    const body=M.Bodies.rectangle(x*unit,z*unit,w*unit,d*unit,{isStatic:true,restitution:.22});
    M.Composite.add(engine.world,body);
    piece(new T.BoxGeometry(w,height,d),frameMaterial,x,surface+height/2,z);
    piece(new T.BoxGeometry(w*.91,.012,d*.91),boardMaterial,x,surface+height,z);
  }
  rail(0,-1.28,3.82,.12);rail(0,1.28,3.82,.12);
  rail(-1.81,0,.12,2.51);rail(1.81,0,.12,2.51);
  rail(-.40,-.89,.107,.58,.103);rail(.38,.87,.107,.59,.103);
  for (const x of [-1.84,1.84]) for (const z of [-1.28,1.28]) {
    piece(new T.CylinderGeometry(.033,.033,.013,14),brass,x,.265,z);
  }

  const ivory=new T.MeshStandardMaterial({color:'#efcd8a',roughness:.72});
  const padding=new T.MeshStandardMaterial({color:'#587b62',roughness:.84});
  piece(new T.CircleGeometry(.224,56).rotateX(-Math.PI/2),padding,goal.x,surface+.002,goal.z);
  piece(new T.RingGeometry(.201,.231,56).rotateX(-Math.PI/2),brass,goal.x,surface+.006,goal.z);
  piece(new T.RingGeometry(.145,.159,44).rotateX(-Math.PI/2),ivory,start.x,surface+.004,start.z);
  const route=new T.CatmullRomCurve3([start,{x:-.67,z:.25},{x:.08,z:.03},{x:.65,z:-.30},goal]
    .map(p=>new T.Vector3(p.x,surface+.002,p.z)));
  const inlay=new T.CircleGeometry(.013,10).rotateX(-Math.PI/2);
  route.getSpacedPoints(30).slice(2,-3).forEach(p=>piece(inlay,ivory,p.x,p.y,p.z));

  ctx.keyLight.color.set('#ffe3bd');ctx.keyLight.position.set(-2.9,4.7,2.2);ctx.keyLight.intensity=3.3;
  ctx.fillLight.intensity=.75;
  const rim=new T.DirectionalLight('#c7dcff',1.25);rim.position.set(2,4,-3);scene.add(rim);
  ctx.camera.position.set(.18,4.12,2.58);ctx.camera.lookAt(0,.27,-.02);
  scene.background.set('#42322e');

  const radius=.092;
  const stepTime=1/120;
  const maxSpeed=8;
  // Keep the sphere inside the inner faces, even if a rail contact is missed.
  const boundX=(1.81-.06-radius)*unit;
  const boundZ=(1.28-.06-radius)*unit;
  const ball=M.Bodies.circle(start.x*unit,start.z*unit,radius*unit,{frictionAir:.065,restitution:.32});
  M.Composite.add(engine.world,ball);
  const pivot=new T.Group();tray.add(pivot);
  const bead=buildReferenceProp('marble');
  bead.scale.setScalar(radius/.011);bead.position.y=-radius;
  bead.traverse(part=>{
    if(!part.material?.transmission)return;
    part.material=part.material.clone();
    part.material.thickness=.175;
    part.material.attenuationDistance=.29;
    part.material.roughness=.037;
    part.material.envMapIntensity=1.5;
  });
  pivot.add(bead);
  const shadowTexture=document.createElement('canvas');
  shadowTexture.width=shadowTexture.height=64;
  const ink=shadowTexture.getContext('2d');
  const edge=ink.createRadialGradient(32,32,4,32,32,30);
  edge.addColorStop(0,'#302012b0');edge.addColorStop(1,'#30201200');
  ink.fillStyle=edge;ink.fillRect(0,0,64,64);
  const shadowMap=new T.CanvasTexture(shadowTexture);
  const contact=piece(new T.PlaneGeometry(.34,.29).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}),0,surface+.003,0);

  const aim=new T.Vector2(), tilt=new T.Vector2(), keys=new Set();
  const directions={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',
    ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right'};
  let pointer=null,originX=0,originY=0,clock=0,drop,settled=0,done=false;
  const instruction='拖动木盘或用方向键，把蓝玻璃珠送进黄铜圆环。';
  status(instruction);
  function reset(){
    if(done)return;
    M.Body.setPosition(ball,{x:start.x*unit,y:start.z*unit});
    M.Body.setVelocity(ball,{x:0,y:0});
    pivot.rotation.set(0,0,0);drop=null;settled=clock=0;
    aim.set(0,0);tilt.set(0,0);
    status(instruction);
  }
  button('重新开始',reset);
  listen(canvas,'pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    pointer=event.pointerId;originX=event.clientX;originY=event.clientY;
    if(event.pointerType!=='gesture')canvas.setPointerCapture(pointer);
  });
  listen(canvas,'pointermove',event=>{
    if(event.pointerId!==pointer)return;
    const range=Math.max(47,canvas.clientWidth*.115);
    aim.set((event.clientX-originX)/range,(event.clientY-originY)/range).clampLength(0,1);
  });
  const release=()=>{pointer=null;aim.set(0,0);};
  listen(canvas,'lostpointercapture',release);
  listen(window,'blur',()=>{keys.clear();release();});
  for(const type of ['keydown','keyup'])listen(window,type,event=>{
    if(type==='keydown'&&event.code==='KeyR'&&!event.repeat)reset();
    if(!directions[event.code])return;
    event.preventDefault();
    if(type==='keydown')keys.add(event.code);else keys.delete(event.code);
  });
  const pressed=(name)=>[...keys].some(key=>directions[key]===name);
  const roll=new T.Vector3(),axis=new T.Vector3(),turn=new T.Quaternion();
  const trayRotation=new T.Matrix4();

  function tiltTray() {
    tray.rotation.z=-tilt.x*.176;
    tray.rotation.x=tilt.y*.176;
    // Keep the lowest corner of the rotating base just above the tabletop.
    const matrix=trayRotation.makeRotationFromEuler(tray.rotation).elements;
    const lowest=baseBottom*matrix[5]-baseWidth*.5*Math.abs(matrix[1])-baseDepth*.5*Math.abs(matrix[9]);
    tray.position.y=tableTop+clearance-lowest;
  }

  function stepBall(){
    const speed=M.Body.getSpeed(ball);
    if(speed>maxSpeed)M.Body.setSpeed(ball,maxSpeed);
    M.Engine.update(engine,stepTime*1000);
    const {x,y}=ball.position;
    const boundedX=T.MathUtils.clamp(x,-boundX,boundX),boundedY=T.MathUtils.clamp(y,-boundZ,boundZ);
    if(x!==boundedX || y!==boundedY){
      const velocity=M.Body.getVelocity(ball);
      M.Body.setPosition(ball,{x:boundedX,y:boundedY});
      M.Body.setVelocity(ball,{
        x:(x-boundedX)*velocity.x>0 ? -velocity.x*.32 : velocity.x,
        y:(y-boundedY)*velocity.y>0 ? -velocity.y*.32 : velocity.y,
      });
    }
    const px=ball.position.x/unit,pz=ball.position.y/unit;
    const hole=holes.find(hole=>Math.hypot(px-hole.x,pz-hole.z)<hole.r-.036);
    if(hole){
      drop={hole,x:px,z:pz,time:0};
      clock=0;
      status('掉进小洞了，弹珠会回到起点。');
      return;
    }
    settled=Math.hypot(px-goal.x,pz-goal.z)<.215 ? settled+stepTime : 0;
    if(settled>.10){done=true;finish('蓝玻璃珠滚进了黄铜圆环。');}
  }

  signal.addEventListener('abort',()=>{
    M.Engine.clear(engine);
    shadowMap.dispose();
    scene.traverse(object=>{if(object.isMesh)object.geometry.dispose();});
  },{once:true});

  return {step(dt){
    dt=Math.min(dt,.075);
    const tx=T.MathUtils.clamp(aim.x+Number(pressed('right'))-Number(pressed('left')),-1,1);
    const tz=T.MathUtils.clamp(aim.y+Number(pressed('down'))-Number(pressed('up')),-1,1);
    tilt.x=T.MathUtils.damp(tilt.x,done||drop?0:tx,8.8,dt);
    tilt.y=T.MathUtils.damp(tilt.y,done||drop?0:tz,8.8,dt);
    tiltTray();
    engine.gravity.x=tilt.x*.43;engine.gravity.y=tilt.y*.43;
    let x=ball.position.x/unit,z=ball.position.y/unit;
    if(drop){
      drop.time+=dt;
      if(drop.time>.56)reset();
    }else if(!done){
      const prevX=x,prevZ=z;
      clock+=dt;
      while(clock>=stepTime && !drop && !done){
        clock-=stepTime;
        stepBall();
      }
      x=ball.position.x/unit;z=ball.position.y/unit;
      roll.set(x-prevX,0,z-prevZ);
      const travel=roll.length();
      if(travel>1e-6){
        axis.set(roll.z,0,-roll.x).normalize();
        pivot.quaternion.premultiply(turn.setFromAxisAngle(axis,travel/radius));
      }
    }
    const fall=drop ? Math.max(0,drop.time-.12) : 0;
    const center=drop ? Math.min(1,drop.time/.12) : 0;
    const displayX=drop ? T.MathUtils.lerp(drop.x,drop.hole.x,center) : ball.position.x/unit;
    const displayZ=drop ? T.MathUtils.lerp(drop.z,drop.hole.z,center) : ball.position.y/unit;
    pivot.position.set(displayX,surface+radius-fall*.47,displayZ);
    pivot.scale.setScalar(Math.max(.12,1-fall*1.8));
    contact.visible=!drop;
    contact.position.set(pivot.position.x+.02,surface+.003,pivot.position.z-.025);
  }};
}

export async function flowerWindow(ctx){
  const {scene,camera,canvas,listen,status,finish,keyLight,mesh,pick}=ctx;
  await tabletop(ctx);
  const pot=buildReferenceProp('flowers');
  pot.scale.setScalar(8.2);scene.add(pot);
  const view=mesh(new T.PlaneGeometry(9,5),0xffffff,0,1.8,-1.6);
  view.material=new T.MeshBasicMaterial({map:await photo('window-view.jpg'),color:0xe1c9af});
  for(const x of [-2.0,1.4])mesh(new T.BoxGeometry(.07,4,.12),0xdac8a7,x,1.55,-1.5);
  mesh(new T.BoxGeometry(8,.07,.12),0xe2d4c0,0,2.35,-1.5);
  camera.position.set(.22,1.75,3.25);camera.lookAt(0,1.0,0);
  keyLight.position.set(-2,3,-.6);
  const water=[];
  const geo=new T.SphereGeometry(.021,8,6);
  const mat=new T.MeshPhysicalMaterial({color:0xc1dce0,metalness:.12,roughness:.12,clearcoat:1});
  for(let i=0;i<22;i++){const d=new T.Mesh(geo,mat);d.visible=false;scene.add(d);water.push(d);}
  const amber=new T.Color(0xffe0a2), evening=new T.Color(0xdba99a);
  let angle=0,startX=null,lastX=0,ready=false,pour=-1;
  status('拖动花盆，让背阴的一面也朝向阳光');
  function rotate(delta){
    if(ready)return;
    angle+=delta;pot.rotation.y=angle;
    if(Math.abs(angle)>1.25){ready=true;status('轻点花盆，把水浇在根部');}
  }
  function pourWater(){if(ready && pour<0)pour=0;}
  listen(canvas,'pointerdown',e=>{startX=lastX=e.clientX;if(e.pointerType!=='gesture')canvas.setPointerCapture(e.pointerId);});
  listen(canvas,'pointermove',e=>{if(startX!==null){rotate((e.clientX-lastX)*.013);lastX=e.clientX;}});
  listen(canvas,'pointerup',e=>{
    if(startX!==null && Math.abs(e.clientX-startX)<6 && pick(e,potMeshes).length)pourWater();
    startX=null;
  });
  listen(canvas,'lostpointercapture',()=>{startX=null;});
  const potMeshes=[];pot.traverse(o=>{if(o.isMesh)potMeshes.push(o);});
  listen(window,'keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();rotate(e.key==='ArrowRight'?.19:-.19);}if(e.key==='Enter')pourWater();});
  return {step(dt){
    if(pour<0 || pour>2.7)return;
    pour+=dt;
    water.forEach((d,i)=>{
      const t=pour*1.55-i*.055;d.visible=t>=0 && t<1;
      if(d.visible)d.position.set(.75*(1-t)+Math.sin(i*3)*.05,1.85-t*t*1.07,.16+Math.cos(i)*.08);
    });
    keyLight.color.copy(amber).lerp(evening,Math.min(1,pour/2.7));
    pot.rotation.z=.009*Math.sin(pour*9)*Math.exp(-pour*.9);
    if(pour>=2.7)finish('傍晚，窗台上的土还带着水汽。');
  }};
}
