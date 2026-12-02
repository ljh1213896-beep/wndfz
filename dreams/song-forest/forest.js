import {THREE as T,mountForest,buildForest,makePrince,meetings,clearing,trail} from './render/forest-visuals-2.js';

const canvas=document.querySelector('#world');
const narration=document.querySelector('#narration');
const score=document.querySelector('#score');
const interact=document.querySelector('#interact');
const melody=document.querySelector('#melody');
const listen=document.querySelector('#listen');
const buttons=[...document.querySelectorAll('[data-key]')];

const scene=new T.Group();
const {crown,altar}=buildForest(scene);
const prince=makePrince();scene.add(prince.body);
prince.body.position.set(0,0,2.7);
prince.body.rotation.y=Math.PI*.80;
const camera=new T.PerspectiveCamera(45,1,.1,200);
const eye=new T.Vector3(0,11.4,17.3),look=new T.Vector3(0,.5,2.2);
const nextEye=new T.Vector3(),nextLook=new T.Vector3();
const hasMotion=!matchMedia('(prefers-reduced-motion: reduce)').matches;
const aim=new T.Vector2(),ray=new T.Raycaster(),held=new Set();
const routePoints=trail.getSpacedPoints(160);
const floor=new T.Plane(new T.Vector3(0,1,0),0);
const stones=[],flashTimes=[];
let ready=false;
function prepareStones(geometries,makeMaterial) {
  geometries.forEach((geometry,i)=>{
    geometry.computeBoundingBox();
    const scale=.97/geometry.boundingBox.getSize(new T.Vector3()).length();
    const tone=new T.Color(getComputedStyle(buttons[i]).getPropertyValue('--accent').trim());
    const material=makeMaterial();
    const stone=new T.Mesh(geometry,material);
    stone.visible=false;
    stone.userData.baseScale=scale;
    stone.userData.tone=tone;
    scene.add(stone);
    stones.push(stone);
  });
}
let goal=null,walking=0,index=0,cursor=0,mode='walk',finished=false,playId=0,pressNumber=0;
const story={index,mode,finished,target:meetings[0],activeNote:null,lastPress:null,pointer:-1};
let audio;
const scale=[60,62,64,67];
const pitch=(key,stage=index)=>440*2**((scale[key]+stage*2-69)/12);
function wakeAudio(){
  try{
    audio??=new AudioContext();
    if(audio.state==='suspended')audio.resume().catch(()=>{});
  }catch{}
}
function chime(key,stage=index){
  if(!audio)return;
  const when=audio.currentTime;
  for(const [multiple,volume,length] of [[1,.11,.54],[2.01,.024,.28],[3.99,.008,.18]]){
    const wave=audio.createOscillator(),gain=audio.createGain();
    wave.type='sine';wave.frequency.value=pitch(key,stage)*multiple;
    gain.gain.setValueAtTime(.0001,when);
    gain.gain.exponentialRampToValueAtTime(volume,when+.017);
    gain.gain.exponentialRampToValueAtTime(.0001,when+length);
    wave.connect(gain).connect(audio.destination);wave.start(when);wave.stop(when+length+.012);
  }
}
function lightKey(key){
  chime(key);
  flashTimes[key]=performance.now()+360;
  story.pointer=key;
  const button=buttons[key];
  button.classList.add('sounding');
  clearTimeout(button.flash);
  button.flash=setTimeout(()=>button.classList.remove('sounding'),310);
}
function say(text){if(narration.textContent!==text)narration.textContent=text;}
function placeToVisit(){return meetings[index]??clearing;}
function distanceToMeeting(){
  const p=prince.body.position,next=placeToVisit();
  return Math.hypot(p.x-next.x,p.z-next.z);
}
function refreshExploring(){
  score.textContent='旋律 '+index+' / '+meetings.length;
  const nearby=distanceToMeeting()<1.75;
  interact.hidden=!nearby;
  interact.textContent=index<meetings.length?'和'+meetings[index].name+'交谈':'拾起王冠';
  if(index===meetings.length)say(nearby?'拾起王冠，把这首歌带回家。':'沿小路走到尽头，去看那顶王冠。');
  else say(nearby?'按 E 或点击交谈，听一听'+meetings[index].name+'的旋律。':
    '跟随白色箭头寻找'+meetings[index].name+' · WASD 移动，也可点击地面');
}
const rest=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
async function perform(){
  if(mode==='playback'||finished)return;
  wakeAudio();
  const revision=++playId;
  const verse=meetings[index];
  mode='playback';cursor=0;
  story.pointer=-1;
  say(verse.line);
  buttons.forEach(btn=>{btn.disabled=true;});
  listen.disabled=true;
  await rest(850);
  for(const key of verse.notes){
    if(revision!==playId)return;
    story.activeNote=key;
    lightKey(key);
    await rest(365);
    if(revision!==playId)return;
    story.activeNote=null;
    await rest(115);
  }
  if(revision!==playId)return;
  mode='input';
  buttons.forEach(btn=>{btn.disabled=false;});
  listen.disabled=false;
  say('轮到你了 · 依次按下听到的音（0 / '+verse.notes.length+'）');
}
function note(key){
  if(mode!=='input')return;
  wakeAudio();lightKey(key);
  const verse=meetings[index];
  const correct=verse.notes[cursor]===key;
  story.lastPress={actor:index,correct,nonce:++pressNumber};
  if(!correct){
    cursor=0;
    say('这一次从第一个音开始。也可以再听一遍。');
    return;
  }
  cursor++;
  if(cursor<verse.notes.length){
    say('轮到你了 · 按照刚才的顺序（'+cursor+' / '+verse.notes.length+'）');
    return;
  }
  index++;
  mode='walk';melody.hidden=true;
  refreshExploring();
}
async function approachOrSpeak(){
  wakeAudio();
  if(!ready||finished||mode!=='walk')return;
  if(distanceToMeeting()>=1.75){
    const next=placeToVisit();
    goal=new T.Vector3(next.x,0,next.z+.55);
    return;
  }
  if(index<meetings.length){
    goal=null;held.clear();interact.hidden=true;melody.hidden=false;
    perform();return;
  }
  finished=true;goal=null;held.clear();crown.visible=false;interact.hidden=true;
  say('你拾起了王冠。');
  for(const key of [0,1,2,3]){
    chime(key,1);
    await rest(150);
  }
  if(parent!==window)parent.postMessage({chapter:'music',type:'crown'},location.origin);
  else say('王冠已经拾起。你可以沿来时的路离开森林。');
}
interact.addEventListener('click',approachOrSpeak);
listen.addEventListener('click',perform);
buttons.forEach((button,key)=>button.addEventListener('click',()=>note(key)));
const travelKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight']);
addEventListener('keydown',e=>{
  if(/^Digit[1-4]$/.test(e.code)&&!e.repeat){note(Number(e.code.at(-1))-1);return;}
  if(e.code==='KeyE'&&!e.repeat){e.preventDefault();approachOrSpeak();return;}
  if(travelKeys.has(e.code)){
    e.preventDefault();
    if(mode==='walk'&&!finished){held.add(e.code);goal=null;}
  }
});
addEventListener('keyup',e=>held.delete(e.code));
addEventListener('blur',()=>held.clear());
addEventListener('pagehide',()=>{playId++;audio?.close().catch(()=>{});},{once:true});
const interactRay=new T.Sphere(new T.Vector3(),.61);
const projected=new T.Vector3();
function stoneAt(event){
  const rect=canvas.getBoundingClientRect();
  aim.set((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2);
  ray.setFromCamera(aim,camera);
  return ray.intersectObjects(stones,false).find(({object})=>object.visible)?.object;
}
canvas.addEventListener('pointermove',event=>{
  if(mode!=='input')return;
  const stone=stoneAt(event);
  if(stone)story.pointer=stones.indexOf(stone);
});
canvas.addEventListener('pointerup',event=>{
  wakeAudio();
  if(!ready||finished||event.button!==0)return;
  const hit=stoneAt(event);
  if (mode==='input') {
    if (hit) note(stones.indexOf(hit));
    return;
  }
  if (mode!=='walk') return;
  const next=placeToVisit();
  interactRay.center.set(next.x,index===meetings.length?.98:1.13,next.z);
  if(ray.ray.intersectSphere(interactRay,projected)){
    approachOrSpeak();return;
  }
  if(ray.ray.intersectPlane(floor,projected))goal=projected.clone();
});
const move=new T.Vector3();
function movement(dt,time){
  const p=prince.body.position;
  move.set(0,0,0);
  if(mode==='walk'&&!finished){
    const right=held.has('KeyD')||held.has('ArrowRight'),left=held.has('KeyA')||held.has('ArrowLeft');
    const down=held.has('KeyS')||held.has('ArrowDown'),up=held.has('KeyW')||held.has('ArrowUp');
    move.set(Number(right)-Number(left),0,Number(down)-Number(up));
    if(goal){
      move.subVectors(goal,p);move.y=0;
      if(move.lengthSq()<.023){goal=null;move.set(0,0,0);}
    }
  }
  let pace=0;
  if(move.lengthSq()>1e-6){
    move.normalize();
    const desired=Math.atan2(-move.x,-move.z);
    const turn=Math.atan2(Math.sin(desired-prince.body.rotation.y),Math.cos(desired-prince.body.rotation.y));
    prince.body.rotation.y+=turn*(1-Math.exp(-14*dt));
    p.addScaledVector(move,3.85*dt);
    p.x=T.MathUtils.clamp(p.x,-8,8);
    // Give each conversation its own glade before the next section of path opens.
    p.z=T.MathUtils.clamp(p.z,placeToVisit().z-3.0,5.2);
    const nearest=routePoints.reduce((best,q)=>q.distanceToSquared(p)<best.distanceToSquared(p)?q:best,routePoints[0]);
    if(p.distanceToSquared(nearest)>19.36)p.sub(nearest).setLength(4.4).add(nearest);
    pace=1;
  }
  walking+=(pace-walking)*(1-Math.exp(-10*dt));
  for(let i=0;i<2;i++){
    const swing=Math.sin(time*10.6+i*Math.PI)*.57*walking;
    prince.legs[i].rotation.x=swing;
    prince.arms[i].rotation.x=-swing*.57;
  }
  prince.scarf.rotation.x=-.48-.37*walking+.09*Math.sin(time*2.6);
  prince.scarf.rotation.y=.27+.18*Math.sin(time*2.9);
  p.y=hasMotion?.028*Math.abs(Math.sin(time*10.6))*walking:0;
}
let interfaceTime=0;
function draw(dt,time){
  const now=performance.now();
  if (!ready) {
    ready=true;
    refreshExploring();
  }
  movement(dt,time);
  const p=prince.body.position;
  const playing=mode==='playback'||mode==='input';
  const point=placeToVisit();
  const compact=camera.aspect<1;
  if (playing) {
    // Leave the spirit's face and the prince's profile visible together below the stones.
    p.x=T.MathUtils.damp(p.x,point.x-.78,7,dt);
    p.z=T.MathUtils.damp(p.z,point.z+.86,7,dt);
    const heading=Math.atan2(p.x-point.x,p.z-point.z);
    const turn=Math.atan2(Math.sin(heading-prince.body.rotation.y),Math.cos(heading-prince.body.rotation.y));
    prince.body.rotation.y+=turn*(1-Math.exp(-8*dt));
    nextEye.set(point.x+.22,compact?4.75:3.65,point.z+(compact?10.9:9.10));
    nextLook.set(point.x,1.55,point.z+.48);
  } else {
    nextEye.set(p.x,compact?12.5:11.4,p.z+(compact?15.9:14.6));
    nextLook.set(p.x,.5,p.z-.50);
  }
  eye.lerp(nextEye,1-Math.exp(-5*dt));look.lerp(nextLook,1-Math.exp(-6*dt));
  camera.position.copy(eye);camera.lookAt(look);
  camera.updateMatrixWorld();
  stones.forEach((stone,i)=>{
    const lift=playing?1:0;
    const strength=stone.userData.rise??0;
    const rise=T.MathUtils.damp(strength,lift,8,dt);
    stone.userData.rise=rise;
    stone.visible=rise>.015;
    if (!stone.visible) return;
    const active=now<(flashTimes[i]??0);
    const theta=.16+i*(Math.PI-.32)/Math.max(1,stones.length-1);
    const drift=.06*Math.sin(time*2+i);
    stone.position.set(point.x-1.85*Math.cos(theta),-1.1+rise*(2.56+1.55*Math.sin(theta))+drift,point.z+.72);
    stone.rotation.set(Math.PI*.34+drift,.24+drift+i*.63,drift);
    stone.scale.setScalar(stone.userData.baseScale*(active?1.14:1));
    stone.material.uniforms.uTime.value=time;
    stone.material.uniforms.uCircleCenter.value.copy(p);
    stone.material.uniforms.uBaseColor.value.copy(stone.userData.tone).multiplyScalar(active?1.7:1);
  });
  story.index=index;
  story.mode=mode;
  story.finished=finished;
  story.target=point;
  altar.visible=Math.hypot(p.x-clearing.x,p.z-clearing.z)<7.6;
  crown.visible=!finished&&index===meetings.length&&distanceToMeeting()<7.6;
  if(crown.visible){crown.rotation.y=time*.75;crown.position.y=.76+.06*Math.sin(time*2);}
  if(mode==='walk'&&!finished&&now>interfaceTime){interfaceTime=now+130;refreshExploring();}
}
camera.position.copy(eye);
camera.lookAt(look);
mountForest({canvas,camera,cast:scene,hero:prince.body,stones,trail:routePoints,story,advance:draw,prepareStones})
  .catch(error=>{
    console.error(error);
    say('森林暂时无法打开，可以返回房间再试。');
  });

