import * as T from 'three';
import {finish} from './joinery.js';

// Image measurements in a 900 × 450 calibration frame. The meshes retain volume
// and their own local coordinates; these values locate the original photograph.
const F=510, cx=450, cy=200;
export const entrance=new T.Vector3(0,1.72,4.8);
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
function atDepth(x,y,d){return V((x-cx)*d/F,entrance.y+(cy-y)*d/F,entrance.z-d)}
const depthAtFloor=y=>entrance.y*F/(y-cy);
function photoPoint(p){const d=entrance.z-p.z;return [(p.x-entrance.x)*F/d+cx,cy-(p.y-entrance.y)*F/d]}
export function setLens(camera,aspect){
 camera.aspect=aspect;camera.fov=T.MathUtils.radToDeg(2*Math.atan(225/F));
 camera.updateProjectionMatrix();camera.projectionMatrix.elements[9]=(cy-225)/225;
 camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
const specification=[
 // name, photograph region, visible bounds, bottom elevation, optional fixed depth, yaw
 ['餐桌',13,[232,284,435,403],0,0,-.33],['餐椅',17,[244,288,308,420],0,0,2.78],
 ['窗边木椅',18,[230,271,276,399],0,0,-.27],['桌旁木椅',19,[392,269,449,385],0,0,-.58],
 ['书桌',10,[435,256,533,333],0,0,-.32],['书桌椅',20,[476,265,525,324],0,0,2.67],
 ['摇椅',21,[597,231,698,339],0,0,-.75],['矮柜',22,[68,288,173,400],0,0,-.40],
 ['柜子',7,[786,176,868,306],0,0,-.18],['后门',8,[718,180,770,296],0,0,-.06],
 ['竹篓',9,[741,266,776,304],0],['阁楼木梯',11,[527,147,592,324],0,0,-.26],
 ['挂历',25,[98,136,142,216],0,6.1,.40],['壁灯',26,[134,105,177,141],0,5.91,.40],
 ['吊灯',27,[469,-2,517,91],0,5.78],['盆栽',24,[68,207,123,373],0,5.16],
 ['红暖壶',23,[124,238,147,290],0,5.34],['台灯',12,[472,221,504,262],0,7.5],
 ['搪瓷杯',14,[291,278,315,298],0,4.95,-.60],['面包',15,[318,277,375,295],0,5.1],
 ['碗碟',16,[317,288,384,299],0,5.1],
 ['老电视',3,[760,82,807,121],0,8.5],['帆布书包',4,[615,125,648,177],0,7.8],
 ['足球',5,[714,136,732,153],0,7.85],['玩具卡车',6,[748,129,781,150],0,7.85]
];
// Project actual geometry, including turned legs and curved handles. An AABB
// projected from the camera would include large empty corners around the chair.
function localSamples(group){
 group.updateWorldMatrix(true,true);const inverse=group.matrixWorld.clone().invert(),result=[],v=V();
 group.traverse(m=>{if(!m.isMesh||!m.visible)return;
 const p=m.geometry.attributes.position,t=inverse.clone().multiply(m.matrixWorld);
 for(let i=0;i<p.count;i+=Math.max(1,Math.floor(p.count/400))){v.fromBufferAttribute(p,i).applyMatrix4(t);result.push(v.clone())}
 });return result;
}
function fit(o,rect,base,depth,yaw){
 const g=o.g,samples=localSamples(g),[l,t,r,b]=rect,original=g.scale.clone();
 if(yaw!==undefined)g.rotation.y=yaw;
 let d=depth||depthAtFloor(b)+.35;
 g.position.copy(atDepth((l+r)/2,(t+b)/2,d));if(!depth)g.position.y=base;
 const point=V();for(let step=0;step<16;step++){
  g.updateMatrix();let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const s of samples){const [x,y]=photoPoint(point.copy(s).applyMatrix4(g.matrix));x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
  const w=r-l,h=b-t,depthNow=entrance.z-g.position.z;
  g.position.x+=((r+l-x0-x1)/2)*depthNow/F*.86;
  if(depth)g.position.y-=((b+t-y0-y1)/2)*depthNow/F*.86;
  else g.position.z+=T.MathUtils.clamp((b-y1)*depthNow/Math.max(35,y1-cy),-.6,.6)*.76;
  let sx=T.MathUtils.clamp(w/Math.max(1,x1-x0),.65,1.5),sy=T.MathUtils.clamp(h/Math.max(1,y1-y0),.65,1.5);
  g.scale.x*=Math.pow(sx,.78);g.scale.z=g.scale.x*original.z/original.x;g.scale.y*=Math.pow(sy,.8);
 }
 g.updateWorldMatrix(true,true);
}
function configure(o,id){o.g.userData.survey=id}
export function alignRoom({scene,floor,objects,blockers}){
 const map=new Map(objects.map(o=>[o.name,o])),shell=floor.parent;
 const oldBounds=new Map(objects.map(o=>[o.name,{pos:o.g.position.clone(),scale:o.g.scale.clone()}]));
 for(const [name,id,rect,base,depth,yaw] of specification){const o=map.get(name);if(o){fit(o,rect,base,depth,yaw);configure(o,id)}}
 const hasName=n=>map.has(n);
 const deck=map.get('阁楼');deck.g.position.copy(atDepth(727,165,7.92));deck.g.scale.set(1.13,.87,1.0);configure(deck,2);
 const top=deck.g.position.y+.12*deck.g.scale.y;
 for(const [name,px,py,d,scale] of [
 ['小床',677,109,8.84,.63],['枕头',690,97,8.8,.66],['旧熊',638,109,8.78,.50],
 ['星空灯',726,110,8.24,.66],['玩偶',806,135,7.9,.74],['收音机',835,135,8.00,.7]
 ])if(hasName(name)){const o=map.get(name);o.g.position.copy(atDepth(px,py,d));o.g.position.y=top+(name==='枕头'||name==='旧熊'?.37:0);o.g.scale.multiplyScalar(scale);if(name==='小床'||name==='枕头')configure(o,2)}
 // Keep the extra interactive keepsakes supported by the same table or shelf.
 for(const [support,names] of [['餐桌',['千纸鹤','东南西北折纸','牛奶']],['书桌',['音乐盒','文具','磁性画板','漫画','魔尺']],['柜子',['座机']]]){
 const o=map.get(support),old=oldBounds.get(support);
 for(const n of names){const a=map.get(n),local=a.g.position.clone().sub(old.pos);
 a.g.position.copy(local.multiply(o.g.scale).applyQuaternion(o.g.quaternion).add(o.g.position));a.g.scale.multiplyScalar(Math.min(o.g.scale.x,o.g.scale.y)*.86)}
 }
 // Window wall runs away from the threshold. Its hole, sill, glass and sashes
 // are all placed in this local frame, so walking reveals the window recess.
 const win=map.get('旧窗与窗帘'),wg=win.g;
 const left=atDepth(206,264,5.85),right=atDepth(406,256,7.03);
 const line=right.clone().sub(left);line.y=0;
 wg.position.copy(left).lerp(right,.5);wg.rotation.y=Math.atan2(-line.z,line.x);wg.scale.set(line.length()/3.12,.72,.87);configure(win,29);
 for(const curtain of win.panels)curtain.userData.survey=28;
 wg.updateWorldMatrix(true,true);
 const plane=finish('limewash',0xb5a28e,3,2,.92),timber=finish('oak-patina',0x907d62);
 function solid(parent,x,y,z,w,h,d,material,id=0){
  const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;m.userData.survey=id;parent.add(m);return m;
 }
 // Replace the previous flat wall, beams and fixed decorative cards together.
 for(const child of [...shell.children])if(child!==floor)shell.remove(child);
 const walls=new T.Group();shell.add(walls);
 solid(walls,0,4.41,0,13,.12,11.3,finish('limewash',0xa49d8f));solid(walls,-6.45,2.1,.1,.13,4.5,11.2,plane);
 solid(walls,6.45,2.1,.1,.13,4.5,11.2,plane);solid(walls,0,2.1,5.58,13,4.5,.15,plane);
 const flank=new T.Group();flank.position.copy(wg.position);flank.rotation.y=wg.rotation.y;walls.add(flank);
 const hw=line.length()/2,wh=.72*2.8,ceil=4.35,base=wg.position.y;
 solid(flank,-hw-2.65,ceil/2-base,-.13,5.3,ceil,.19,plane);
 solid(flank,hw+.24,ceil/2-base,-.13,.48,ceil,.19,plane);
 solid(flank,0,-base/2,-.13,hw*2,base,.19,plane);
 solid(flank,0,(ceil-base+wh)/2,-.13,hw*2,ceil-base-wh,.19,plane);
 // Recesses remain visible in profile when approaching the window and the desk.
 const moulding=finish('oak-patina',0x897764,2,1,.73);
 for(const side of [-1,1]){
  solid(flank,side*(hw+.035),wh/2,.01,.075,wh+.15,.22,moulding,29);
  solid(walls,side*6.34,.11,.11,.09,.22,10.96,moulding);
 }
 solid(flank,0,-.02,.11,hw*2+.19,.095,.39,moulding,29);
 solid(flank,0,wh+.07,.045,hw*2+.26,.095,.21,moulding,29);
 solid(walls,0,.10,-5.02,12.7,.20,.10,moulding);
 for(const z of [-4.8,-2.1,1.2,4.5])solid(walls,0,4.28,z,12.8,.18,.14,moulding);
 const atEnd=flank.localToWorld(V(hw+.48,0,-.13));
 solid(walls,atEnd.x,ceil/2,(atEnd.z-5.03)/2,.14,ceil,atEnd.z+5.03,plane);
 solid(walls,0,ceil/2,-5.15,13,ceil,.16,plane);
 // Portal jambs frame the entry in world space and remain behind the visitor.
 const doorZ=2.82,depth=entrance.z-doorZ,doorL=atDepth(66,225,depth).x,doorR=atDepth(869,225,depth).x;
 solid(walls,(doorL-6.4)/2,2,doorZ,doorL+6.4,4,.19,plane,31);
 solid(walls,(doorR+6.4)/2,2,doorZ,6.4-doorR,4,.19,plane,31);
 solid(walls,doorL+.015,1.98,doorZ,.10,3.96,.28,timber,31);solid(walls,doorR-.015,1.98,doorZ,.10,3.96,.28,timber,31);
 // Posters are on the receding plaster, rather than floating ahead of it.
 for(const [file,x,y,w,h] of [['wall-print',467,173,.45,.68],['old-print',497,187,.27,.51]]){
 const m=new T.Mesh(new T.PlaneGeometry(w,h),finish(file));m.position.copy(atDepth(x,y,9.85));m.userData.survey=30;walls.add(m)}
 const background=scene.children.find(m=>m.isMesh&&m.geometry.type==='PlaneGeometry'&&m.material.map&&!m.material.transparent);
 if(background){background.material.map=new T.TextureLoader().load('./scene-assets/snow-yard.jpg');background.material.map.colorSpace=T.SRGBColorSpace;background.position.copy(wg.localToWorld(V(0,1.40,-1.55)));background.rotation.y=wg.rotation.y;background.scale.set((line.length()+4)/6.1,4.5/4.7,1);background.userData.windowFrame=wg.matrixWorld.clone().invert();background.userData.survey=29}
 // Drop obsolete baked contact cards at the old coordinates.
 for(const m of [...scene.children])if(m.isMesh&&m.material.transparent&&m.rotation.x< -1.5)scene.remove(m);
 const foot=map.get('阁楼木梯').g.position;
 const pass=wg.localToWorld(V(-.73,2.05,.02)),outside=wg.localToWorld(V(-.73,2.25,-4.4));
 blockers.length=0;for(const n of ['餐桌','餐椅','窗边木椅','桌旁木椅','书桌椅','摇椅','书桌','柜子','矮柜','书柜','电风扇','竹篓']){
 const o=map.get(n);if(o)blockers.push(new T.Box3().setFromObject(o.g).expandByScalar(.15))}
 scene.updateMatrixWorld(true);
 return {top,foot,deck:deck.g,pass,outside,doorL,doorR,doorZ,wallEnd:atEnd,wallSlope:line.z/line.x,window:wg};
}





