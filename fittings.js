import * as T from 'three';
import {finish,turned} from './joinery.js';
export function fittings(objects){
 const get=name=>objects.find(o=>o.name===name).g;
 const steel=finish(null,0xa79c86,1,1,.34,.70),rubber=finish(null,0x342e2a,1,1,.9);
 const cord=(g,coords,r,m)=>{const curve=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(...p)));
 const mesh=new T.Mesh(new T.TubeGeometry(curve,Math.max(14,coords.length*2),r,6,false),m);g.add(mesh);return mesh};
 const fan=get('电风扇');
 for(let j=0;j<32;j++){const a=j*Math.PI/16,c=Math.cos(a),s=Math.sin(a);
 cord(fan,[[.044*c,1+.044*s,.133],[.22*c,1+.22*s,.113],[.34*c,1+.34*s,.067],[.347*c,1+.347*s,-.01],[.27*c,1+.27*s,-.065]],.003,steel)}
 const hub=turned(fan,0,1,.138,[[0,0],[.049,.001],[.056,.009],[.045,.018],[0,.02]],steel);hub.rotation.x=Math.PI/2;
 const phone=get('座机'),coil=[];for(let i=0;i<=130;i++){const t=i/130,a=t*Math.PI*28;coil.push([-.19-.09*Math.sin(t*Math.PI)+.012*Math.cos(a),.135-.105*Math.sin(t*Math.PI)+.012*Math.sin(a),-.05+t*.21])}cord(phone,coil,.004,rubber);
 const music=get('音乐盒');for(let i=0;i<28;i++){const a=i*2.4,x=-.105+(i%13)*.017;const pin=new T.Mesh(new T.SphereGeometry(.006,8,6),steel);pin.position.set(x,.19+.11*Math.cos(a),.11*Math.sin(a));music.add(pin)}
 const desk=get('书桌');for(let j=0;j<2;j++){const x=.42+j*.33;
 cord(desk,[[x,.84,.445],[x,.82,.48],[x+.09,.82,.48],[x+.09,.84,.445]],.009,steel)}
 const boots=get('雨靴');for(const x of [-.14,.14]){const rim=new T.Mesh(new T.TorusGeometry(.105,.009,8,48),rubber);rim.rotation.x=Math.PI/2;rim.position.set(x,.444,0);boots.add(rim)}
 const bear=get('旧熊');for(const s of [-1,1]){const ear=new T.Mesh(new T.SphereGeometry(1,18,12),finish('linen',0x9d7661));ear.position.set(s*.132,.60,.045);ear.scale.set(.045,.043,.019);bear.add(ear)}
 const radio=get('收音机');for(let i=0;i<21;i++){const tick=new T.Mesh(new T.BoxGeometry(.003,i%5?.012:.021,.002),steel);tick.position.set(.096+i*.009,.26,.12);radio.add(tick)}
 const truck=get('玩具卡车');
 function panel(g,x,y,z,w,h,d,m){
  const part=new T.Mesh(new T.BoxGeometry(w,h,d),m);part.position.set(x,y,z);part.castShadow=part.receiveShadow=true;g.add(part);return part;
 }
 const glass=finish(null,0x3d545c,1,1,.17,.3),paint=finish(null,0x966629,1,1,.49);
 for(const side of [-1,1]){
  panel(truck,-.14,.227,side*.092,.096,.06,.004,glass);
  panel(truck,-.127,.175,side*.095,.029,.005,.006,steel);
  for(let j=0;j<5;j++)panel(truck,-.027+j*.049,.208,side*.096,.011,.094,.007,paint);
  for(const x of [-.15,.14]){
   const hub=new T.Mesh(new T.CylinderGeometry(.032,.032,.009,24),steel);hub.rotation.x=Math.PI/2;hub.position.set(x,.071,side*.122);truck.add(hub)
  }
  panel(truck,-.214,.152,side*.06,.006,.025,.027,finish(null,0xe7cb87));
 }
 panel(truck,-.212,.225,0,.005,.062,.146,glass);
 const milk=get('牛奶'),paper=finish(null,0xdfdcc8,1,1,.72);
 for(const side of [-1,1])panel(milk,0,.359,side*.036,.17,.006,.079,paper).rotation.x=side*.53;
 panel(milk,0,.392,0,.17,.024,.009,paper);
 const doll=get('玩偶'),fabric=finish('linen',0x845044,2,2);
 for(const side of [-1,1]){
  const arm=new T.Mesh(new T.SphereGeometry(1,20,14),fabric);arm.scale.set(.037,.085,.04);arm.position.set(side*.094,.14,0);arm.rotation.z=side*.23;doll.add(arm);
  const shoe=new T.Mesh(new T.SphereGeometry(1,20,14),rubber);shoe.scale.set(.046,.04,.072);shoe.position.set(side*.052,.018,.026);doll.add(shoe);
 }
 cord(doll,[[-.035,.263,.093],[0,.250,.099],[.035,.264,.092]],.0027,rubber);
 // Sewn cushions have a pinched perimeter, broad padded faces and a welt.
 function cushion(group,w,d,h,material){
  const pts=[],uv=[],indices=[],seam=[];
  const sides=72,rings=28;
  for(let j=0;j<=rings;j++){
   const phi=(j/rings-.5)*Math.PI,rr=Math.pow(Math.max(.0001,Math.cos(phi)),.68);
   for(let i=0;i<=sides;i++){
    const a=i*Math.PI*2/sides,c=Math.cos(a),s=Math.sin(a);
    const x=w*.5*Math.sign(c)*Math.pow(Math.abs(c),.48)*rr,z=d*.5*Math.sign(s)*Math.pow(Math.abs(s),.48)*rr;
    const crease=.12*Math.cos(a*12+j*.2)*Math.exp(-Math.abs(phi)*4);
    const y=h*.5*Math.sin(phi)*(1+crease);
    pts.push(x,y,z);uv.push(.5+x/w,.5+z/d);
    if(j===rings/2)seam.push([x,y,z]);
    if(i<sides&&j<rings){const k=j*(sides+1)+i;indices.push(k,k+sides+1,k+1,k+1,k+sides+1,k+sides+2)}
   }
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
  const pad=new T.Mesh(geo,material);pad.castShadow=pad.receiveShadow=true;group.add(pad);cord(group,seam,.006,material);
 }
 const pillow=get('枕头');pillow.clear();cushion(pillow,.61,.87,.22,finish('linen',0xe6ceb0,3,4,.98));
 const bed=get('小床');const cover=bed.children.find(n=>n.isMesh&&Math.abs(n.position.y-.55)<.002);
 if(cover){bed.remove(cover);const blanket=new T.Group();blanket.position.set(-.28,.53,.08);bed.add(blanket);cushion(blanket,1.12,1.22,.19,finish('bouquet',0xb98570,4,5,.97))}
 const clock=get('星空灯');
 for(let i=0;i<68;i++){
  const y=(i+.5)/68,r=Math.sqrt(1-y*y),a=i*2.39996;
  const dot=new T.Mesh(new T.CircleGeometry(.002+i%3*.0011,5),steel);
  dot.position.set(.151*r*Math.cos(a),.13+.141*y,.151*r*Math.sin(a));
  dot.lookAt(dot.position.clone().add(new T.Vector3(r*Math.cos(a),y,r*Math.sin(a))));clock.add(dot)
 }
}
