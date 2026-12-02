import * as T from 'three';
const loader=new T.TextureLoader(), cache=new Map();
export function finish(file,tint=0xffffff,repeatX=1,repeatY=1,roughness=.68,metalness=0){
 const key=[file,tint,repeatX,repeatY,roughness,metalness].join('/');
 if(cache.has(key))return cache.get(key);
 const fabricOrWood={bouquet:'./scene-assets/printed-cotton.png','oak-patina':'./vendor/summer-field/weathered_planks-diffuse.jpg'};
 const map=file?loader.load(fabricOrWood[file]??'plates/'+file+'.jpg'):null;
 if(map){map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(repeatX,repeatY);map.anisotropy=8}
 const m=new T.MeshStandardMaterial({map,color:tint,roughness,metalness,side:T.DoubleSide});cache.set(key,m);return m;
}
function put(g,geo,m,x=0,y=0,z=0){const o=new T.Mesh(geo,m);o.position.set(x,y,z);o.castShadow=o.receiveShadow=true;g.add(o);return o}
const timber=finish('oak-patina',0xffdbb0,1,.8,.46),cane=finish(null,0xb58754),binding=finish(null,0x7d512e),brass=finish(null,0xac8759,1,1,.30,.55);
function spline(g,coords,r,m=timber){const pts=coords.map(p=>new T.Vector3(...p));return put(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts),Math.max(10,pts.length*5),r,8,false),m)}
function block(g,x,y,z,w,h,d,m=timber){const o=put(g,new T.BoxGeometry(w,h,d),m,x,y,z);return o}
export function turned(g,x,y,z,profile,m){return put(g,new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),48),m,x,y,z)}
// Warp and weft curve alternately above and below each intersection.
function weave(g,back){
 const vertices=[],indices=[],cols=27,rows=back?35:25;
 function at(u,v,offset){return back?[(u-.5)*(.63+.035*v),.56+v*.90,-.22-v*.33+.07*(2*u-1)**2+offset]:[(u-.5)*.69,.53-.044*Math.sin(u*Math.PI)*Math.sin(v*Math.PI)+offset,-.28+v*.70]}
 function ribbon(warp,line,n,steps){
  const base=vertices.length/3;
  for(let k=0;k<=steps*2;k++){const along=k/(steps*2),mid=line/n,w=.23/n;
   const shift=(warp?1:-1)*.0045*Math.cos(Math.PI*(k/2+line));
   for(const sign of [-1,1])vertices.push(...(warp?at(mid+sign*w,along,shift):at(along,mid+sign*w,shift)));
   if(k){const j=base+2*k;indices.push(j-2,j-1,j,j-1,j+1,j)}
  }
 }
 for(let i=0;i<=cols;i++)ribbon(true,i,cols,rows);for(let i=0;i<=rows;i++)ribbon(false,i,rows,cols);
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setIndex(indices);geo.computeVertexNormals();put(g,geo,cane)
}
export function bentwood(g){
 for(let s of [-1,1]){const x=s*.39;
 spline(g,[[x,.14,-.75],[x,.048,-.46],[x,.035,.15],[x,.074,.52],[x,.19,.75]],.045);
 spline(g,[[x,.055,.46],[x,.28,.34],[x,.51,.28],[x,.83,.37],[x,.88,.41]],.032);
 spline(g,[[x,.07,-.49],[x,.33,-.39],[x,.55,-.29],[x,.98,-.43],[x,1.44,-.57],[x*.89,1.5,-.59]],.031);
 spline(g,[[x,.85,.43],[x,.895,.35],[x,.90,.06],[x,.92,-.20],[x,.96,-.40]],.035);
 spline(g,[[x,.54,.45],[x,.52,.21],[x,.53,-.32]],.038);
 for(const z of [-.38,.35])for(let i=0;i<5;i++){let y=z<0?.40:.44;const o=put(g,new T.TorusGeometry(.036,.005,6,16),binding,x,y+i*.011,z);o.rotation.x=1.56}
 }
 for(const [y,z] of [[.53,.43],[.55,-.3],[1.49,-.58],[.20,.40]])spline(g,[[-.39,y,z],[0,y+.012,z],[.39,y,z]],.032);
 weave(g,false);weave(g,true);
 const pillow=put(g,new T.SphereGeometry(1,32,20),finish('bouquet',0xe2caaa,2,1.6),0,.70,-.24);pillow.scale.set(.30,.17,.108);pillow.rotation.x=-.32;
}
// Continuous cloth with gravity folds and diagonal corner pleats.
export function drape(g,w,d,y,drop,material){
 const nx=88,nz=62,coords=[],uv=[],ix=[];
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const u=i/nx,v=j/nz,xx=(u-.5)*(w+2*drop),zz=(v-.5)*(d+2*drop),dx=Math.max(0,Math.abs(xx)-w/2),dz=Math.max(0,Math.abs(zz)-d/2);
  const len=Math.hypot(dx,dz),s=Math.min(1,len/drop),phase=xx*17+zz*16+.8*Math.sin(xx*4);
  const fold=s*(.028*Math.sin(phase)+.017*Math.sin(phase*1.74));
  coords.push(Math.sign(xx)*(Math.min(Math.abs(xx),w/2)+dx*.16+(dx?fold:0)),y-len*.93+.005*Math.sin(phase)+s*.013*Math.cos(phase),Math.sign(zz)*(Math.min(Math.abs(zz),d/2)+dz*.17+(dz?fold:0)));
  uv.push(u,1-v);if(i<nx&&j<nz){let a=j*(nx+1)+i;ix.push(a,a+nx+1,a+1,a+1,a+nx+1,a+nx+2)}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(coords,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(ix);geo.computeVertexNormals();return put(g,geo,material)
}
export function wallFinish(m){
 const p=m.geometry.attributes.position,uv=new Float32Array(p.count*2),normal=m.geometry.attributes.normal;
 for(let i=0;i<p.count;i++){
 const wx=m.position.x+p.getX(i)*m.scale.x,wy=m.position.y+p.getY(i)*m.scale.y,wz=m.position.z+p.getZ(i)*m.scale.z;
 uv[2*i]=(Math.abs(normal.getX(i))>.5?wz:wx)/8+.51;uv[2*i+1]=wy/5;
 }
 m.geometry=m.geometry.clone();m.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 m.material=finish(m.position.y>4.9?'limewash':'room-wall',m.position.y>4.9?0xbcb0a2:0xf5e6d0);
}
export function enrich({architecture,objects,scene,box,ball,rod,cyl,object}){
 const find=n=>objects.find(o=>o.name===n), get=n=>find(n).g;
 const oak=finish('oak-patina',0xead3b7,1,.75,.43),ceramic=finish(null,0xeee3c9,1,1,.21),dark=finish(null,0x413725,1,1,.34),iron=finish(null,0x594936,1,1,.42,.43);
 // Mortise rails and pegs make the silhouette read from behind.
 for(const n of ['餐椅','窗边木椅','书桌椅']){
 const g=get(n);for(let side of [-1,1]){block(g,side*.24,.21,0,.042,.052,.52,oak);block(g,0,.25,side*.24,.50,.045,.045,oak)}
 block(g,0,1.17,-.393,.67,.092,.045,oak);block(g,0,.70,-.28,.61,.057,.042,oak);
 }
 for(const n of ['书桌','餐桌']){const g=get(n),w=n==='餐桌'?2.5:2.19,d=n==='餐桌'?1.32:.84;
 for(const s of [-1,1]){block(g,0,.93,s*d*.49,w,.125,.048,oak);block(g,s*w*.49,.92,0,.052,.13,d,oak)}}
 const window=get('旧窗与窗帘');
 for(const s of [-1,1]){block(window,s*1.62,1.39,.025,.085,2.98,.20,oak);block(window,s*1.55,1.39,.091,.037,2.83,.06,timber)}
 for(const y of [-.01,1.36,2.83])block(window,0,y,.098,3.19,.035,.055,timber);
 spline(window,[[-1.82,2.99,.20],[0,3.00,.20],[1.82,2.99,.20]],.019,iron);
 for(const s of [-1,1]){for(let j=0;j<7;j++)put(window,new T.TorusGeometry(.031,.006,6,12),brass,s*(1.65-j*.074),2.99,.20);
 spline(window,[[s*1.69,.94,.28],[s*1.58,.90,.32],[s*1.48,.97,.28]],.017,brass)}
 // Cupboard glass doors, mullions, recessed panels, ceramic stacks and hardware.
 const cupboard=find('柜子'),g=cupboard.g;
 const shell=g.children[0];shell.scale.set(.095,1.8,.78);shell.position.x=-.58;
 block(g,.58,.90,0,.095,1.8,.78,oak);block(g,0,.90,-.37,1.18,1.78,.07,oak);
 for(const y of [.1,.82,1.28,1.78])block(g,0,y,0,1.3,.065,.82,oak);
 cupboard.door.scale.y=.45;for(let s of [-1,1]){block(g,s*.565,1.33,.405,.06,.88,.06,oak);block(g,s*.027,1.34,.405,.048,.88,.055,oak);
 for(let y of [.88,1.75])block(g,s*.3,y,.405,.56,.053,.062,oak);
 for(let layer=0;layer<2;layer++)for(let j=0;j<3;j++)turned(g,s*.27,.86+layer*.46+j*.045,.13,[[.064,0],[.095,.015],[.145,.085],[.139,.090],[.077,.025]],ceramic);
 }
 // Dull glass with a slight reflection, open frames retain a clear view of the shelves.
 const glass=new T.MeshPhysicalMaterial({color:0x99ad9e,transparent:true,opacity:.13,roughness:.16,metalness:.22,depthWrite:false});
 for(let s of [-1,1])put(g,new T.BoxGeometry(.49,.76,.012),glass,s*.297,1.33,.42);
 const cupboardBase=get('矮柜');for(const x of [-.28,.28]){block(cupboardBase,x,.62,.46,.53,.94,.03,oak);block(cupboardBase,x,.63,.484,.40,.73,.022,timber);ball(cupboardBase,x*.37,.72,.512,.024,.03,.021,0xa89161)}
 drape(cupboardBase,1.26,.94,1.257,.11,finish('bouquet',0xe7d3b2,4,3));
 const stair=get('阁楼木梯');for(let j=1;j<=9;j++){let y=j*.275;block(stair,0,y,.85-y*.40,.78,.061,.14,oak);for(const s of [-1,1])ball(stair,s*.34,y+.032,.85-y*.40,.013,.004,.013,0x443825)}
 for(const s of [-1,1]){let rail=block(stair,s*.38,1.32,.32,.102,2.93,.12,oak);rail.rotation.x=-.377}
 const loft=get('阁楼');
 for(let i=0;i<20;i++)block(loft,-2.23+i*.232,.123,0,.224,.04,2.64,i%3?oak:timber);
 for(let s of [-1,1])spline(loft,[[2.28*s,.15,-1.2],[2.28*s,1.40,-1.18],[.28*s,2.22,-1.14]],.068,oak);
 const quilt=finish('bouquet',0xb79678,4,2);
 for(let j=0;j<3;j++){let b=put(loft,new T.SphereGeometry(1,28,14),quilt,-.32,.27+j*.12,-.34);b.scale.set(.45,.105,.28)}
 const pack=object('帆布书包',2.48,2.77,-2.42,g=>{ball(g,0,.15,.055,.25,.34,.14,0x344c61,'linen');ball(g,0,.015,.16,.21,.13,.065,0x526077,'linen');spline(g,[[-.11,.43,.01],[-.10,.54,0],[.08,.54,0],[.11,.42,0]],.015,oak);block(g,0,.095,.217,.37,.012,.014,brass)},'lift');
 object('玩具卡车',4.39,2.77,-2.62,g=>{box(g,0,.11,0,.45,.085,.18,0xa44128,'');box(g,-.14,.20,0,.14,.15,.18,0xd29743,'');box(g,.076,.20,0,.28,.12,.19,0xd5a640,'');for(const x of [-.15,.14])for(const z of [-.1,.1]){const m=cyl(g,x,.071,z,.067,.067,.04,0x32302e);m.rotation.x=Math.PI/2}},'lift');
 object('足球',3.71,2.89,-2.62,g=>{const geo=new T.IcosahedronGeometry(.14,2);const pos=geo.attributes.position,colors=[];const patches=new T.IcosahedronGeometry(1,0).attributes.position;for(let i=0;i<pos.count;i++){const p=new T.Vector3().fromBufferAttribute(pos,i).normalize();let dot=0;for(let j=0;j<patches.count;j++)dot=Math.max(dot,p.dot(new T.Vector3().fromBufferAttribute(patches,j)));const c=dot>.95?.11:.84;colors.push(c,c*.98,c*.93)}geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));put(g,geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.88}))},'jump');
 const tv=find('老电视');tv.g.scale.set(.85,.86,.91);
 const face=new T.PlaneGeometry(.94,.65,36,24),p=face.attributes.position;
 for(let i=0;i<p.count;i++){const x=p.getX(i)/.47,y=p.getY(i)/.325;p.setXYZ(i,.47*x*(1-.095*Math.pow(Math.abs(y),4)),.325*y*(1-.09*Math.pow(Math.abs(x),4)),.065*(1-x*x)*(1-y*y))}face.computeVertexNormals();
 tv.screen.geometry=face;tv.screen.scale.set(1,1,1);tv.screen.material=finish(null,0x646864,1,1,.19,.35);tv.screen.position.z=.46;
 spline(tv.g,[[.01,.96,-.03],[.32,1.32,.01],[.50,1.51,.04]],.009,brass);
 for(let j=0;j<12;j++)block(tv.g,.42+j*.015,.77,.417,.007,.19,.02,iron);
 const sillLamp=object('壁灯',-5.26,3.24,-4.79,(g,o)=>{
 turned(g,0,-.01,.035,[[.11,0],[.13,.018],[.09,.045]],brass).rotation.x=Math.PI/2;
 spline(g,[[0,0,.05],[0,.16,.18],[0,.16,.34],[0,.035,.41]],.017,iron);
 turned(g,0,-.13,.41,[[.21,0],[.202,.018],[.15,.082],[.060,.115],[.043,.145]],brass);
 const bulb=ball(g,0,-.16,.41,.052,.08,.052,0xffddb0);bulb.material=new T.MeshStandardMaterial({color:0xffd99c,emissive:0xffa348,emissiveIntensity:1.55});
 o.light=new T.PointLight(0xffac60,7,5);o.light.position.set(0,-.17,.45);g.add(o.light)
 },'lamp');
 const pictures=[['wall-print',-.80,2.27,.54,.80],['old-print',-.28,2.03,.30,.50]];
 for(const [file,x,y,w,h] of pictures){block(architecture,x,y,-4.869,w+.018,h+.02,.012,oak);put(architecture,new T.PlaneGeometry(w,h),finish(file),x,y,-4.855)}
 const bulb=get('吊灯');for(let i=0;i<10;i++){const link=put(bulb,new T.TorusGeometry(.026,.006,6,12),iron,0,-.04*i,0);link.rotation.y=i%2*1.57;link.scale.y=1.35}
 // Low furniture casts broad, soft contact shadows across the terrazzo.
 const canvas=document.createElement('canvas');canvas.width=canvas.height=128;const ctx=canvas.getContext('2d'),gradient=ctx.createRadialGradient(64,64,3,64,64,64);
 gradient.addColorStop(0,'rgba(29,17,11,.54)');gradient.addColorStop(.55,'rgba(29,17,11,.26)');gradient.addColorStop(1,'rgba(29,17,11,0)');ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
 const shade=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),transparent:true,depthWrite:false});
 for(const [n,w,d] of [['餐桌',3.6,2.2],['摇椅',1.8,1.8],['矮柜',1.8,1.4],['书桌',2.8,1.55],['柜子',1.8,1.2],['餐椅',1.1,1.1]]){const owner=get(n),shadow=new T.Mesh(new T.PlaneGeometry(w,d),shade);shadow.rotation.x=-Math.PI/2;shadow.position.set(owner.position.x,.008,owner.position.z);shadow.raycast=()=>{};scene.add(shadow)}
}
