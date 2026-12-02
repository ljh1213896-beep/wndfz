import * as T from 'three';
import {entrance,setLens,alignRoom} from './survey.js';
import {lightRoom} from './physical-room.js';
import {reviewRoom} from './review-room.js';
import {buildRoom} from './room-model.js';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const palette=[0xe76356,0xeeb754,0x72b19e,0x648ec1,0xd190ae,0xe7d7a9,0xa68cc6];
function addGrains(group,uniforms){
 group.updateWorldMatrix(true,true);const inv=group.matrixWorld.clone().invert(),pos=[],col=[];
 group.traverse(m=>{if(!m.isMesh||!m.material.color)return;const a=m.geometry.attributes.position,index=m.geometry.index,transform=inv.clone().multiply(m.matrixWorld);
 const va=V(),vb=V(),vc=V(),edge=V(),other=V(),normal=V();let color=m.material.color.clone().convertLinearToSRGB();
 const total=index?index.count:a.count;for(let i=0;i<total;i+=3){
 va.fromBufferAttribute(a,index?index.getX(i):i).applyMatrix4(transform);vb.fromBufferAttribute(a,index?index.getX(i+1):i+1).applyMatrix4(transform);vc.fromBufferAttribute(a,index?index.getX(i+2):i+2).applyMatrix4(transform);
 edge.subVectors(vb,va);other.subVectors(vc,va);normal.crossVectors(edge,other);let n=normal.length()*.5*(group.userData.owner?880:260);normal.normalize();
 for(let j=0;j<Math.floor(n)+(Math.random()<n%1?1:0);j++){let u=Math.random(),v=Math.random();if(u+v>1){u=1-u;v=1-v}const lift=.002+Math.random()*.012;pos.push(va.x+u*edge.x+v*other.x+normal.x*lift,va.y+u*edge.y+v*other.y+normal.y*lift,va.z+u*edge.z+v*other.z+normal.z*lift);const k=.67+Math.random()*.38;col.push(color.r*k,color.g*k,color.b*k)}
 }});
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
 const mat=new T.ShaderMaterial({vertexColors:true,transparent:true,depthWrite:false,uniforms,vertexShader:`uniform float clock,scatter,soft,scale;varying vec3 tint;varying float alpha;
 void main(){vec3 p=position;float seed=fract(sin(dot(p,vec3(21.73,5.91,28.46)))*1871.27);
 vec3 flow=vec3(sin(p.y*3.+clock),cos(p.x*2.-clock*.85),sin(p.z*3.+clock*.7));
 p+=flow*(.006+.038*smoothstep(.86,1.,seed))*(1.-soft*.8);
 p+=scatter*scatter*(flow+vec3(seed-.5,1.,0.))*(.4+seed*4.)*(1.-soft*.9);
 vec4 eye=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;gl_PointSize=clamp(scale*(1.+seed)*3.6/max(1.6,-eye.z),.8,3.4);
 tint=color*(.92+.42*seed);alpha=(.13+seed*.17)*(1.-scatter*.90);}`,fragmentShader:`varying vec3 tint;varying float alpha;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(tint,alpha*(1.-smoothstep(.4,1.,r)));}`});
 const grains=new T.Points(geo,mat);grains.raycast=()=>{};group.add(grains);
}
export function createWalk({canvas,stage,renderer,enabled,feedback}){
 const model=buildRoom(),station=alignRoom(model),{scene,objects,floor,blockers,crane}=model,camera=new T.PerspectiveCamera(62,1,.045,75);
 const uniforms={clock:{value:0},scatter:{value:0},soft:{value:0},scale:{value:1}};
 const mats=new Set();scene.traverse(m=>{if(m.isMesh)for(const material of [].concat(m.material))mats.add(material)});
 for(const m of mats){m.onBeforeCompile=s=>{s.uniforms.disorder=uniforms.scatter;s.fragmentShader='uniform float disorder;\n'+s.fragmentShader.replace('#include <alphatest_fragment>',`#include <alphatest_fragment>
 float grain=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.98,78.23)))*4375.5);
 if(disorder>.001 && grain<min(1.,disorder*1.35))discard;
 diffuseColor.rgb*=.945+.11*grain;`)}}
 lightRoom(model,station,renderer);
 for(const g of scene.children.filter(o=>o.isGroup))addGrains(g,uniforms);
 // Window light catches suspended dust at several depths as the viewer moves.
 const dustGeo=new T.BufferGeometry(), dustPos=new Float32Array(4200*3);
 for(let i=0;i<dustPos.length;i+=3){const trail=Math.random(),r=Math.random();dustPos[i]=-4.75+Math.random()*3.1+trail*1.7;dustPos[i+1]=1.12+r*2.62-trail*.93;dustPos[i+2]=-4.8+trail*6.6}
 dustGeo.setAttribute('position',new T.BufferAttribute(dustPos,3));
 const dust=new T.Points(dustGeo,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,vertexShader:`uniform float clock,soft;varying float a;void main(){vec3 p=position;float seed=fract(sin(dot(p,vec3(2.3,4.7,1.92)))*821.6);float t=clock*(1.-.8*soft);p+=.085*vec3(sin(t*.6+p.y),sin(t*.35+seed*20.),cos(t*.28+p.x));vec4 eye=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*eye;gl_PointSize=clamp((1.+2.*seed)*2.7/max(1.,-eye.z),.85,3.);a=.18+seed*.34;}`,fragmentShader:`varying float a;void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;gl_FragColor=vec4(1.,.81,.52,(1.-r)*a);}`}));
 dust.raycast=()=>{};scene.add(dust);
 const music=new Audio('房子.mp3');music.preload='none';music.volume=.75;
 renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 let yaw=0,pitch=0,level=0,path=[],aim=null,selected=null,hover=null,press=null,flock=[],winding=0,wasPlaying=false,playingRequest=0;
 const ray=new T.Raycaster(),mouse=new T.Vector2();const panel=document.querySelector('#catalog'),hoverLabel=document.querySelector('#target');
 let review;
 const pointOf=o=>new T.Box3().setFromObject(o.g).getCenter(V());
 const board=objects.find(o=>o.mode==='draw'),boardCanvas=document.createElement('canvas');boardCanvas.width=512;boardCanvas.height=384;
 const ink=boardCanvas.getContext('2d'),drawing=new T.CanvasTexture(boardCanvas);drawing.colorSpace=T.SRGBColorSpace;board.pad.material=board.pad.material.clone();board.pad.material.map=drawing;board.pad.material.color.setHex(0xffffff);
 function erase(){ink.fillStyle='#bfc7aa';ink.fillRect(0,0,512,384);ink.lineWidth=8;ink.strokeStyle='#394c43';ink.lineCap='round';drawing.needsUpdate=true}
 erase();
 function clearSong(){playingRequest++;music.pause();music.currentTime=0;winding=0;wasPlaying=false}
 function reset(){held.clear();renderer.shadowMap.needsUpdate=true;clearSong();clearFlock();path=[];aim=press=selected=hover=null;level=0;camera.position.copy(entrance);yaw=0;pitch=0;panel.hidden=true;hoverLabel.hidden=true;for(const o of objects){o.on=false;o.phase=99;o.g.position.copy(o.home);o.g.rotation.copy(o.turn);o.g.scale.copy(o.rest);if(o.light)o.light.intensity=o.power;if(o.glow)o.glow.visible=true;if(o.door)o.door.rotation.y=0;if(o.screen)o.screen.material.color.setHex(0x778b82);if(o.handset)o.handset.position.y=.16;if(o.pad)erase();if(o.page)o.page.rotation.z=0;if(o.panels)o.panels.forEach(p=>p.scale.x=1)}}
 objects.forEach(o=>{o.home=o.g.position.clone();o.turn=o.g.rotation.clone();o.rest=o.g.scale.clone();o.power=o.light?.intensity;if(o.screen)o.screen.material=o.screen.material.clone();if(o.pad)o.pad.material=o.pad.material.clone()});
 function clearFlock(){stage.dataset.cranes='0';for(const f of flock){scene.remove(f.g);f.g.traverse(m=>{if(m.isMesh)m.geometry.dispose()})}flock=[]}
 function launch(o){clearFlock();const start=pointOf(o);for(let i=0;i<19;i++){const g=crane(palette[i%7]),r=Math.random();g.scale.setScalar(.44+r*.33);const pass=station.pass.clone().add(V((r-.5)*.35,r*.24,0));
 const route=new T.CatmullRomCurve3([start.clone(),start.clone().add(V((Math.random()-.5)*1.8,.65+r,(Math.random()-.5)*.8)),pass.clone().add(V(0,.05,.85)),pass,station.outside.clone().add(V((r-.5)*2,r,0))]);g.position.copy(start);scene.add(g);flock.push({g,route,time:-i*.10,duration:3.8+r*1.3})}stage.dataset.cranes=String(flock.length)}
 const blocked=(x,z)=>level===0&&(x< -6.15||x>6.15||z< -4.70||z>5.25||(x<station.wallEnd.x&&z<station.wallEnd.z+(x-station.wallEnd.x)*station.wallSlope+.12)||(Math.abs(z-station.doorZ)<.22&&(x<station.doorL+.15||x>station.doorR-.15))||blockers.some(b=>x>b.min.x&&x<b.max.x&&z>b.min.z&&z<b.max.z));
 const valid=(x,z)=>level?Math.abs(x-station.deck.position.x)<2.45&&Math.abs(z-station.deck.position.z)<1.15:!blocked(x,z);
 const held=new Set(), movementKeys=new Set(['KeyW','KeyA','KeyS','KeyD']);
 window.addEventListener('keydown',e=>{
  if(!enabled()||!panel.hidden||e.ctrlKey||e.metaKey||e.altKey||!movementKeys.has(e.code)||e.target.closest?.('input,textarea,[contenteditable=true]'))return;
  e.preventDefault();held.add(e.code);path=[];aim=null;
 });
 window.addEventListener('keyup',e=>held.delete(e.code));
 window.addEventListener('blur',()=>held.clear());
 function stepKeys(dt){
  if(!held.size||!enabled())return;
  const f=Number(held.has('KeyW'))-Number(held.has('KeyS')),r=Number(held.has('KeyD'))-Number(held.has('KeyA'));
  const norm=Math.hypot(f,r);if(!norm)return;
  const distance=2.35*Math.min(dt,.20),steps=Math.ceil(distance/.085);
  const dx=(r*Math.cos(yaw)-f*Math.sin(yaw))*distance/(norm*steps),dz=(-f*Math.cos(yaw)-r*Math.sin(yaw))*distance/(norm*steps);
  for(let i=0;i<steps;i++){const p=camera.position;if(valid(p.x+dx,p.z))p.x+=dx;if(valid(p.x,p.z+dz))p.z+=dz}
 }
 // Breadth-first routing over the walkable floor keeps tables and cabinets solid.
 function route(x,z){const step=.26,origin=camera.position;
 const snap=(x,z)=>[Math.round(x/step),Math.round(z/step)],start=snap(origin.x,origin.z),key=(a,b)=>a+','+b;
 const queue=[start],parents=new Map([[key(...start),null]]);let nearest=start,best=Infinity;
 for(let i=0;i<queue.length;i++){const [a,b]=queue[i],dist=Math.hypot(a*step-x,b*step-z);if(dist<best){nearest=[a,b];best=dist}if(dist<step*.65)break;
 for(let [da,db] of [[1,0],[-1,0],[0,1],[0,-1]]){const c=a+da,d=b+db,k=key(c,d);if(parents.has(k)||!valid(c*step,d*step))continue;parents.set(k,[a,b]);queue.push([c,d])}}
 path=[];for(let p=nearest;p&&parents.get(key(...p));p=parents.get(key(...p)))path.unshift(V(p[0]*step,level?station.top+1.35:1.72,p[1]*step));
 }
 function ladder(){level=1-level;path=[];camera.position.set(...(level?[station.deck.position.x,station.top+1.35,station.deck.position.z+.8]:[station.foot.x,1.72,station.foot.z+.55]));yaw=level?0:.15;pitch=level?-.25:.08;aim=null}
 function lookAt(o){aim=pointOf(o);const upstairs=['小床','枕头','旧熊','星空灯','玩偶','收音机','足球','帆布书包','玩具卡车','老电视','阁楼'].includes(o.name);
 if(upstairs!==!!level)ladder();aim=pointOf(o);const dir=camera.position.clone().sub(aim);dir.y=0;dir.normalize();const range=o.mode==='crane'?2.1:1.55;route(aim.x+dir.x*range,aim.z+dir.z*range)}
 function choose(o,approach=false){if(!o)return;document.querySelector('[data-board]')?.remove();renderer.shadowMap.needsUpdate=true;panel.hidden=true;selected=o;if(approach&&!review?.target&&o.mode!=='ladder')lookAt(o);o.phase=0;o.on=!o.on;
 let line='点击可再次触碰。';
 if(o.mode==='music')line='在音乐盒上滚动鼠标滚轮，给发条上弦。';
 if(o.mode==='crane'){launch(o);line='彩色纸鹤穿过窗格，向暮色里飞去。'}
 if(o.mode==='ladder'){ladder();line=level?'已到阁楼，点击木梯可下楼。':'已回到地面。'}
 if(o.mode==='tv'){o.channel=((o.channel||0)+1)%3;o.screen.material.color.setHex([0x78938a,0x4a9fcb,0xe1a578][o.channel]);line='频道 '+(o.channel+1)}
 if(o.light){o.light.intensity=o.light.intensity?0:Math.max(4,o.power);if(o.glow)o.glow.visible=o.light.intensity>0}
 if(o.mode==='draw'){line='按住板面拖动画线，再点「清除画板」擦净。';}
 if(o.mode==='calendar')o.page.rotation.z=o.on?.12:0;
 if(o.mode==='phone')o.handset.position.y=o.on?.34:.16;
 feedback(o.name,line);if(o.mode==='draw'){const clear=document.createElement('button');clear.className='sub';clear.textContent='清除画板';clear.dataset.board='true';clear.onclick=erase;document.querySelector('#actions').prepend(clear)}
 }
 function pick(e){const r=canvas.getBoundingClientRect();mouse.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);ray.setFromCamera(mouse,camera);const hits=ray.intersectObjects(scene.children.filter(n=>n.visible),true);for(const hit of hits){let n=hit.object;while(n&&!n.userData.owner)n=n.parent;if(n)return {o:n.userData.owner,p:hit.point,uv:hit.uv,mesh:hit.object};if(hit.object===floor)return {p:hit.point};if(hit.object.isMesh)return null}return null}
 function wheel(e){if(!enabled())return;e.preventDefault();e.stopImmediatePropagation();let hit=pick(e);if(hit?.o?.mode==='music'||selected?.mode==='music'){selected=objects.find(o=>o.mode==='music');selected.key.rotation.y+=Math.sign(e.deltaY)*.55;winding=Math.min(1,winding+Math.abs(e.deltaY)*(e.deltaMode===1?16:1)/260);feedback('发条音乐盒','上弦 '+Math.round(winding*100)+'%');if(winding>=1&&music.paused){let req=++playingRequest;music.play().then(()=>{if(req===playingRequest)feedback('发条音乐盒','正在播放《房子》。')}).catch(()=>{if(req===playingRequest)feedback('发条音乐盒','播放未开始，请再滚动一次。')})}return}
 if(review?.target)return;const dir=camera.getWorldDirection(V()),s=-Math.sign(e.deltaY)*.60;aim=null;route(camera.position.x+dir.x*s,camera.position.z+dir.z*s)}
 canvas.addEventListener('wheel',wheel,{passive:false,capture:true});
 canvas.addEventListener('pointerdown',e=>{if(!enabled()||e.button!==0)return;const h=pick(e),pen=selected===board&&h?.mesh===board.pad;press={x:e.clientX,y:e.clientY,yaw,pitch,moved:false,pen};if(pen){ink.beginPath();ink.moveTo(h.uv.x*512,(1-h.uv.y)*384)}canvas.setPointerCapture(e.pointerId)});
 canvas.addEventListener('pointermove',e=>{if(!enabled())return;if(press?.pen){const h=pick(e);if(h?.mesh===board.pad){ink.lineTo(h.uv.x*512,(1-h.uv.y)*384);ink.stroke();drawing.needsUpdate=true}press.moved=true;return}if(press){const dx=e.clientX-press.x,dy=e.clientY-press.y;if(Math.hypot(dx,dy)>4)press.moved=true;if(press.moved){aim=null;yaw=press.yaw-dx*.004;pitch=T.MathUtils.clamp(press.pitch-dy*.004,-1.28,1.26)}return}const h=pick(e);hover=h?.o;hoverLabel.hidden=!hover;if(hover){hoverLabel.textContent=hover.name;hoverLabel.style.left=Math.min(85,100*(e.clientX-canvas.getBoundingClientRect().left)/canvas.clientWidth)+'%';hoverLabel.style.top=Math.max(5,100*(e.clientY-canvas.getBoundingClientRect().top)/canvas.clientHeight-5)+'%'}});
 canvas.addEventListener('pointerup',e=>{if(!enabled()||!press)return;const tap=!press.moved;press=null;if(tap){const h=pick(e);if(h?.o)choose(h.o);else if(h?.p){selected=null;aim=null;route(h.p.x,h.p.z);feedback('童年的房间','沿地面向前走。')}}});
 canvas.addEventListener('pointercancel',()=>press=null);
 panel.innerHTML='<button data-close>收起</button>'+objects.map((o,i)=>'<button data-index="'+i+'">'+o.name+'</button>').join('');
 panel.onclick=e=>{if(e.target.hasAttribute('data-close'))panel.hidden=true;else if(e.target.dataset.index!==undefined&&enabled())choose(objects[+e.target.dataset.index],true)};
 function render(dt,time,soft,scatter){uniforms.clock.value=time;uniforms.soft.value=+soft;uniforms.scale.value=stage.clientHeight/900;uniforms.scatter.value=scatter;
 stepKeys(dt);if(path.length){const d=path[0].clone().sub(camera.position),l=d.length(),speed=dt*2.8;if(l<=speed){camera.position.copy(path.shift())}else camera.position.addScaledVector(d,speed/l)}
 if(aim){const d=aim.clone().sub(camera.position);let y=Math.atan2(-d.x,-d.z);yaw+=Math.atan2(Math.sin(y-yaw),Math.cos(y-yaw))*Math.min(1,dt*7);pitch=T.MathUtils.lerp(pitch,Math.atan2(d.y,Math.hypot(d.x,d.z)),Math.min(1,dt*7))}
 camera.rotation.order='YXZ';if(!review?.target)camera.rotation.set(pitch,yaw,0,'YXZ');setLens(camera,stage.clientWidth/stage.clientHeight);review?.update();camera.updateMatrixWorld();
 for(const o of objects){o.phase+=dt;const k=Math.sin(o.phase*5.5)*Math.exp(-o.phase*1.7)*(soft?.45:1);
 if(o.mode==='fan'&&o.on)o.rotor.rotation.z+=dt*8;
 if(o.door)o.door.rotation.y=T.MathUtils.lerp(o.door.rotation.y,o.on?-1.4:0,Math.min(1,dt*6));
 if(o.panels)o.panels.forEach(p=>p.scale.x=T.MathUtils.lerp(p.scale.x,o.on?.27:1,Math.min(1,dt*5)));
 if(['chair','tilt','steam','sway'].includes(o.mode))o.g.rotation.z=o.turn.z+k*.10;
 if(['jump','lift','bed','open','tune'].includes(o.mode))o.g.position.y=o.home.y+Math.abs(k)*.16;
 if(['squash','fold','draw'].includes(o.mode))o.g.scale.y=o.rest.y*(1+k*.24);
 if(o.mode==='music')o.lid.rotation.x=T.MathUtils.lerp(o.lid.rotation.x,-winding*.64,Math.min(1,dt*5))}
 for(const f of flock){f.time+=dt;const t=T.MathUtils.clamp(f.time/f.duration,0,1);f.g.visible=f.time>=0&&t<1;f.g.position.copy(f.route.getPointAt(t));f.g.lookAt(f.g.position.clone().add(f.route.getTangentAt(t)));f.g.userData.wings.forEach((w,i)=>w.rotation.z=Math.sin(f.time*10)*(i?-.32:.32))}
 if(flock.length&&flock.every(f=>f.time>=f.duration)){clearFlock();stage.dataset.cranes='0'}
 stage.dataset.walkPosition=camera.position.toArray().map(x=>x.toFixed(2)).join(',');stage.dataset.music=music.paused?'paused':'playing';renderer.render(scene,camera)}
 music.onended=()=>{winding=0;if(enabled()&&selected?.mode==='music')feedback('发条音乐盒','乐曲结束，再滚动滚轮可以重播。')};
 const bear=objects.find(o=>o.name==='旧熊'),writing=objects.find(o=>o.name==='书桌');
 const bearHome=bear.home.clone();
 function deskView(active){
  bear.home.copy(bearHome);
  bear.g.position.copy(bear.home);bear.g.scale.copy(bear.rest);
  if(!active)return;
  bear.g.position.copy(writing.g.localToWorld(V(.14,1.08,.04)));bear.home.copy(bear.g.position);bear.g.scale.setScalar(.62);
  camera.position.copy(writing.g.localToWorld(V(.58,1.62,1.45)));
  aim=pointOf(bear);const d=aim.clone().sub(camera.position);
  yaw=Math.atan2(-d.x,-d.z);pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));
  renderer.shadowMap.needsUpdate=true;
 }
 reset();review=reviewRoom(new URLSearchParams(location.search).get('review'),scene,objects,camera,canvas,()=>{clearFlock();aim=null;path=[]});return {render,reset,deskView,hitBear(e){return pick(e)?.o===bear},open(){held.clear();panel.hidden=!panel.hidden},pause(){held.clear();press=null;wasPlaying=!music.paused;music.pause()},resume(){if(wasPlaying){music.play().catch(()=>{});wasPlaying=false}},mute(value){music.muted=value},leave(){held.clear();clearSong();clearFlock();panel.hidden=hoverLabel.hidden=true},count:objects.length};
}







