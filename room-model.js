import {fittings} from './fittings.js';
import * as T from 'three';
import {softenFurniture} from './bevel.js';
import {finishObjects} from './household.js';
import {finish,turned,bentwood,drape,wallFinish,enrich} from './joinery.js';
const v=(x,y,z)=>new T.Vector3(x,y,z);
const wood=0x905632,dark=0x50301e,honey=0xbb8150,cream=0xf1dcb2,blue=0x467c8a,red=0xb74532,metal=0xb5a486;
const tex=new T.TextureLoader(),maps={};
for(const k of ['wood','plaster','linen','floor']){const m=tex.load('plates/'+k+'.jpg');m.wrapS=m.wrapT=T.RepeatWrapping;m.colorSpace=T.SRGBColorSpace;m.anisotropy=8;maps[k]=m}
const mats=new Map(),cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,24,14);
function mat(c,type=''){const key=c+type;if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:c,map:maps[type]||null,roughness:.82,side:T.DoubleSide}));return mats.get(key)}
function mesh(g,geo,c,x,y,z,type){const m=new T.Mesh(geo,mat(c,type));g.add(m);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;return m}
function box(g,x,y,z,w,h,d,c=wood,type='wood'){const m=mesh(g,cube,c,x,y,z,type);m.scale.set(w,h,d);return m}
function ball(g,x,y,z,a,b,d,c,type){const m=mesh(g,sphere,c,x,y,z,type);m.scale.set(a,b,d);return m}
function cyl(g,x,y,z,a,b,h,c,n=28){return mesh(g,new T.CylinderGeometry(a,b,h,n),c,x,y,z)}
function rod(g,a,b,r,c=wood){const d=v(...b).sub(v(...a)),m=cyl(g,0,0,0,r,r,d.length(),c,10);m.position.copy(v(...a).addScaledVector(d,.5));m.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());return m}
function label(g,text,x,y,z,w,h,bg='#ded3b5',fg='#5b392d'){const c=document.createElement('canvas');c.width=512;c.height=256;const ctx=c.getContext('2d');ctx.fillStyle=bg;ctx.fillRect(0,0,512,256);ctx.fillStyle=fg;ctx.textAlign='center';ctx.font='bold 75px SimSun,serif';ctx.fillText(text,256,155,485);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:t}));m.position.set(x,y,z);g.add(m);return m}
function table(g,w,h,d){box(g,0,h,0,w,.1,d);for(const x of [-1,1])for(const z of [-1,1])box(g,x*(w/2-.10),h/2,z*(d/2-.09),.085,h,.085,dark)}
function chair(g,rock=false){
 if(rock){bentwood(g);return}
 table(g,.65,.52,.66);
 for(let i=0;i<5;i++){const rail=box(g,-.26+i*.13,.865,-.313,.055,.68,.038,honey);rail.rotation.x=-.23}
 for(let s of [-1,1])rod(g,[s*.302,.48,-.22],[s*.302,1.20,-.39],.030,wood)
}
function crane(color){const g=new T.Group();function fold(points,c){const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));geo.computeVertexNormals();return mesh(g,geo,c,0,0,0)}
 const a=[0,.04,.16],b=[0,.09,-.2],c=[.075,0,0],d=[-.075,0,0];fold([a,b,c],color);fold([b,a,d],color);
 g.userData.wings=[fold([a,c,[.38,.24,-.11]],color),fold([d,a,[-.38,.24,-.11]],color)];
 fold([a,[0,.32,.28],c],color);fold([[0,.32,.28],[0,.24,.40],[.018,.23,.25]],color);fold([b,d,[0,.26,-.39]],color);return g}
export function buildRoom(){
 const scene=new T.Scene();scene.background=new T.Color(0x24384b);scene.fog=new T.FogExp2(0x615548,.025);
 const architecture=new T.Group();scene.add(architecture);const objects=[],blockers=[];
 function object(name,x,y,z,build,mode='tilt',solid=false){const g=new T.Group();g.position.set(x,y,z);scene.add(g);const o={name,g,mode,phase:99,on:false};g.userData.owner=o;objects.push(o);build(g,o);if(solid){g.updateMatrixWorld(true);blockers.push(new T.Box3().setFromObject(g).expandByScalar(.21))}return o}
 function wall(x,y,z,w,h,d){const m=box(architecture,x,y,z,w,h,d,0xc8b392,'plaster');wallFinish(m);return m}
 const floor=box(architecture,0,-.08,.2,13,.16,11,0x9a8570,'floor');floor.material=finish('polished-floor',0xd9c6b6,1.75,1.5,.32,.11);floor.material.bumpMap=floor.material.map;floor.material.bumpScale=.012;
 wall(-6.45,2.5,0,.16,5,11);wall(6.45,2.5,0,.16,5,11);wall(0,2.5,5.58,13,5,.14);wall(0,4.96,0,13,.12,11);
 wall(-5.65,2.45,-5,1.6,5,.22);wall(2.35,2.45,-5,8.2,5,.22);wall(-3.3,.54,-5,3.15,1.08,.22);wall(-3.3,4.43,-5,3.15,1.14,.22);
 for(let z of [-4.8,-1.6,1.6,4.9])box(architecture,0,4.79,z,13,.22,.16,dark);
 for(let x of [-6.3,6.3])box(architecture,x,.11,.1,.12,.22,10.9,dark);
 const sky=tex.load('./scene-assets/snow-yard.jpg');sky.colorSpace=T.SRGBColorSpace;const beyond=new T.Mesh(new T.PlaneGeometry(6.1,4.7),new T.MeshBasicMaterial({map:sky,color:0xbac5e8}));beyond.position.set(-4.01,2.38,-8.45);scene.add(beyond);
 object('旧窗与窗帘',-3.3,1.08,-4.92,(g,o)=>{for(let x of [-1.56,0,1.56])box(g,x,1.4,0,.08,2.82,.13,dark);for(let y of [0,1.35,2.8])box(g,0,y,0,3.22,.08,.15,dark);box(g,0,-.05,.08,3.48,.13,.46,honey);
 o.panels=[];for(let s of [-1,1]){const curtain=new T.Group();g.add(curtain);curtain.position.set(s*1.65,0,.20);const cloth=new T.PlaneGeometry(1,1,42,46),pos=cloth.attributes.position;
 for(let i=0;i<pos.count;i++){let u=pos.getX(i)+.5,t=pos.getY(i)+.5;let gather=.33+.70*Math.min(1,Math.abs(t-.33)*2.8);
 pos.setXYZ(i,-s*u*.60*gather+.025*Math.sin(t*5),-.12+t*3.14+.025*Math.cos(u*32)*(1-t),(.04+.05*gather)*Math.sin(u*36)+.055*Math.sin(t*5))}
 cloth.computeVertexNormals();const panel=mesh(curtain,cloth,0xd8b695,0,0,0,'linen');panel.material=finish('curtain-floral',0xffe5c4,2,6,.95);o.panels.push(curtain)}},'curtain');
 object('餐桌',-2.65,0,-.80,(g)=>{table(g,2.65,1.0,1.48);drape(g,2.67,1.51,1.072,.31,finish('bouquet',0xf7dfc9,8,5));},'tilt',true);
 for(let [name,x,z,r] of [['餐椅',-3.18,.34,Math.PI],['窗边木椅',-2.5,-1.99,0],['书桌椅',.15,-3.07,Math.PI]])object(name,x,0,z,g=>{chair(g);g.rotation.y=r},'chair',true);
 object('摇椅',3.38,0,-1.62,g=>{chair(g,true);g.scale.setScalar(1.35);g.rotation.y=-.42},'chair',true);
 object('书桌',.08,0,-4.26,g=>{table(g,2.35,1.03,.98);box(g,.59,.85,0,.86,.25,.86,honey);ball(g,.59,.85,.45,.05,.035,.025,metal)},'tilt',true);
 object('阁楼木梯',1.76,0,-3.73,(g)=>{for(const s of [-1,1])rod(g,[s*.37,0,.85],[s*.37,2.64,-.2],.063);for(let j=1;j<=9;j++){let y=j*.275;rod(g,[-.37,y,.85-y*.40],[.37,y,.85-y*.40],.045,honey)}},'ladder');
 object('阁楼',4.09,2.62,-3.68,g=>{box(g,0,0,0,4.68,.22,2.7,dark);for(let j=0;j<13;j++)box(g,-1.50+j*.31,.29,1.31,.045,.53,.045,honey);box(g,.36,.57,1.31,3.87,.07,.07,honey)},'ladder');
 object('小床',3.08,2.77,-4.02,g=>{table(g,1.66,.28,1.28);box(g,0,.40,0,1.68,.22,1.27,0xab7b68,'linen');box(g,-.32,.55,.12,.97,.12,1.06,0x9e5850,'linen')},'bed');
 object('枕头',3.72,3.31,-4.04,g=>ball(g,0,0,0,.27,.11,.48,cream,'linen'),'squash');
 object('柜子',5.63,0,-3.75,(g,o)=>{box(g,0,.9,0,1.26,1.8,.78);o.door=new T.Group();g.add(o.door);o.door.position.set(-.58,0,.41);box(o.door,.58,.86,0,1.15,1.62,.07,honey);ball(o.door,1,.89,.07,.05,.05,.04,metal)},'cabinet',true);
 object('老电视',5.0,2.76,-3.55,(g,o)=>{box(g,0,.48,0,1.4,.96,.82,dark);box(g,-.13,.49,.415,1.02,.74,.06,0x241e1b,'');o.screen=box(g,-.13,.49,.448,.92,.64,.032,0x536c70,'');for(let j=0;j<8;j++)box(g,.52,.17+j*.029,.424,.23,.008,.015,metal,'');for(let y of [.32,.62])cyl(g,.54,y,.46,.07,.07,.04,metal).rotation.x=Math.PI/2;rod(g,[-.05,.97,0],[-.48,1.49,-.1],.011,metal)},'tv');
 object('音乐盒',.62,1.11,-4.04,(g,o)=>{box(g,0,.085,0,.5,.17,.32,0x8c502d);o.lid=box(g,0,.24,-.15,.51,.28,.04,honey);cyl(g,0,.19,0,.11,.11,.25,0xb79a57).rotation.z=Math.PI/2;o.key=rod(g,[.25,.1,0],[.38,.1,0],.023,metal);rod(o.key,[0,.05,-.08],[0,.05,.08],.025,metal)},'music');
 object('千纸鹤',-1.78,1.10,-.58,g=>{g.add(crane(0xe35e4b))},'crane');
 object('搪瓷杯',-3.31,1.08,-.46,g=>{turned(g,0,0,0,[[.103,0],[.121,.014],[.136,.251],[.146,.259],[.146,.273],[.132,.275],[.124,.251],[.115,.038]],finish(null,0xecd9b9,1,1,.27));cyl(g,0,.245,0,.128,.128,.003,0x745135);mesh(g,new T.TorusGeometry(.088,.024,10,24),cream,.16,.15,0)},'steam');
 object('牛奶',-3.47,1.08,-1.1,g=>{box(g,0,.17,0,.17,.34,.14,0xe9e1c7,'');label(g,'牛奶',0,.17,.073,.16,.12,'#fbecd1','#455f8e')},'lift');
 object('碗碟',-2.54,1.08,-.75,g=>{turned(g,0,0,0,[[.13,.006],[.24,.012],[.35,.040],[.36,.047],[.34,.055],[.21,.026],[0,.022]],finish(null,cream,1,1,.26));turned(g,.18,.038,-.22,[[.065,0],[.08,.018],[.14,.11],[.16,.14],[.152,.146],[.132,.105],[.073,.02]],finish(null,0xf1dec4,1,1,.25))},'lift');
 object('面包',-2.62,1.14,-.69,g=>{for(let i=0;i<3;i++)ball(g,-.16+i*.13,.065,0,.10,.08,.13,0xce8f4e)},'squash');
 object('矮柜',-5.58,0,-2.48,g=>{box(g,0,.59,0,1.18,1.18,.89);box(g,0,1.21,0,1.26,.075,.95,honey)},'tilt',true);
 object('红暖壶',-5.56,1.25,-2.48,g=>{turned(g,0,0,0,[[.115,0],[.15,.013],[.156,.05],[.143,.07],[.139,.54],[.148,.56],[.141,.585],[.097,.607],[.095,.662],[.108,.671],[.101,.702],[.078,.73],[0,.734]],finish(null,0xac6042,1,1,.31,.43));const decor=mesh(g,new T.CylinderGeometry(.141,.143,.32,48,1,true,-.65,1.3),cream,0,.31,0);decor.material=finish('thermos-flower',0xf5dcc6,1,1,.32);mesh(g,new T.TorusGeometry(.135,.025,12,22),red,.14,.37,0)},'tilt');
 object('盆栽',-5.79,1.25,-2.74,g=>{cyl(g,0,.13,0,.17,.11,.25,0xb66342);for(let i=0;i<18;i++){const a=i*2.4,y=.38+i*.018,r=.21+.07*Math.sin(i);rod(g,[0,.22,0],[r*Math.cos(a),y,r*Math.sin(a)],.009,0x566441);const l=ball(g,r*Math.cos(a),y,r*Math.sin(a),.16,.028,.085,i%2?0x63804c:0x789450);l.rotation.y=-a}},'sway');
 object('台灯',-.67,1.08,-4.4,(g,o)=>{cyl(g,0,.03,0,.17,.18,.06,dark);rod(g,[0,0,0],[.08,.47,0],.024,metal);cyl(g,.08,.48,0,.085,.22,.17,0xdbb568);o.light=new T.PointLight(0xffb875,5,5);o.light.position.set(.08,.39,.06);g.add(o.light)},'lamp');
 object('星空灯',2.64,3.31,-3.92,(g,o)=>{cyl(g,0,0,0,.14,.16,.07,blue);ball(g,0,.13,0,.15,.14,.15,0xbba5be);o.light=new T.PointLight(0x9697ff,0,4);g.add(o.light)},'lamp');
 object('旧熊',3.34,3.36,-4.16,g=>{ball(g,0,.18,0,.16,.22,.13,honey,'linen');ball(g,0,.48,0,.17,.16,.14,honey,'linen');for(let s of [-1,1]){ball(g,s*.13,.60,0,.072,.07,.06,honey);ball(g,s*.15,.23,.04,.075,.11,.07,honey);ball(g,s*.10,.07,.095,.085,.07,.1,honey);ball(g,s*.064,.50,.13,.018,.018,.017,dark)}ball(g,0,.44,.145,.06,.034,.03,dark)},'lift');
 object('雨靴',-5.08,0,.49,g=>{for(let s of [-1,1]){cyl(g,s*.14,.22,0,.11,.095,.44,blue);ball(g,s*.14,.068,.07,.11,.068,.19,blue);cyl(g,s*.14,.445,0,.093,.093,.009,dark)}},'jump');
 object('收音机',5.65,1.84,-3.67,g=>{box(g,0,.19,0,.68,.38,.22,dark);for(let i=0;i<12;i++)box(g,-.28+i*.032,.18,.12,.015,.26,.015,metal,'');label(g,'FM',.19,.23,.116,.19,.09);rod(g,[.24,.38,0],[.51,.75,0],.009,metal)},'tune');
 object('电风扇',4.65,0,-2.55,(g,o)=>{cyl(g,0,.07,0,.26,.31,.12,0x54756d);rod(g,[0,.1,0],[0,.99,0],.044,metal);o.rotor=new T.Group();o.rotor.position.y=1;g.add(o.rotor);for(let i=0;i<3;i++){const a=i*2.094,l=ball(o.rotor,.15*Math.cos(a),.15*Math.sin(a),0,.19,.08,.034,0x729d92);l.rotation.z=a}for(let j=1;j<=4;j++)mesh(g,new T.TorusGeometry(j*.085,.008,6,40),metal,0,1,.07)},'fan',true);
 object('座机',5.68,1.83,-4.04,(g,o)=>{box(g,0,.05,0,.41,.1,.35,0x465951,'');o.handset=box(g,0,.16,-.05,.46,.085,.09,0x273c36,'');for(let i=0;i<9;i++)box(g,(i%3-1)*.055,.11,.015+Math.floor(i/3)*.045,.04,.01,.027,cream,'')},'phone');
 object('挂历',-5.37,2.12,-4.84,(g,o)=>{box(g,0,0,0,.61,.84,.045,cream,'');o.page=label(g,'十一月',0,.05,.026,.57,.54);box(g,0,.35,.03,.61,.13,.028,red,'')},'calendar');
 object('漫画',-.39,1.10,-3.99,g=>{box(g,0,.024,0,.34,.05,.44,0x447287,'');let l=label(g,'漫画',0,.054,0,.29,.27,'#688691','#fff2cc');l.rotation.x=-Math.PI/2},'open');
 object('文具',-.95,1.11,-4.04,g=>{cyl(g,0,.09,0,.083,.068,.18,blue);for(let j=0;j<7;j++)rod(g,[.014*j-.04,.09,0],[.024*j-.06,.29+j%3*.035,.03],.009,[red,honey,blue][j%3])},'tilt');
 object('磁性画板',-.78,1.10,-3.88,(g,o)=>{box(g,0,.025,0,.34,.05,.27,red,'');o.pad=box(g,0,.054,0,.276,.012,.20,0xbac2ac,'')},'draw');
 object('东南西北折纸',-1.96,1.09,-1.25,g=>{for(let i=0;i<4;i++)cyl(g,(i%2-.5)*.105,.06,(Math.floor(i/2)-.5)*.105,0,.095,.12,[red,blue,cream,honey][i],4)},'fold');
 object('魔尺',.94,1.10,-4.33,g=>{for(let j=0;j<9;j++){let b=box(g,j*.036-.13,.04+Math.max(0,j-5)*.035,0,.05,.051,.055,j%2?cream:blue,'');b.rotation.z=.35}},'fold');
 object('玩偶',5.57,2.78,-3.05,g=>{ball(g,0,.10,0,.10,.13,.08,red);ball(g,0,.29,0,.10,.10,.09,cream);for(let s of [-1,1])ball(g,s*.04,.30,.078,.011,.013,.01,dark)},'jump');
 object('书柜',-5.74,0,2.82,g=>{for(let s of [-1,1])box(g,s*.60,.92,0,.07,1.84,.5);for(let j=0;j<4;j++){box(g,0,j*.56+.05,0,1.25,.065,.53);for(let i=0;i<7&&j<3;i++)box(g,-.46+i*.12,j*.56+.26,.025,.08,.31+(i%3)*.06,.32,[red,blue,honey][i%3])}},'tilt',true);
 // Exposed timber, the door below the loft and a stocked display cupboard.
 for(const x of [2.0,6.14]){box(architecture,x,1.31,-2.46,.15,2.62,.15,dark);box(architecture,x,3.70,-4.84,.14,2.20,.17,dark)}
 for(let j=0;j<6;j++)box(architecture,2.24+j*.68,2.48,-3.65,.09,.22,2.65,dark);
 object('后门',3.51,0,-4.78,(g,o)=>{box(g,0,1.24,-.04,1.32,2.48,.09,dark);
 o.door=new T.Group();o.door.position.x=-.58;g.add(o.door);box(o.door,.57,1.17,.03,1.13,2.34,.12,0x785338);
 for(let y of [.61,1.55])box(o.door,.56,y,.1,.9,.73,.035,0x986b44);
 ball(o.door,1.01,1.1,.16,.045,.05,.04,metal)},'cabinet');
 for(let i=0;i<6;i++){const b=objects.find(o=>o.name==='书桌').g;box(b,-.82+i*.093,1.28,-.31,.065,.34+(i%3)*.08,.20,[0x66594b,0x884e3b,0x4e696b][i%3],'')}
 const cabinet=objects.find(o=>o.name==='柜子').g;
 for(let i=0;i<2;i++)box(cabinet,0,.52+i*.57,.45,1.03,.035,.018,dark);
 const calendar=objects.find(o=>o.name==='挂历');const cal=tex.load('plates/calendar.jpg');cal.colorSpace=T.SRGBColorSpace;calendar.page.material.map=cal;calendar.page.scale.set(1,1.43,1);
 const spot=new T.SpotLight(0xffbd78,34,15,.63,.48,1.5);spot.position.set(-4,3.5,-4.85);spot.target.position.set(-2.8,0,1.2);scene.add(spot,spot.target);
 const sun=new T.DirectionalLight(0xffdbab,2.6);sun.position.set(-4,5,2);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8});sun.shadow.bias=-.0007;scene.add(sun,new T.HemisphereLight(0xf3e4cc,0x908879,1.14));
 object('吊灯',0,4.78,-.65,(g,o)=>{rod(g,[0,0,0],[0,-.45,0],.016,dark);cyl(g,0,-.5,0,.085,.31,.15,0xdba24f);ball(g,0,-.59,0,.069,.09,.069,0xffe0a2);o.light=new T.SpotLight(0xffce91,52,14,1.21,.81,1.55);o.light.position.y=-.74;o.light.target.position.y=-4;o.light.castShadow=true;o.light.shadow.mapSize.set(1024,1024);o.light.shadow.bias=-.001;o.light.shadow.normalBias=.015;g.add(o.light,o.light.target)},'lamp');
 enrich({architecture,objects,scene,box,ball,rod,cyl,object});
 finishObjects({objects,architecture,box,ball,cyl,chair,object});
 fittings(objects);
 softenFurniture(objects);
 return {scene,floor,objects,blockers,crane};
}

