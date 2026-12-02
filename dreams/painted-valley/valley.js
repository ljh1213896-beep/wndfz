import * as T from 'three';
import {makePrince} from '../song-forest/landscape.js?v=storybook-prince-1';

const canvas=document.querySelector('#valley');
const hint=document.querySelector('#narration');
const follow=document.querySelector('#follow');
const collect=document.querySelector('#pinwheel');
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio,1.4));
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.15;
const scene=new T.Scene();
const nightSky=new T.Color(0x12122f),twilightSky=new T.Color(0x353052);
const nightFog=new T.Color(0x29214d),twilightFog=new T.Color(0x5c405e);
const nightLight=new T.Color(0xaba8ff),twilightLight=new T.Color(0xffb680);
const nightAmbient=new T.Color(0x8585f0),twilightAmbient=new T.Color(0xb0a0e9);
scene.background=nightSky.clone();
scene.fog=new T.FogExp2(nightFog,.026);
const ambient=new T.HemisphereLight(nightAmbient,0x503471,2.05);
scene.add(ambient);
const sun=new T.DirectionalLight(nightLight,1.65);
sun.position.set(-9,14,-5);scene.add(sun);
const fill=new T.DirectionalLight(0x778fe8,.44);
fill.position.set(4,7,9);scene.add(fill);

function seeded(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
const rand=seeded(827383);
function paint(background,lights){
  const layer=document.createElement('canvas');layer.width=layer.height=256;
  const ctx=layer.getContext('2d');ctx.fillStyle=background;ctx.fillRect(0,0,256,256);
  for(let i=0;i<3700;i++){
    ctx.fillStyle=lights[i%lights.length];
    ctx.fillRect(rand()*256,rand()*256,2+rand()*13,1+rand()*3);
  }
  const texture=new T.CanvasTexture(layer);texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;texture.anisotropy=4;
  return texture;
}
const meadow=paint('#9b96c4',['#342e751f','#c6b0e244','#7782ad40','#d9c3e42a']);
meadow.repeat.set(19,19);
const clay=paint('#a68fb6',['#54375130','#e8bcba45','#cba8b853','#7e5b982b']);
const iron=paint('#73649b',['#362e6a31','#ab8db141','#8b70a83d']);
const milky=paint('#e0b7be',['#8d698a3e','#f9dbca62','#e8a5ad59']);
const earth=paint('#ccafd3',['#71609b32','#9476a226','#ecd3d754']);
earth.repeat.set(1,15);
const plaster=new T.MeshStandardMaterial({map:milky,color:0xefdcad,roughness:.93});
const lintel=new T.MeshStandardMaterial({map:iron,color:0x715e4a,roughness:.87});
const tile=new T.MeshStandardMaterial({map:iron,color:0x5c5190,roughness:.91});
const wood=new T.MeshStandardMaterial({map:clay,color:0x76629a,roughness:.91});
const litWindow=new T.MeshStandardMaterial({color:0xffbe64,emissive:0xff9944,emissiveIntensity:.85,roughness:.9});
const amber=new T.MeshBasicMaterial({color:0xf8c66c});
function mesh(geometry,material,root=scene,x=0,y=0,z=0){
  const item=new T.Mesh(geometry,material);
  item.position.set(x,y,z);root.add(item);return item;
}

const pathX=z=>.94*Math.sin(-z*.19)+.9*Math.sin(-z*.088);
const bumps=(x,z,cx,cz,sx,sz)=>Math.exp(-((x-cx)**2/sx+(z-cz)**2/sz));
function hill(x,z){
  return .17*Math.sin(z*.16+x*.21)+.10*Math.sin(x*.65-z*.21)+.78*bumps(x,z,-4,-29,125,220)
    +3.3*bumps(x,z,-15,-39,100,350)+3.7*bumps(x,z,18,-36,130,265)
    +8.0*bumps(x,z,-37,-72,395,420)+8.4*bumps(x,z,30,-86,505,420);
}
const terrain=new T.PlaneGeometry(151,156,138,135).rotateX(-Math.PI/2).translate(0,0,-54);
const p=terrain.attributes.position,tints=[];
const leaf=new T.Color(0x4657a1),grass=new T.Color(0x8581c6);
for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i);
  p.setY(i,hill(x,z));
  leaf.clone().lerp(grass,.50+.23*Math.sin(x*.37+z*.12)+.16*Math.sin(z*.46+x*.22)).toArray(tints,tints.length);
}
terrain.setAttribute('color',new T.Float32BufferAttribute(tints,3));terrain.computeVertexNormals();
const grassFloor=mesh(terrain,new T.MeshStandardMaterial({map:meadow,vertexColors:true,roughness:1}));
const footpath=new T.PlaneGeometry(2.7,61,5,130).rotateX(-Math.PI/2).translate(0,0,-19);
const pp=footpath.attributes.position,colors=[];
for(let i=0;i<pp.count;i++){
  const x=pp.getX(i),z=pp.getZ(i),cx=pathX(z)+x*(.96+.085*Math.sin(z*.8));
  pp.setXYZ(i,cx,hill(cx,z)+.038,z);
  new T.Color(Math.abs(x)>1.25?0x7465a0:0xb1a1ca).toArray(colors,colors.length);
}
footpath.setAttribute('color',new T.Float32BufferAttribute(colors,3));footpath.computeVertexNormals();
mesh(footpath,new T.MeshStandardMaterial({map:earth,vertexColors:true,roughness:1,side:T.DoubleSide}));

function house(x,z,size,tone){
  const home=new T.Group();
  home.position.set(x,hill(x,z)-.05,z);home.scale.setScalar(size);scene.add(home);
  const wall=plaster.clone();wall.color.setHex(tone);
  mesh(new T.BoxGeometry(4.14,2.0,2.58),wall,home,0,.98,0);
  mesh(new T.BoxGeometry(4.22,.19,2.62),lintel,home,0,.14,0);
  const tileTexture=iron.clone();tileTexture.needsUpdate=true;
  const trim=tile.clone();trim.map=tileTexture;
  const roofProfile=new T.Shape();
  roofProfile.moveTo(-2.4,0);roofProfile.lineTo(0,.78);roofProfile.lineTo(2.4,0);roofProfile.closePath();
  const roof=new T.ExtrudeGeometry(roofProfile,{depth:3.03,bevelEnabled:false}).translate(0,0,-1.51);
  mesh(roof,trim,home,0,1.98,0);
  // A row of projecting eaves keeps the same dark, brushed material as the roof tiles.
  mesh(new T.BoxGeometry(4.76,.105,.13),lintel,home,0,1.985,1.551);
  for(const xx of [-2.22,-1.78,-1.34,-.9,-.46,0,.46,.9,1.34,1.78,2.22])
    mesh(new T.BoxGeometry(.08,.10,.19),tile,home,xx,1.99,1.60);
  const edgeGeo=new T.CylinderGeometry(.041,.045,3.10,6).rotateX(Math.PI/2);
  for(let i=0;i<41;i++){
    const x=-2.38+i*.119;
    mesh(edgeGeo,trim,home,x,2.01+.77*(1-Math.abs(x)/2.4),0);
  }
  const cap=mesh(new T.CylinderGeometry(.08,.08,3.18,8),lintel,home,0,2.80,0);
  cap.rotation.x=Math.PI/2;
  mesh(new T.BoxGeometry(.71,1.35,.064),wood,home,.02,.73,1.315);
  mesh(new T.BoxGeometry(.075,.69,.08),new T.MeshStandardMaterial({color:0x9c5b45}),home,-.395,1.03,1.35);
  mesh(new T.BoxGeometry(.075,.69,.08),new T.MeshStandardMaterial({color:0x9c5b45}),home,.44,1.03,1.35);
  for(const windowX of [-1.22,1.22]){
    mesh(new T.BoxGeometry(.68,.58,.062),lintel,home,windowX,1.24,1.31);
    mesh(new T.BoxGeometry(.51,.42,.064),litWindow,home,windowX,1.24,1.344);
    mesh(new T.BoxGeometry(.049,.43,.076),wood,home,windowX,1.24,1.38);
    mesh(new T.BoxGeometry(.54,.049,.076),wood,home,windowX,1.24,1.38);
    mesh(new T.BoxGeometry(.72,.075,.14),wood,home,windowX,.943,1.342);
  }
  return home;
}
house(-3.2,-34,1.19,0xf1ddb0);
house(2.9,-38.5,1.14,0xdfc39e);
house(7.2,-42.3,.83,0xf4dda9);
house(-8.1,-42,.81,0xe7d4b4);
house(-1,-49,.89,0xe2c795);

const branchMat=new T.MeshStandardMaterial({map:clay,color:0x77628e,roughness:1,flatShading:true});
const foliageMat=new T.MeshStandardMaterial({color:0xffffff,roughness:1,flatShading:true});
const tops=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),foliageMat,525);
const tuftGeometry=new T.BufferGeometry();
const blades=[];
for(let blade=0;blade<6;blade++){
  const rotation=blade*2.39996;
  const dx=Math.cos(rotation),dz=Math.sin(rotation),h=.29+(blade%4)*.133;
  const x=dx*.12,z=dz*.12,w=.038+(blade%3)*.014;
  const a=[x-w*dz,0,z+w*dx],b=[x+w*dz,0,z-w*dx];
  const c=[x+dx*.17,h*.61,z+dz*.17],tip=[x+dx*.31,h,z+dz*.31];
  blades.push(...a,...b,...c,...a,...c,...tip);
}
tuftGeometry.setAttribute('position',new T.Float32BufferAttribute(blades,3));
tuftGeometry.computeVertexNormals();
const gust={value:0};
const grassMaterial = new T.MeshStandardMaterial({color:0xffffff,roughness:1,side:T.DoubleSide});
grassMaterial.onBeforeCompile=shader=>{
  shader.uniforms.gust=gust;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\n uniform float gust;')
    .replace('#include <begin_vertex>',`#include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      transformed.x += position.y*position.y*(.33+.34*sin(gust*2.1+root.z*.63+root.x*.21));
      transformed.z += position.y*position.y*.23*cos(gust*1.7+root.x*.71);`);
};
const grassTufts=new T.InstancedMesh(tuftGeometry,grassMaterial,9800);
const flowers=new T.InstancedMesh(new T.IcosahedronGeometry(.124,0),new T.MeshStandardMaterial({roughness:1}),700);
const dummy=new T.Object3D();
const color=(colors,i)=>new T.Color(colors[i%colors.length]);
let count=0;
function plantTree(x,z,h,i){
  const y=hill(x,z),angle=rand()*6.28;
  const stem=mesh(new T.CylinderGeometry(.078,.16,h,7),branchMat,scene,x,y+h*.47,z);
  stem.rotation.z=.075*Math.sin(angle);
  for(let j=0;j<5;j++){
    const scale=.63+rand()*h*.29;
    dummy.position.set(x+(rand()-.5)*1.4,y+h*.89+rand()*1.2,z+(rand()-.5)*1.3);
    dummy.rotation.set(.2,angle+j,.23);dummy.scale.set(scale,scale*.55,scale*.82);dummy.updateMatrix();
    tops.setMatrixAt(count,dummy.matrix);
    tops.setColorAt(count++,color([0x5552a8,0x6959ac,0x4c65b2,0x5d529b,0x8566b7],i+j));
  }
}
for(const [x,z,h] of [[-3.8,0,4.7],[4.6,-4.8,5.2],[-4.8,-9,5.8],[4.8,-14,4.6]]) {
  plantTree(x,z,h,count);
}
for(let i=0;i<101;i++){
  const x=(rand()-.5)*63,z=8-rand()*104;
  if(Math.abs(x-pathX(z))<4.5 || z>-46&&z<-31&&Math.abs(x)<11)continue;
  plantTree(x,z,1.8+rand()*3.7,i);
}
let stems=0,blooms=0;
for(let i=0;i<9800;i++){
  const x=(rand()-.5)*56,z=9-rand()*68;
  if(Math.abs(x-pathX(z))<1.45 || z>-45&&z<-32&&Math.abs(x)<8&&i%3===0)continue;
  const height=.26+rand()*.67;
  dummy.position.set(x,hill(x,z),z);
  dummy.rotation.set((rand()-.5)*.33,rand()*6.28,(rand()-.5)*.28);
  dummy.scale.set(.74,height,.83);dummy.updateMatrix();
  grassTufts.setMatrixAt(stems,dummy.matrix);grassTufts.setColorAt(stems++,color([0x5466cb,0x6a63c4,0x4054a2,0x7465af],i));
  if(i%9===0&&blooms<700){
    dummy.position.y+=height*.65;
    dummy.rotation.set(0,i,0);
    dummy.scale.set(.79,.23,.71);dummy.updateMatrix();
    flowers.setMatrixAt(blooms,dummy.matrix);flowers.setColorAt(blooms++,color([0xf7ae7c,0x9db7ff,0xede0ff,0xe59cc6],i));
  }
}
for(const [object,used] of [[tops,count],[grassTufts,stems],[flowers,blooms]]){object.count=used;scene.add(object);}

function clouds(){
  const tile=document.createElement('canvas');tile.width=1024;tile.height=512;
  const ctx=tile.getContext('2d');
  const circles=[[232,312,91,38],[315,269,109,55],[431,227,102,68],[552,250,120,61],[662,279,99,48],[771,321,82,33]];
  for(const [x,y,w,h] of circles){
    const wash=ctx.createRadialGradient(x,y,10,x,y,w);
    wash.addColorStop(0,'#8474b18f');wash.addColorStop(.7,'#61538f60');wash.addColorStop(1,'#61538f00');
    ctx.fillStyle=wash;ctx.beginPath();ctx.ellipse(x,y,w,h*1.38,0,0,7);ctx.fill();
  }
  const texture=new T.CanvasTexture(tile);texture.colorSpace=T.SRGBColorSpace;
  for(const [x,y,z,scale] of [[-29,16,-74,32],[3,21,-98,47],[38,18,-69,39],[-9,27,-67,28]]){
    const card=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false,opacity:.56}));
    card.position.set(x,y,z);card.scale.set(scale,scale*.50,1);scene.add(card);
  }
}
clouds();

const starPositions=[];
for(let i=0;i<260;i++){
  const angle=rand()*Math.PI*2,height=.07+rand()*.68,radius=91;
  starPositions.push(Math.cos(angle)*radius,height*radius,Math.sin(angle)*radius-20);
}
const starGeometry=new T.BufferGeometry();
starGeometry.setAttribute('position',new T.Float32BufferAttribute(starPositions,3));
const starMaterial=new T.PointsMaterial({color:0xffe1bd,size:.23,transparent:true,opacity:.84,fog:false,depthWrite:false});
scene.add(new T.Points(starGeometry,starMaterial));

const endZ=-32,endX=pathX(endZ)+.76;
const windmill=new T.Group();
windmill.position.set(endX,hill(endX,endZ)+1.15,endZ);scene.add(windmill);
mesh(new T.CylinderGeometry(.035,.043,1.19,8),wood,windmill,0,-.59,0);
const sails=new T.Group();windmill.add(sails);
for(let i=0;i<4;i++){
  const shape=new T.Shape();shape.moveTo(0,0);shape.lineTo(.12,.40);
  shape.quadraticCurveTo(.29,.35,.27,.13);shape.closePath();
  const cloth=new T.MeshStandardMaterial({color:[0xc97152,0xe4bf70,0xd88f62,0xe1b275][i],side:T.DoubleSide,roughness:.89});
  const blade=mesh(new T.ShapeGeometry(shape),cloth,sails);
  blade.rotation.z=i*Math.PI/2;
}
mesh(new T.SphereGeometry(.065,12,8),amber,sails,0,0,.016);
const windLight=new T.PointLight(0xffad66,8,9,1.6);
windLight.position.copy(windmill.position).add(new T.Vector3(0,.45,.36));
scene.add(windLight);
const motes=Array.from({length:35},()=>({offset:rand(),side:(rand()-.5)*2.4,height:.16+rand()*.7}));
const moteGeometry=new T.BufferGeometry();
const motePositions=new T.BufferAttribute(new Float32Array(motes.length*3),3);
moteGeometry.setAttribute('position',motePositions);
const moteCloud=new T.Points(moteGeometry,new T.PointsMaterial({
  color:0xffdc94,size:.087,transparent:true,opacity:.70,depthWrite:false,
}));
moteCloud.frustumCulled=false;
scene.add(moteCloud);
const prince=makePrince();scene.add(prince.body);
const smallShade=document.createElement('canvas');smallShade.width=smallShade.height=64;
const shadeInk=smallShade.getContext('2d'),shade=shadeInk.createRadialGradient(32,32,2,32,32,31);
shade.addColorStop(0,'#3d382a8c');shade.addColorStop(1,'#3d382a00');
shadeInk.fillStyle=shade;shadeInk.fillRect(0,0,64,64);
const shadow=mesh(new T.PlaneGeometry(1.06,.8).rotateX(-Math.PI/2),new T.MeshBasicMaterial({
  map:new T.CanvasTexture(smallShade),transparent:true,depthWrite:false
}));

const camera=new T.PerspectiveCamera(51,1,.07,160);
const focus=new T.Vector3(),eye=new T.Vector3(1.4,2.5,5.7);
let azimuth=.11,pitch=.26,firstPerson=false,evening=false,autowalk=false,finished=false;
let last=performance.now(),seconds=0,pace=0,near=false;
const held=new Set(),ray=new T.Raycaster(),pointer=new T.Vector2();
const direction=new T.Vector3(),goal=new T.Vector3(),stepVector=new T.Vector3();
let hasGoal=false,pointerAnchor;
const travel=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
function hintText(){
  if(finished)return;
  hint.textContent=near?'拾起门口的纸风车，把这一阵风带回去。':'WASD 行走 · 拖动环顾 · V 切换视角 · T 切换暮色';
}
function setAuto(enabled){
  autowalk=enabled;hasGoal=false;
  follow.textContent=enabled?'停下看看':'迎风向前';
}
follow.addEventListener('click',()=>setAuto(!autowalk));
function takeWheel(){
  if(finished||!near)return;
  finished=true;setAuto(false);held.clear();
  windmill.visible=false;follow.hidden=true;collect.hidden=true;
  hint.textContent='纸风车停在手心，风还在吹。';
  if(parent!==window)parent.postMessage({chapter:'fan',type:'windmill'},location.origin);
}
collect.addEventListener('click',takeWheel);
addEventListener('keydown',event=>{
  if(travel.includes(event.code)){
    event.preventDefault();if(!finished){setAuto(false);held.add(event.code);}
  }else if(!event.repeat){
    if(event.code==='KeyV')firstPerson=!firstPerson;
    if(event.code==='KeyT')evening=!evening;
    if(event.code==='KeyE')takeWheel();
  }
});
addEventListener('keyup',event=>held.delete(event.code));
addEventListener('blur',()=>held.clear());
canvas.addEventListener('pointerdown',event=>{
  pointerAnchor=[event.clientX,event.clientY,event.clientX,event.clientY];
  if(event.pointerType!=='gesture')canvas.setPointerCapture(event.pointerId);
});
canvas.addEventListener('pointermove',event=>{
  if(!pointerAnchor)return;
  azimuth-=.005*(event.clientX-pointerAnchor[2]);
  pitch=T.MathUtils.clamp(pitch+.003*(event.clientY-pointerAnchor[3]),-.10,.85);
  pointerAnchor[2]=event.clientX;pointerAnchor[3]=event.clientY;
});
canvas.addEventListener('pointerup',event=>{
  const anchor=pointerAnchor;pointerAnchor=null;
  if(!anchor||finished||Math.hypot(event.clientX-anchor[0],event.clientY-anchor[1])>7)return;
  const rect=canvas.getBoundingClientRect();
  pointer.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
  ray.setFromCamera(pointer,camera);
  const hit=ray.intersectObject(grassFloor)[0];
  if(hit){setAuto(false);goal.copy(hit.point);hasGoal=true;}
});
canvas.addEventListener('lostpointercapture',()=>{pointerAnchor=null;});
function resize(){
  renderer.setSize(innerWidth,innerHeight,false);
  camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect<1?62:51;camera.updateProjectionMatrix();
}
resize();addEventListener('resize',resize);
let sunAmount=0;
const isHeld=(left,right)=>held.has(left)||held.has(right);
function frame(now){
  const dt=Math.min(.065,(now-last)/1000);last=now;seconds+=dt;gust.value=seconds;
  const p=prince.body.position;
  const vertical=Number(isHeld('KeyW','ArrowUp'))-Number(isHeld('KeyS','ArrowDown'));
  const lateral=Number(isHeld('KeyD','ArrowRight'))-Number(isHeld('KeyA','ArrowLeft'));
  direction.set(-Math.sin(azimuth)*vertical+Math.cos(azimuth)*lateral,0,-Math.cos(azimuth)*vertical-Math.sin(azimuth)*lateral);
  if(autowalk){
    const targetZ=Math.max(endZ,p.z-2.6);
    direction.set((targetZ===endZ?endX:pathX(targetZ))-p.x,0,targetZ-p.z);
    if(near)setAuto(false);
  }else if(hasGoal){
    direction.set(goal.x-p.x,0,goal.z-p.z);
    if(direction.lengthSq()<.048){hasGoal=false;direction.set(0,0,0);}
  }
  if(finished)direction.set(0,0,0);
  const moving=direction.lengthSq()>.001;
  if(moving){
    direction.normalize();p.addScaledVector(direction,dt*3.65);
    p.z=T.MathUtils.clamp(p.z,-33.6,6);
    p.x=T.MathUtils.clamp(p.x,pathX(p.z)-7,pathX(p.z)+7);
    const facing=Math.atan2(-direction.x,-direction.z);
    prince.body.rotation.y+=Math.atan2(Math.sin(facing-prince.body.rotation.y),Math.cos(facing-prince.body.rotation.y))*(1-Math.exp(-12*dt));
  }
  pace+=(Number(moving)-pace)*(1-Math.exp(-9*dt));
  for(let i=0;i<2;i++){
    const step=.58*pace*Math.sin(seconds*11+i*Math.PI);
    prince.legs[i].rotation.x=step;prince.arms[i].rotation.x=-step*.61;
  }
  prince.scarf.rotation.set(-.73-.3*pace+.21*Math.sin(seconds*4.1),.30+.28*Math.sin(seconds*3.5),.09);
  p.y=hill(p.x,p.z)+.022*pace*Math.abs(Math.sin(seconds*11));
  shadow.position.set(p.x-.11,hill(p.x-.11,p.z+.13)+.058,p.z+.13);
  const close=Math.hypot(p.x-endX,p.z-endZ)<1.47;
  if(close!==near){
    near=close;collect.hidden=!near;follow.hidden=near;hintText();
    if(near)setAuto(false);
  }
  sails.rotation.z=seconds*3.2+.32*Math.sin(seconds*1.3);
  sunAmount+=(Number(evening)-sunAmount)*(1-Math.exp(-2.2*dt));
  scene.background.copy(nightSky).lerp(twilightSky,sunAmount);
  scene.fog.color.copy(nightFog).lerp(twilightFog,sunAmount);
  sun.color.copy(nightLight).lerp(twilightLight,sunAmount);
  ambient.color.copy(nightAmbient).lerp(twilightAmbient,sunAmount);
  starMaterial.opacity=.84-sunAmount*.52;
  motes.forEach(({offset,side,height},index)=>{
    const z=1-33*((offset+seconds*.07)%1);
    const x=pathX(z)+side+Math.sin(seconds*1.8+index)*.32;
    motePositions.setXYZ(index,x,hill(x,z)+height,z);
  });
  motePositions.needsUpdate=true;
  const sx=Math.sin(azimuth),cz=Math.cos(azimuth);
  prince.body.visible=!firstPerson;
  shadow.visible=!firstPerson;
  if(firstPerson){
    eye.set(p.x,p.y+1.42,p.z);
    focus.set(p.x-sx*7,p.y+1.45+pitch*5,p.z-cz*7);
  }else{
    const distance=camera.aspect<1?6.6:5.8;
    stepVector.set(p.x+sx*distance,p.y+1.83+pitch*2.5,p.z+cz*distance);
    eye.lerp(stepVector,1-Math.exp(-6*dt));
    focus.set(p.x-sx*5,p.y+1.34,p.z-cz*5);
  }
  camera.position.copy(eye);camera.lookAt(focus);
  renderer.render(scene,camera);requestAnimationFrame(frame);
}
hintText();
requestAnimationFrame(frame);

