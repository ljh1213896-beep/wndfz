import * as T from 'three';
import {finish,turned} from './joinery.js';
const v=(x,y,z)=>new T.Vector3(x,y,z);
function pipe(g,points,r,material){const m=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>v(...p))),18,r,8,false),material);g.add(m);return m}
function glow(g,x,y,z,scale){
 const c=document.createElement('canvas');c.width=c.height=96;const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(48,48,0,48,48,48);
 grad.addColorStop(0,'rgba(255,231,169,.85)');grad.addColorStop(.12,'rgba(255,198,107,.46)');grad.addColorStop(.40,'rgba(246,148,56,.12)');grad.addColorStop(1,'rgba(244,137,53,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,96,96);
 const m=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false,blending:T.AdditiveBlending}));m.raycast=()=>{};m.position.set(x,y,z);m.scale.setScalar(scale);g.add(m);return m
}
function leafMesh(g){
 const points=[],indices=[],colors=[],green=new T.Color();
 const stem=finish(null,0x665a31),origin=.26;
 for(let j=0;j<9;j++){const angle=j*2.39,drip=j%3===0;
 const strand=[];for(let k=0;k<8;k++){const t=k/7,r=.08+t*(drip?.43:.31);strand.push([r*Math.cos(angle)+.05*Math.sin(t*5),origin+(drip?.37*Math.sin(t*2.9)-.81*t*t:.10+.40*t),r*Math.sin(angle)+.03*Math.cos(t*5)])}pipe(g,strand,.008,stem);
 for(let k=1;k<8;k++){const [x,y,z]=strand[k],a=angle+((k%2)*2-1)*.75,base=points.length/3,len=.18+.065*Math.cos(k*j),w=.088+.019*Math.sin(j);
 for(let s=0;s<=9;s++){const t=s/9,breadth=w*Math.pow(Math.sin(t*Math.PI),.63);for(let l=-1;l<=1;l++){
 const bend=t*len;points.push(x+Math.cos(a)*bend-Math.sin(a)*breadth*l,y+.035*Math.sin(t*Math.PI)-bend*.38-.036*Math.abs(l)*Math.sin(t*Math.PI),z+Math.sin(a)*bend+Math.cos(a)*breadth*l);
 green.setHSL(.207+.018*Math.sin(j+k),.38,l===0?.29:.16+.06*Math.sin(k+s));colors.push(green.r,green.g,green.b)}
 if(s>0)for(let l=0;l<2;l++){let i=base+s*3+l;indices.push(i-3,i-2,i,i-2,i+1,i)}
 }}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();g.add(new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.55,side:T.DoubleSide})))
}
export function finishObjects({objects,architecture,box,ball,cyl,chair,object}){
 const f=name=>objects.find(o=>o.name===name),wood=0x68462e,gold=finish(null,0xaa8354,1,1,.34,.52),porcelain=finish(null,0xf1e9cf,1,1,.19),glass=finish(null,0x75523d,1,1,.20);
 const plant=f('盆栽').g;plant.clear();turned(plant,0,0,0,[[.105,.01],[.12,.02],[.16,.198],[.179,.212],[.181,.252],[.166,.26],[.151,.235]],finish(null,0x847347,1,1,.47));leafMesh(plant);
 // The bread group contains both sliced toast and pinched steamed buns.
 const buns=f('面包').g;buns.clear();
 for(let j=0;j<3;j++){const shape=new T.Shape();shape.moveTo(-.14,0);shape.lineTo(.14,0);shape.lineTo(.14,.15);shape.bezierCurveTo(.20,.23,.085,.28,0,.252);shape.bezierCurveTo(-.10,.28,-.20,.24,-.14,.15);shape.closePath();
 const slice=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.036,bevelEnabled:true,bevelThickness:.009,bevelSize:.008,bevelSegments:3,curveSegments:12}),[finish(null,0xe0bb82),finish(null,0xa96e39)]);slice.position.set(-.16+j*.02,.02+j*.04,-.10);slice.rotation.set(-1.27,0,.12+j*.09);buns.add(slice)}
 for(let j=0;j<2;j++){const geo=new T.SphereGeometry(.117,40,26),p=geo.attributes.position;for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i),h=(y+.117)/.234,a=Math.atan2(z,x),g=1-.16*Math.pow(h,2.6)*(.5+.5*Math.cos(a*8));p.setXYZ(i,x*g,y*.78+Math.pow(h,5)*.023,z*g)}geo.computeVertexNormals();let b=new T.Mesh(geo,porcelain);b.position.set(.11+j*.16,.075,-.085+j*.08);buns.add(b)}
 const mug=f('搪瓷杯').g;turned(mug,0,0,0,[[.143,.256],[.147,.260],[.145,.272],[.139,.274]],finish(null,0x935343,1,1,.31));
 const vessel=f('碗碟').g;for(let j=0;j<2;j++)turned(vessel,0,-j*.012,0,[[.21,.011],[.32,.027],[.355,.04],[.35,.048],[.20,.024]],porcelain);
 for(let j=0;j<2;j++)pipe(vessel,[[.27+j*.023,.07,-.23],[.30+j*.023,.073,.09],[.32+j*.023,.080,.25]],.008,glass);
 const lamp=f('吊灯'),body=lamp.g;body.children.filter(m=>m.isMesh&&m.geometry.type==='CylinderGeometry'&&m.position.y===-.5).forEach(m=>m.visible=false);
 turned(body,0,-.63,0,[[.0,.15],[.063,.15],[.068,.105],[.165,.07],[.30,.0],[.307,-.012],[.297,-.022],[.15,.046],[.04,.078]],gold);
 const bulb=ball(body,0,-.68,0,.058,.089,.058,0xffe7b5);bulb.material=new T.MeshBasicMaterial({color:0xffe2a1});lamp.glow=glow(body,0,-.68,0,.85);
 for(const n of ['台灯','壁灯']){const o=f(n),pos=n==='台灯'?[.08,.39,.03]:[0,-.16,.42];const b=ball(o.g,...pos,.036,.048,.036,0xffe8ad);b.material=new T.MeshBasicMaterial({color:0xffe1a0});o.glow=glow(o.g,...pos,.60)}
 const door=f('后门').door;const pane=new T.Mesh(new T.BoxGeometry(.95,.86,.023),finish('door-panes',0xd4e1ec));pane.position.set(.56,1.66,.134);door.add(pane);
 for(let i=0;i<=3;i++)box(door,.08+i*.32,1.66,.15,.025,.89,.033,wood);
 for(let i=0;i<=3;i++)box(door,.56,1.23+i*.29,.15,1,.026,.035,wood);
 const tv=f('老电视');tv.screen.material=finish('crt-glass',0xe6e3d8,1,1,.23,.15);
 const clock=f('音乐盒');for(let i=0;i<16;i++)box(clock.g,-.16+i*.017,.19,.10,.009,.009,.091,0xc3b188,'');
 const rear=f('阁楼').g;for(const s of [-1,1]){const beam=box(rear,s*1.21,1.64,-.98,2.6,.15,.17,wood);beam.rotation.z=-s*.435}
 // Tuned to the 4-seat family dining arrangement in the source.
 object('桌旁木椅',-1.05,0,-1.04,g=>{chair(g);g.rotation.y=-1.28},'chair',true);
 const cupboard=f('柜子').g;for(let j=0;j<5;j++){let book=box(cupboard,-.32+j*.055,1.83,0,.30,.047,.26,[0x806447,0x4c5d59,0x80694e][j%3]);book.position.y+=j*.052;book.rotation.y=.045*Math.sin(j)}
 const basket=object('竹篓',3.96,0,-3.96,g=>{
 const wicker=finish('oak-patina',0xf0cd9c,6,4,.76);turned(g,0,0,0,[[.19,.01],[.22,.04],[.28,.49],[.27,.51],[.257,.49],[.199,.045]],wicker);
 for(let j=0;j<16;j++){const a=j*Math.PI/8;pipe(g,[[.20*Math.cos(a),.025,.20*Math.sin(a)],[.242*Math.cos(a),.24,.242*Math.sin(a)],[.277*Math.cos(a),.50,.277*Math.sin(a)]],.007,wicker)}
 for(let j=0;j<19;j++){let h=.03+j*.025;const ring=new T.Mesh(new T.TorusGeometry(.209+h*.137,.0075,5,42),wicker);ring.rotation.x=Math.PI/2;ring.position.y=h;g.add(ring)}
 pipe(g,[[-.27,.47,0],[-.23,.70,0],[0,.76,0],[.23,.70,0],[.27,.47,0]],.015,wicker)
 },'lift',true);
}
