import * as T from '../../vendor/three.module.min.js';

export const meetings = [
  {name:'雾之灵 Kiri', x:-1.3, z:-7, notes:[0,2,1], line:'雾藏住了前面的路。留心我唱的三个音，它们能把你带过去。'},
  {name:'树之灵 Miki', x:2.8, z:-17, notes:[1,3,2,1], line:'雨打在老树上时，我记住了这几下。要不要跟我合奏？'},
  {name:'鸟之灵 Tori', x:-2.4, z:-27, notes:[2,0,1,3,2], line:'鸟鸣最轻的那一声很容易漏掉。你先听完，再唱给我。'},
];
export const clearing = {x:.1,z:-36.5};
export const trail = new T.CatmullRomCurve3([
  [0,8],[0,2],[-1.5,-7],[2.7,-17],[-2.5,-27],[.1,-36.5],[.1,-45],
].map(([x,z])=>new T.Vector3(x,0,z)));

function mesh(parent,geometry,material,x=0,y=0,z=0){
  const part=new T.Mesh(geometry,material);
  part.position.set(x,y,z);
  parent.add(part);
  return part;
}
const paint=(color)=>new T.MeshStandardMaterial({color,roughness:.93});
const lightPaint=(color)=>new T.MeshBasicMaterial({color,toneMapped:false});

function softDisc(){
  const c=document.createElement('canvas');c.width=c.height=96;
  const ink=c.getContext('2d'),gradient=ink.createRadialGradient(48,48,0,48,48,47);
  gradient.addColorStop(0,'#ffffff');
  gradient.addColorStop(.24,'#ffffffbd');
  gradient.addColorStop(.51,'#ffffff52');
  gradient.addColorStop(1,'#ffffff00');
  ink.fillStyle=gradient;ink.fillRect(0,0,96,96);
  return new T.CanvasTexture(c);
}
const haloMap=softDisc();
function blush(parent,color,x,y,z,size,opacity){
  const halo=new T.Sprite(new T.SpriteMaterial({
    color,map:haloMap,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending
  }));
  halo.position.set(x,y,z);halo.scale.setScalar(size);
  parent.add(halo);
  return halo;
}
export function makePrince(){
  const body=new T.Group();
  const coat=paint('#578386'),trim=paint('#a4c4ae'),trousers=paint('#40545d');
  const gold=paint('#dca951'),bright=paint('#e7b75b'),skin=paint('#efbe99');
  const blushTone=paint('#c78378'),dark=paint('#4d3540'),leather=paint('#5b4542');
  const scarfMat=new T.MeshStandardMaterial({color:'#f0bd5a',roughness:.78,side:T.DoubleSide});
  const soft=new T.SphereGeometry(1,26,18);
  const egg=(parent,material,position,scale)=>{
    const part=mesh(parent,soft,material,...position);
    part.scale.set(...scale);
    return part;
  };
  function line(parent,points,radius,material){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    return mesh(parent,new T.TubeGeometry(curve,14,radius,6,false),material,0,0,0);
  }
  const jacket=new T.LatheGeometry([
    new T.Vector2(.0,-.30),new T.Vector2(.28,-.30),new T.Vector2(.30,-.24),
    new T.Vector2(.27,-.09),new T.Vector2(.23,.17),new T.Vector2(.24,.24),
    new T.Vector2(.18,.29),new T.Vector2(.0,.29),
  ],28);
  mesh(body,jacket,coat,0,.75,0).scale.z=.69;
  mesh(body,new T.CapsuleGeometry(.092,.095,6,14),skin,0,1.07,-.005);
  line(body,[[0,.93,.174],[.015,.69,.17],[.03,.46,.19]],.008,trim);
  line(body,[[-.166,.93,.119],[-.11,.72,.170],[.039,.57,.177],[.159,.49,.121]],.021,leather);
  const pocket=egg(body,leather,[.18,.55,.116],[.112,.126,.066]);
  pocket.rotation.z=-.20;
  egg(body,bright,[.212,.578,.168],[.022,.022,.012]);
  for(const y of [.64,.77,.9])egg(body,gold,[.035,y,-.167],[.017,.017,.011]);

  egg(body,skin,[0,1.40,-.016],[.318,.316,.267]);
  for(const side of [-1,1]){
    const ear=egg(body,skin,[side*.305,1.37,-.012],[.068,.093,.055]);
    ear.rotation.z=-side*.12;
    egg(body,blushTone,[side*.312,1.371,-.053],[.031,.048,.012]);
    const eye=egg(body,dark,[side*.117,1.402,-.264],[.033,.044,.014]);
    eye.rotation.z=side*.094;
    egg(body,trim,[side*.12-.009,1.419,-.277],[.008,.009,.004]);
    line(body,[[side*.071,1.478,-.261],[side*.112,1.491,-.263],[side*.154,1.480,-.249]],.009,leather);
    const cheek=egg(body,blushTone,[side*.202,1.33,-.223],[.046,.023,.009]);
    cheek.rotation.y=side*.37;
  }
  egg(body,skin,[0,1.342,-.276],[.035,.032,.035]);
  line(body,[[-.028,1.274,-.241],[0,1.267,-.249],[.032,1.274,-.241]],.006,blushTone);

  const hairShape=new T.SphereGeometry(1,32,20);
  const pos=hairShape.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const taper=1+.10*Math.sin(x*6.5+z*2.0)*Math.max(0,y);
    pos.setXYZ(i,x*.336*taper,y*.252+.035*Math.sin(x*6.5)*Math.max(0,y),z*.282);
  }
  hairShape.computeVertexNormals();
  mesh(body,hairShape,gold,0,1.514,.072);
  const locks=[
    [-.20,1.60,-.157,.14,.13,.125,.6],
    [-.076,1.66,-.16,.18,.14,.124,.48],
    [.08,1.68,-.153,.18,.135,.11,.60],
    [.222,1.627,-.114,.118,.13,.107,.63],
    [.085,1.725,.020,.19,.152,.137,.61],
    [-.19,1.58,.105,.148,.16,.166,.17],
  ];
  locks.forEach(([x,y,z,w,h,d,tilt],i)=>{
    const lock=egg(body,i%2===0?gold:bright,[x,y,z],[w,h,d]);
    lock.rotation.z=tilt;lock.rotation.y=.23;
  });

  const wrap=mesh(body,new T.TorusGeometry(.175,.047,9,32),scarfMat,0,1.099,0);wrap.rotation.x=Math.PI/2;
  egg(body,scarfMat,[.143,1.088,.114],[.071,.057,.055]);
  const scarf=new T.Group();scarf.position.set(.145,1.09,.137);body.add(scarf);
  for(const [x,length,width] of [[0,.55,.127],[.09,.41,.097]]){
    const tail=new T.PlaneGeometry(width,length,5,12).translate(x,-length/2,0);
    const vertices=tail.attributes.position;
    for(let i=0;i<vertices.count;i++){
      const h=-vertices.getY(i)/length;
      vertices.setZ(i,.098*Math.sin(h*2.7)+.026*Math.sin(vertices.getX(i)*19+h*8));
      vertices.setX(i,vertices.getX(i)+Math.sin(h*2.2)*.105);
    }
    tail.computeVertexNormals();mesh(scarf,tail,scarfMat,0,0,0);
  }
  const arms=[],legs=[];
  for(const side of [-1,1]){
    const arm=new T.Group();arm.position.set(side*.234,.935,0);body.add(arm);
    const sleeve=mesh(arm,new T.CapsuleGeometry(.082,.193,8,16),coat,side*.037,-.117);
    sleeve.rotation.z=side*.19;
    egg(arm,trim,[side*.064,-.251,0],[.065,.045,.064]);
    egg(arm,skin,[side*.067,-.298,-.016],[.065,.080,.057]);
    arms.push(arm);
    const leg=new T.Group();leg.position.set(side*.126,.48,0);body.add(leg);
    mesh(leg,new T.CapsuleGeometry(.097,.225,6,16),trousers,0,-.18,0);
    egg(leg,leather,[0,-.393,-.042],[.111,.091,.145]);
    egg(leg,dark,[0,-.448,-.043],[.115,.035,.15]);
    legs.push(leg);
  }
  return {body,scarf,arms,legs};
}

function makeCrown(){
  const group=new T.Group();
  const gold=new T.MeshStandardMaterial({color:0xe9bb62,metalness:.58,roughness:.35,emissive:0x6d3d13,emissiveIntensity:.53,side:T.DoubleSide});
  const vertices=[],faces=[];
  for(let i=0;i<=20;i++){
    const a=i*Math.PI*2/20,c=Math.cos(a),s=Math.sin(a);
    const high=i%4===2?.34:i%4===0?.135:.20;
    vertices.push(c*.30,0,s*.30,c*.34,high,s*.34);
    if(i){const k=i*2;faces.push(k-2,k,k+1,k-2,k+1,k-1);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.setIndex(faces);g.computeVertexNormals();
  mesh(group,g,gold);
  mesh(group,new T.TorusGeometry(.31,.035,9,32),gold).rotation.x=Math.PI/2;
  for(let i=0;i<5;i++){
    const a=(i+.5)*Math.PI*2/5;
    mesh(group,new T.SphereGeometry(.048,9,7),lightPaint(0xffdbaa),Math.cos(a)*.34,.34,Math.sin(a)*.34);
  }
  return group;
}

export function buildForest(scene){
  const altar=new T.Group();
  altar.visible=false;
  scene.add(altar);
  const plinth=mesh(altar,new T.CylinderGeometry(.65,.87,.42,9),paint(0x8e9b7f),clearing.x,.21,clearing.z);
  plinth.rotation.y=.36;
  const rail=mesh(altar,new T.TorusGeometry(.85,.021,6,48),paint(0xb0a47b),clearing.x,.026,clearing.z);
  rail.rotation.x=-Math.PI/2;
  for(let i=0;i<11;i++){
    const angle=i*Math.PI*2/11, radius=1.31+(i%2)*.15;
    const x=clearing.x+Math.sin(angle)*radius,z=clearing.z+Math.cos(angle)*radius;
    const stone=mesh(altar,new T.DodecahedronGeometry(.19+(i%3)*.05,0),paint(0x6b7f74),x,.10,z);
    stone.scale.y=.54;stone.rotation.y=i*2.4;
  }
  const crown=makeCrown();crown.position.set(clearing.x,.78,clearing.z);crown.visible=false;scene.add(crown);blush(crown,0xffcc73,0,.14,0,2.5,.28);

  return {crown,altar};
}
