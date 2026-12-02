import * as T from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
export function reviewRoom(mode,scene,objects,camera,canvas,onChange){
 if(!mode)return null;
 const bar=document.createElement('div');bar.id='review';
 const select=document.createElement('select');select.setAttribute('aria-label','选择模型');
 for(const name of ['房间结构','组合场景',...objects.map(o=>o.name)])select.add(new Option(name,name));
 bar.append(select);document.querySelector('main').append(bar);
 const orbit=new OrbitControls(camera,canvas);orbit.enablePan=false;
 const fill=new T.HemisphereLight(0xfff2dc,0x99918b,1.45);scene.add(fill);
 const original=new Map(scene.children.map(n=>[n,n.visible]));
 const shell=new Set(['旧窗与窗帘','阁楼','阁楼木梯','吊灯','壁灯','台灯']);
 let target=null;
 function show(name){
  onChange();select.value=name;target=objects.find(o=>o.name===name);
  for(const [n,visible] of original){const o=n.userData.owner;
   n.visible=target?(n===target.g||n.isLight===true):(visible&&(!o||name==='组合场景'||shell.has(o.name)))}
  fill.visible=!!target;
  orbit.enabled=!!target;
  if(target){
   const b=new T.Box3().setFromObject(target.g),r=b.getSize(new T.Vector3()).length()/2;
   orbit.target.copy(b.getCenter(new T.Vector3()));camera.position.copy(orbit.target).addScaledVector(new T.Vector3(.63,.32,1).normalize(),r*2.8);
   orbit.minDistance=Math.max(.05,r*.35);orbit.maxDistance=r*7;orbit.update();
  }
 }
 select.onchange=()=>show(select.value);show(mode==='models'?objects[0].name:mode==='shell'?'房间结构':'组合场景');
 return {get target(){return target},update(){if(target)orbit.update()}};
}


