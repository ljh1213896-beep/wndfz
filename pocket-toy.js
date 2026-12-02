import * as T from 'three';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';
import {OrbitControls} from './vendor/OrbitControls.js';
import {samplePumpForce} from './vendor/water-ring/pump.js';

// The geometry and jet profile come from franky-adl's Water Ring Toss Game.
// The room uses the same shell at tabletop scale and inside the memory.
let shell;
export function loadToy() {
  shell ??= new GLTFLoader().loadAsync('./vendor/water-ring/WaterRingGame3.glb').then(async({scene})=>{
    const textures=await Promise.all(['NormalMap','RoughnessMap'].map(n=>new T.TextureLoader().loadAsync('./vendor/water-ring/'+n+'.png')));
    textures.forEach(t=>{t.flipY=false;t.anisotropy=4;});
    const palette={Body:0xd5113d,CrossBtn:0x1d6fd8,PlusBtn:0xbac400,WaterContainer:0xc5e8f5,Fixtures:0x8dbaf5};
    scene.traverse(part=>{
      if (!part.isMesh) return;
      const glass=part.name==='WaterContainer';
      part.material=new T.MeshStandardMaterial({color:palette[part.name],roughness:glass?.05:.92,metalness:glass?.48:.10,envMapIntensity:glass?.58:.28,
        normalMap:glass||part.name==='Fixtures'?null:textures[0],roughnessMap:glass||part.name==='Fixtures'?null:textures[1],
        transparent:glass,opacity:glass?.23:1,depthWrite:!glass});
    });
    scene.rotation.y=Math.PI/2;
    return scene;
  }).catch(error=>{shell=null;throw error;});
  return shell.then(model=>model.clone(true));
}

export async function waterToy({scene,camera,mesh,status,finish,button,listen,canvasActive,keyLight,fillLight,canvas,pick,signal}) {
  const toy=await loadToy();
  if(!canvasActive()) return {step(){}};
  scene.add(toy);
  scene.background=null;
  keyLight.position.set(-1.5,1,3);keyLight.color.set(0xffffff);keyLight.intensity=4.5;
  fillLight.color.set(0xffffff);fillLight.groundColor.set(0xf3ebdb);fillLight.intensity=1.35;
  camera.position.set(0,0,4);camera.fov=45;camera.lookAt(0,0,0);
  const orbit=new OrbitControls(camera,canvas);orbit.enablePan=false;orbit.enableDamping=true;orbit.minDistance=3.1;orbit.maxDistance=6;
  signal.addEventListener('abort',()=>orbit.dispose(),{once:true});
  const pegs=[-.255,.231],tips=[.642,.285],seats=[.015,.015],bottom=-.54;
  const count=16;
  const rings=Array.from({length:count},(_,i)=>{
    const ring=mesh(new T.TorusGeometry(.069,.013,10,40),[0x49cfff,0x08ac41,0xffe017,0x2f32e5][i%4],
      (i%8-3.5)*.161,bottom+.06+Math.floor(i/8)*.115,(i%3-1)*.026);
    ring.material.roughness=.38;ring.material.metalness=.08;
    ring.rotation.x=1.25;
    return {ring,vx:0,vy:0,caught:false};
  });
  const pumps={plus:0,cross:0}, counts=[0,0];
  function pulse(side){pumps[side]=1;}
  const buttons=[toy.getObjectByName('CrossBtn'),toy.getObjectByName('PlusBtn')];
  let down;
  listen(canvas,'pointerdown',e=>{down=[e.clientX,e.clientY];});
  listen(canvas,'pointerup',e=>{if(!down||Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;
    const hit=pick(e,buttons)[0];if(hit)pulse(hit.object===buttons[0]?'cross':'plus');});
  const bubbles=new Float32Array(100*3),phase=[];
  for(let i=0;i<100;i++){bubbles[i*3]=Math.sin(i*54.7)*.71;bubbles[i*3+2]=Math.cos(i*41)*.075;phase.push(i*.618%1);}
  const geom=new T.BufferGeometry();geom.setAttribute('position',new T.BufferAttribute(bubbles,3));
  const specks=new T.Points(geom,new T.PointsMaterial({color:0xecffff,size:.006,transparent:true,opacity:.55,depthWrite:false}));scene.add(specks);
  // A house-shaped foil mark takes the place of the separately sourced whale artwork.
  const sticker=document.createElement('canvas');sticker.width=256;sticker.height=160;
  const ctx=sticker.getContext('2d'),foil=ctx.createLinearGradient(20,0,220,130);
  ['#899cca','#ffe3c0','#a1d9c4','#e6b1d0'].forEach((v,i)=>foil.addColorStop(i/3,v));
  ctx.fillStyle=foil;ctx.beginPath();ctx.ellipse(128,80,103,62,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#64557b';ctx.lineWidth=5;ctx.stroke();ctx.beginPath();ctx.moveTo(88,83);ctx.lineTo(128,50);ctx.lineTo(168,83);ctx.moveTo(99,76);ctx.lineTo(99,108);ctx.lineTo(156,108);ctx.lineTo(156,76);ctx.stroke();
  const mark=new T.Mesh(new T.PlaneGeometry(.35,.21),new T.MeshBasicMaterial({map:new T.CanvasTexture(sticker),transparent:true,depthWrite:false}));
  mark.position.set(0,-.925,.17);scene.add(mark);
  button('左气泵 · A',()=>pulse('cross')); button('右气泵 · D',()=>pulse('plus'));
  listen(window,'keydown',e=>{if(!e.repeat && ['KeyA','KeyD','KeyQ','KeyE'].includes(e.code)) pulse(['KeyA','KeyQ'].includes(e.code)?'cross':'plus');});
  status('让彩环越过套针，再等它落下 · 0 / 2');
  return {step(dt){
    orbit.update();
    phase.forEach((v,i)=>{phase[i]=(v+dt*(.035+.24*(bubbles[i*3]<0?pumps.cross:pumps.plus)))%1;bubbles[i*3+1]=-.52+phase[i]*1.54;});
    geom.attributes.position.needsUpdate=true;
    if(counts[0]+counts[1]>=2)return;
    for(const {side,name} of [{side:'cross',name:'CrossBtn'},{side:'plus',name:'PlusBtn'}]){
      toy.getObjectByName(name).position.x=-.163+pumps[side]*.035;
    }
    for(const state of rings){
      if(state.caught) continue;
      const {ring}=state,p=ring.position,prev=p.y;
      const force=samplePumpForce(p,pumps,{strength:46,radius:1.12});
      state.vx=(state.vx+force.x*.47*dt)*Math.exp(-1.9*dt);
      state.vy=(state.vy+(force.y-1.25)*dt)*Math.exp(-1.65*dt);
      p.x=T.MathUtils.clamp(p.x+state.vx*dt,-.68,.68);
      p.y=T.MathUtils.clamp(p.y+state.vy*dt,bottom+.035,1);
      if(p.y>=1 || p.y<=bottom+.035) state.vy=0;
      ring.rotation.x=1.26+.20*Math.sin(p.y*6+p.x*5);
      const peg=pegs.findIndex((x,i)=>Math.hypot(p.x-x,p.z)<.064 && prev>=tips[i] && p.y<=tips[i]);
      if(peg>=0){
        state.caught=true; p.set(pegs[peg],seats[peg]+counts[peg]*.031,0); ring.rotation.x=Math.PI/2;
        counts[peg]++;const total=counts[0]+counts[1];
        status('套中了 · '+total+' / 2');
        if(total===2){finish('两枚彩环落定了。');break;}
      }
    }
    for(const side of ['plus','cross']) pumps[side]*=Math.exp(-5*dt);
  }};
}

