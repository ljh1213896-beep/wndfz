import * as T from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';

import {makeCloud} from './sculpture.js?v=dream-chapters-1';
import {experienceCommand} from './experience-settings.js';

const route = new URLSearchParams(location.search);
const opening = route.get('story') === 'opening';
const openingSlate = document.querySelector('#film-opening');
const openingLine = document.querySelector('#opening-line');
function showOpening(show) {
 openingSlate.hidden = !show;
 document.querySelectorAll('#stage > header, #stage > footer, #caption, #markers').forEach(element => {
   element.inert = show;
 });
 document.body.classList.toggle('film-start',show);
}
if(opening) showOpening(true);
const openingLines = [
 '朋友送了我一只小熊。',
 '一只布偶熊，我已经成年了，怎么会喜欢这样的玩具呢？',
 '对啊，我已经成年了。',
];
const storyRoom = ['rural', 'town'].includes(route.get('room')) ? route.get('room') : null;
const q=s=>document.querySelector(s), stage=q('#stage'),canvas=q('canvas'),dialog=q('dialog');
const $btn=(id,label,main=false)=>'<button data-do="'+id+'" class="'+(main?'mainbtn':'sub')+'">'+label+'</button>';
let gpu;
try{gpu=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})}catch{
 showOpening(false);
 q('h1').textContent='无法启动三维画面';q('#line').textContent='请在浏览器中开启硬件加速，然后重新载入作品。';throw Error('WebGL unavailable')
}
gpu.setClearColor(0,0);gpu.setPixelRatio(1);
const scene=new T.Scene(),camera=new T.OrthographicCamera(-9,9,5,-5,.1,140);
const controls=new OrbitControls(camera,canvas);controls.enablePan=false;controls.enableDamping=true;controls.dampingFactor=.085;controls.rotateSpeed=.55;controls.zoomSpeed=.8;
controls.minPolarAngle=1.43;controls.maxPolarAngle=1.70;controls.minAzimuthAngle=-.18;controls.maxAzimuthAngle=.18;controls.minZoom=.65;controls.maxZoom=2.8;controls.zoomToCursor=false;
let cloud;
try {
 cloud=await makeCloud(scene);
} catch(error) {
 showOpening(false);
 q('h1').textContent='无法打开办公场景';
 q('#line').textContent='请刷新页面重新加载场景素材。';
 throw error;
}
// UV anchors in the reference composition; depth follows the sampled surface.
const windowCenter=[(.339-.5)*16,(.5-.395)*8,-.89];
const bearUV=[.37,.61];
const bearAnchor=()=>[(bearUV[0]-.5)*16,(.5-bearUV[1])*9,.6];

const chapters=['桌上的旧熊','童年房间','房屋失序','回到现实','一格窗光'];
let act='entry',paused=false,quiet=false,soft=matchMedia('(prefers-reduced-motion:reduce)').matches,elapsed=0,clock=0,tween=null,viewHeight=8.5,offset=.14,screenScale=1,last=performance.now();
const pins=[];
let walk=null;
let openingTimers=[];
function inRoom(){return ['room','choice','breaking'].includes(act)}
function feedback(name,line){q('h1').textContent=name;q('#line').textContent=line}
function size(){
 const w=stage.clientWidth,h=stage.clientHeight,a=w/h;
 if(canvas.width!==w||canvas.height!==h)gpu.setSize(w,h,false);screenScale=Math.max(.68,Math.min(1.35,h/910));
 const v=viewHeight*(a<1?1.6/a:1);camera.left=-v*a*(.5+(a<1?0:offset));camera.right=v*a*(.5-(a<1?0:offset));camera.top=v*(a<1?.42:.5);camera.bottom=-v*(a<1?.58:.5);camera.updateProjectionMatrix();
}
new ResizeObserver(size).observe(stage);
function frameView(target,relative,height,off=.12,snap=false){
 const end=new T.Vector3(...target),eye=end.clone().add(new T.Vector3(...relative));
 controls.enabled=false;controls.enableDamping=false;controls.update();controls.enableDamping=true;
 tween={from:controls.target.clone(),eye:camera.position.clone(),end,to:eye,v:viewHeight,h:height,o:offset,off,z:camera.zoom,t:0};
 if(snap||soft)moveCamera(1);
}
function moveCamera(k){
 const a=tween;if(!a)return;const s=k*k*(3-2*k);
 controls.target.lerpVectors(a.from,a.end,s);camera.position.lerpVectors(a.eye,a.to,s);
 viewHeight=T.MathUtils.lerp(a.v,a.h,s);offset=T.MathUtils.lerp(a.o,a.off,s);camera.zoom=T.MathUtils.lerp(a.z,1,s);
 camera.lookAt(controls.target);size();
 if(k>=1){tween=null;controls.enabled=!paused;controls.update()}
}
function setView(snap=false){
 let center=[0,0,0],height=8.65,off=0;
 if(['desk','reality','touch'].includes(act))height=8.85;
 if(['invite','gather','end'].includes(act)){center=windowCenter;height=5.1;off=.14}
 frameView(center,[0,0,16],height,off,snap);
}
function showCaption(tag,title,line,buttons){
 q('#act').textContent=tag;q('h1').textContent=title;q('#line').textContent=line;q('#actions').innerHTML=buttons;
}
function makePin(object,local,label,action,solo=false){
 const b=document.createElement('button');b.className='pin'+(solo?' only':'');b.dataset.do=action;b.setAttribute('aria-label',label);b.innerHTML='<span>'+label+'</span>';q('#markers').append(b);
 pins.push({b,object,local:new T.Vector3(...local)});
}
function ui(){
 pins.length=0;q('#markers').replaceChildren();stage.classList.toggle('welcome',act==='entry');
 q('#caption').classList.toggle('compact',act!=='entry');
 const n=({desk:0,touch:0,room:1,choice:2,breaking:2,reality:3,invite:4,gather:4,end:4})[act]??-1;
 q('#chapters').innerHTML='<span>'+(n<0?'序　幕':'第'+['一','二','三','四','五'][n]+'幕')+'</span>'+chapters.map((c,i)=>'<i title="'+c+'" class="'+(i<=n?'on':'')+'"></i>').join('');
 q('#hint').textContent='拖动旋转　·　滚轮靠近';
 const tag=n<0?'INTERACTIVE PARTICLE THEATRE':'ACT '+['Ⅰ','Ⅱ','Ⅲ','Ⅳ','Ⅴ'][n]+'　/　'+chapters[n];
 if(act==='entry')showCaption('交互点云剧场','温暖的房子','有些房子，离开以后，窗里的灯还亮着。', $btn('start','进入作品',true)+$btn('visit','直接进屋')+$btn('settings','观看设置'));
 if(act==='desk'){showCaption(tag,'夜深了','办公桌上，落着一只熟悉的旧熊。',$btn('touch','轻触旧熊',true));makePin(null,bearAnchor(),'轻触旧熊','touch')}
 if(act==='touch')showCaption(tag,'夜深了','','');
 if(act==='room'){showCaption(tag,'屋里有人等你','WASD 或点击地面行走，拖动环顾，点击家具互动。',$btn('catalog','寻找物件')+$btn('continue','继续故事',true));q('#hint').textContent='WASD 移动　·　鼠标环顾'}
 if(act==='choice')showCaption(tag,'房间将慢慢暗下来','接下来会出现记忆消散的画面。你可以选择观看强度。',$btn('normal',soft?'继续（轻动效）':'标准观看',true)+(!soft?$btn('soft','轻动效'):'')+$btn('skip','跳过'));
 if(act==='breaking')showCaption(tag,'渐渐失去回应','家具先静下来，接着是墙壁，最后是屋檐。',$btn('skip','跳过余下片段'));
 if(act==='reality')showCaption(tag,'还是那张桌子','旧熊仍坐在原处。你可以再次靠近那段记忆。',$btn('again','再次靠近',true));
 if(act==='invite')showCaption(tag,'窗还记得','缺了一角的屋檐下，还有一扇窗可以点亮。',$btn('light','点亮窗户',true)+$btn('watch','直接观看'));
 if(act==='gather')showCaption(tag,'窗光正在聚回','一格，又一格。','');
 if(act==='end')showCaption(tag,'留一格光','愿每一个孩子，都有一座温暖的房子。',$btn('replay','再体验一次',true)+$btn('exit','回到待机'));
}
async function enter(next,snap=false){
 if(next==='room'){location.assign(storyRoom?'./?scene='+storyRoom+'&story=room':'./?story=rooms');return}
 const previous=act;act=next;elapsed=0;
 if(inRoom()&&!walk){const {createWalk}=await import('./walk.js');walk=createWalk({canvas,stage,renderer:gpu,enabled:()=>act==='room'&&!paused,feedback});gpu.shadowMap.enabled=true;gpu.shadowMap.type=T.PCFShadowMap;stage.dataset.objects=walk.count}
 if(next==='room'){walk.reset();document.querySelector('#review select')?.onchange()}
 if(next==='room')walk?.deskView(false);
 if(previous==='room'&&next!=='room')walk?.leave();
 if(!((previous==='desk'&&next==='touch')||(previous==='room'&&next==='choice')||(previous==='choice'&&next==='breaking')||(['invite','gather'].includes(previous)&&['gather','end'].includes(next))))setView(snap);
 if(inRoom()){controls.enabled=false;tween=null}stage.classList.toggle('walking',inRoom());ui();
}
function settings(){
 q('#settings').innerHTML=$btn('resume','继续观看',true)+$btn('motion',soft?'轻动效 · 开':'轻动效 · 关')+$btn('mute',quiet?'声音 · 关':'声音 · 开')+$btn('exit','退出体验');
}
function pause(){
 if(experienceCommand('settings'))return;
 if(paused)return;paused=true;walk?.pause();controls.enabled=false;settings();dialog.showModal();
}
function resume(){
 if(!paused)return;paused=false;walk?.resume();dialog.close();last=performance.now();controls.enabled=!inRoom()&&!tween;
}
function mute(){quiet=!quiet;walk?.mute(quiet);q('#audio').textContent=quiet?'声音 · 关':'声音 · 开';if(paused)settings()}
q('#audio').onclick=()=>{if(!experienceCommand('music'))mute()};q('#pause').onclick=pause;dialog.addEventListener('cancel',e=>{e.preventDefault();resume()});
q('#full').onclick=async()=>{if(experienceCommand('fullscreen'))return;try{if(document.fullscreenElement)await document.exitFullscreen();else await stage.requestFullscreen()}catch{q('#hint').textContent='可使用浏览器的全屏显示功能'}};
document.addEventListener('fullscreenchange',()=>q('#full').textContent=document.fullscreenElement?'退出全屏':'全屏');
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-do]');if(!b||e.detail>1)return;
 const a=b.dataset.do;
 if(a==='pause'||a==='settings'){pause();return}
 if(a==='resume'){resume();return}if(a==='motion'){soft=!soft;settings();return}if(a==='mute'){mute();return}
 if(a==='exit'&&(storyRoom||opening)){location.assign('./');return}
 if(a==='replay'&&storyRoom){location.assign('./prototype.html?story=opening');return}
 if(a==='exit'){walk?.leave();resume();quiet=false;walk?.mute(false);q('#audio').textContent='声音 · 开';soft=matchMedia('(prefers-reduced-motion:reduce)').matches;enter('entry');return}
 if(paused)return;
 if(a==='catalog'&&act==='room'){walk.open();return}
 const steps={visit:'room',start:'desk',touch:'touch',continue:'choice',back:'room',normal:'breaking',soft:'breaking',skip:'reality',again:'invite',light:'gather',watch:'end',replay:'entry'};
 if(a==='soft')soft=true;if(steps[a])enter(steps[a]);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&openingSlate.hidden&&act!=='entry'&&act!=='handoff')pause()});
const projected=new T.Vector3();
function project(object,local){
 projected.copy(local);projected.project(camera);
 return [(projected.x+1)*50,(1-projected.y)*50,projected.z]
}
const pointerNdc=new T.Vector2(3,3),lastPointer=new T.Vector2(),cursorFlow=new T.Vector2();
const viewport=new T.Vector2();
let pointerGain=0,pointerInside=false;
stage.addEventListener('pointermove',e=>{
 const rect=canvas.getBoundingClientRect();
 lastPointer.copy(pointerNdc);
 pointerNdc.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);
 if(pointerInside)cursorFlow.copy(pointerNdc).sub(lastPointer).multiplyScalar(7).clampLength(0,1);
 pointerInside=true;
});
canvas.addEventListener('click',e=>{
 if(act!=='desk'||paused)return;
 camera.updateMatrixWorld();
 const [x,y]=project(null,new T.Vector3(...bearAnchor()));
 const rect=canvas.getBoundingClientRect();
 const dx=(e.clientX-rect.left)/rect.width*100-x,dy=(e.clientY-rect.top)/rect.height*100-y;
 if(Math.hypot(dx/11,dy/19)<1)enter('touch');
});
stage.addEventListener('pointerleave',()=>{pointerInside=false});
function draw(dt){
 if(act==='handoff'||!openingSlate.hidden)return;
 const dissolveSeconds=soft ? 1.05 : 2.03;
 const deskHoldSeconds=soft ? .95 : 1.2;
 if(!paused){
 clock+=dt;elapsed+=dt;if(tween){tween.t+=dt;moveCamera(Math.min(1,tween.t/.95))}else if(controls.enabled)controls.update();
 if(act==='touch'&&elapsed>=dissolveSeconds+deskHoldSeconds){
   if(opening){
     act='handoff';
     location.assign(storyRoom ? './?scene='+storyRoom+'&story=room' : './?story=rooms');
     return;
   }
   enter('room');
 }
 if(act==='breaking'&&elapsed>7.5)enter('reality');
 if(act==='gather'&&elapsed>4.5)enter('end');
 }
 if(inRoom()){walk.mute(quiet);walk.render(dt,clock,soft,act==='breaking'?Math.min(1,elapsed/7):0);return}
 pointerGain=T.MathUtils.damp(pointerGain,+pointerInside,7,dt);
 cursorFlow.multiplyScalar(Math.exp(-dt*4));
 viewport.set(canvas.width,canvas.height);
 const nearEnd=['invite','gather','end'].includes(act);

 const desk=['desk','touch','reality'].includes(act),gather=act==='gather';
 cloud.render({desk,dt,crop:nearEnd?[.204,.16,.27,.47]:null,params:{
 clock,soft:+soft,office:+desk,spread:gather?1-Math.min(1,elapsed/4.3):0,ending:+nearEnd,lit:act==='invite'?0:gather?Math.min(1,elapsed/4):1,
 zoom:Math.min(2.3,Math.sqrt(8.65/viewHeight)*camera.zoom),sizePx:screenScale*1.14,focus:act==='touch'?10:0,action:99,curtain:0,flight:0,channel:0,wake:pointerGain,mouse:pointerNdc,viewport,cursorFlow,bearDissolve:act==='touch'?Math.min(1,elapsed/dissolveSeconds):0}});
 scene.updateMatrixWorld();camera.updateMatrixWorld();
 for(const {b,object,local} of pins){const [x,y,z]=project(object,local);b.style.left=x+'%';b.style.top=y+'%';b.hidden=x<2||x>98||y<5||y>93||Math.abs(z)>1}
 gpu.render(scene,camera);
}
let settingsOpen=false;
window.addEventListener('warm-house-pause',event=>{settingsOpen=event.detail;controls.enabled=!settingsOpen&&!paused&&!inRoom()&&!tween});
function tick(now){const dt=Math.min(.45,(now-last)/1000);last=now;if(!paused&&!settingsOpen)draw(dt);requestAnimationFrame(tick)}
const first = route.has('review') ? 'room'
 : opening ? 'desk'
 : storyRoom && route.get('story') === 'return' ? 'reality' : 'entry';
window.addEventListener('pageshow',event=>{if(event.persisted&&act==='handoff')enter('desk',true)});
enter(first,true);size();
if(opening){
 const finishOpening=()=>{
   openingTimers.forEach(clearTimeout);
   showOpening(false);
   last=performance.now();
   draw(0);
   q('#actions button')?.focus({preventScroll:true});
 };
 q('#skip-opening').addEventListener('click',finishOpening);
 const cues=[430,3150,6600];
 openingTimers=cues.map((time,index)=>setTimeout(()=>{
   openingLine.textContent=openingLines[index];
   openingLine.getAnimations().forEach(animation=>animation.cancel());
   if(!soft)openingLine.animate([{opacity:0},{opacity:1,offset:.22},{opacity:1,offset:.76},{opacity:0}],{duration:index===1?3260:2450,fill:'both'});
 },time));
 openingTimers.push(setTimeout(finishOpening,9550));
}else draw(0);stage.dataset.ready='true';stage.dataset.particles=cloud.count;requestAnimationFrame(tick);





