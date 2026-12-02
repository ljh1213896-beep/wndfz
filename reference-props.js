import * as T from 'three';
import {propFinish} from './reference-materials.js';

const textures = new Map();
function color(value, roughness = .62, finish) {
  const material = new T.MeshStandardMaterial({color:value, roughness});
  return finish ? propFinish(material, finish) : material;
}
const vector = (x, y, z) => new T.Vector3(x, y, z);

function mesh(group, geometry, material, x = 0, y = 0, z = 0) {
  const item = new T.Mesh(geometry, material);
  item.position.set(x,y,z);
  item.castShadow = !material.transparent && !material.transmission;
  item.receiveShadow = !material.transparent;
  group.add(item);
  return item;
}

function box(group, material, dimensions, position) {
  return mesh(group, new T.BoxGeometry(...dimensions), material, ...position);
}

function turn(group, material, profile, x = 0, y = 0, z = 0) {
  return mesh(group, new T.LatheGeometry(profile.map(([r,h]) => new T.Vector2(r,h)),32), material,x,y,z);
}

function ball(group, material, size, center, detail = 16) {
  const item = mesh(group,new T.SphereGeometry(1,detail,Math.max(6,detail / 2)),material,...center);
  item.scale.set(...size);
  return item;
}

function tip(group, material, a, b, radius, segments = 7) {
  const start = new T.Vector3(...a), end = new T.Vector3(...b);
  const axis = end.clone().sub(start);
  const cylinder = mesh(group,new T.CylinderGeometry(radius,radius,axis.length(),segments),
    material,...start.lerp(end,.5).toArray());
  cylinder.quaternion.setFromUnitVectors(vector(0,1,0),axis.normalize());
  return cylinder;
}

function tube(group, material, points, radius, segments = 16) {
  return mesh(group,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p))),
    segments,radius,6,false),material);
}

function batch(group, parts, material) {
  const positions = [], normals = [], uv = [];
  for (const part of parts) {
    part.updateMatrix();
    const geometry = part.geometry.clone().applyMatrix4(part.matrix);
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    for (const v of flat.attributes.position.array) positions.push(v);
    for (const v of flat.attributes.normal.array) normals.push(v);
    if (flat.attributes.uv) for (const v of flat.attributes.uv.array) uv.push(v);
    if (flat !== geometry) flat.dispose();
    geometry.dispose();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  if (uv.length === positions.length*2/3) geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  return mesh(group,geometry,material);
}

function canvasTexture(name, width, height, draw) {
  if (!textures.has(name)) {
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    draw(canvas.getContext('2d'),width,height);
    const texture = new T.CanvasTexture(canvas);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    textures.set(name,texture);
  }
  return textures.get(name);
}

function rounded(path, x, y, w, h, radius) {
  path.moveTo(x+radius,y);
  path.lineTo(x+w-radius,y); path.quadraticCurveTo(x+w,y,x+w,y+radius);
  path.lineTo(x+w,y+h-radius); path.quadraticCurveTo(x+w,y+h,x+w-radius,y+h);
  path.lineTo(x+radius,y+h); path.quadraticCurveTo(x,y+h,x,y+h-radius);
  path.lineTo(x,y+radius); path.quadraticCurveTo(x,y,x+radius,y);
  path.closePath();
  return path;
}

function shell(group, shape, material, base, depth, bevel) {
  const geo = new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:bevel,
    bevelSize:bevel,bevelSegments:2,curveSegments:5,steps:1});
  geo.rotateX(-Math.PI/2);
  const {position,uv}=geo.attributes;
  for(let i=0;i<position.count;i++)uv.setXY(i,.5+position.getX(i)/.23,.5-position.getZ(i)/.19);
  return mesh(group,geo,material,0,base,0);
}

function board(group) {
  const yellow = color('#d5a12a',.51,'plastic'), blue = color('#31688d',.46,'plastic');
  const red = color('#b73726',.45,'plastic');
  const shadow = color('#8b5f28',.66,'plastic'), cord = color('#cd8526',.80,'rubber');
  const body = new T.Shape();
  body.moveTo(-.095,-.094);
  body.lineTo(.096,-.094); body.quadraticCurveTo(.113,-.094,.113,-.078);
  body.lineTo(.113,.044); body.quadraticCurveTo(.111,.067,.093,.069);
  body.lineTo(.047,.072); body.quadraticCurveTo(.036,.094,.013,.094);
  body.lineTo(-.025,.094); body.quadraticCurveTo(-.043,.094,-.055,.074);
  body.lineTo(-.092,.071); body.quadraticCurveTo(-.113,.068,-.113,.051);
  body.lineTo(-.113,-.078); body.quadraticCurveTo(-.113,-.094,-.095,-.094);
  const handle = rounded(new T.Path(),-.043,.073,.073,.010,.0048);
  body.holes.push(handle);
  shell(group,body,yellow,.002,.013,.0018);
  const frame = rounded(new T.Shape(),-.096,-.065,.164,.128,.007);
  frame.holes.push(rounded(new T.Path(),-.085,-.055,.142,.109,.004));
  shell(group,frame,blue,.016,.006,.001);
  const screen = propFinish(new T.MeshStandardMaterial({roughness:.77,map:canvasTexture('board-screen',128,128,ctx => {
    ctx.fillStyle='#c4c2b4'; ctx.fillRect(0,0,128,128);
    for(let y=3;y<128;y+=4)for(let x=3;x<128;x+=4){
      ctx.fillStyle=(x+y)%12===2?'#afaeb0':'#b7b7aa';ctx.fillRect(x+(y%8===3?1:0),y,1,1);
    }
    ctx.strokeStyle='#a6a7a0';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(44,76);ctx.lineTo(54,64);ctx.lineTo(63,75);ctx.lineTo(63,87);
    ctx.lineTo(47,87);ctx.lineTo(47,74);ctx.stroke();
  })}),'paper');
  const face = mesh(group,new T.PlaneGeometry(.144,.111),screen,-.014,.0185,.0005);
  face.rotation.x=-Math.PI/2;
  group.userData.screen = face;
  box(group,shadow,[.151,.002,.005],[-.014,.0175,.075]);
  ball(group,red,[.010,.005,.009],[-.072,.020,.075],12);
  box(group,shadow,[.019,.0016,.113],[.088,.017,-.003]);
  const pen = mesh(group,new T.CapsuleGeometry(.0057,.083,4,12),red,.088,.021,-.006);
  pen.rotation.x=Math.PI/2;
  tip(group,red,[.088,.021,.039],[.088,.020,.049],.003);
  tube(group,cord,[[.088,.020,.050],[.105,.018,.067],[.107,.011,.084],[.096,.009,.089]],.0009,16);
}

function starShape(radius) {
  const shape = new T.Shape();
  for (let i=0;i<10;i++) {
    const angle=Math.PI/2+i*Math.PI/5, r=radius*(i%2?.43:1);
    shape[i===0?'moveTo':'lineTo'](Math.cos(angle)*r,Math.sin(angle)*r);
  }
  shape.closePath();
  return shape;
}

function nightlight(group) {
  const green = color('#47745d',.53,'plastic'), edge = color('#719674',.44,'plastic');
  const dome = propFinish(new T.MeshPhysicalMaterial({color:'#314a39',roughness:.31,ior:1.49,
    clearcoat:.78,clearcoatRoughness:.24}),'plastic');
  const gold = new T.MeshStandardMaterial({color:'#e6bc6c',roughness:.44,emissive:'#bd721f',emissiveIntensity:.13,side:T.DoubleSide});
  const foot = color('#3f5447',.75,'rubber'), black=color('#292827',.51,'plastic');
  turn(group,green,[[0,.005],[.048,.005],[.053,.007],[.055,.012],[.057,.044],
    [.060,.052],[.060,.058],[.057,.060],[0,.060]]);
  turn(group,edge,[[.056,.049],[.062,.050],[.062,.054],[.060,.058],[.057,.058]]);
  turn(group,foot,[[.055,.056],[.060,.057],[.061,.060],[.059,.063],[.056,.063]]);
  const cap = mesh(group,new T.SphereGeometry(.059,40,23,0,Math.PI*2,0,Math.PI/2),dome,0,.060,0);
  cap.scale.y=1.32;
  for(const angle of [0,Math.PI*2/3,Math.PI*4/3]) {
    const pad=mesh(group,new T.CylinderGeometry(.0042,.0044,.005,10),foot,
      .041*Math.sin(angle),.0025,.041*Math.cos(angle));
    pad.castShadow=false;
  }
  box(group,black,[.014,.010,.004],[0,.024,.054]);
  const rocker=box(group,color('#49453d'),[.010,.006,.002],[0,.024,.057]);rocker.rotation.x=.14;
  const details = new T.Group();
  function put(shape, a, b) {
    const radial=vector(Math.sin(a)*Math.sin(b),Math.cos(b),Math.cos(a)*Math.sin(b));
    const normal=vector(radial.x,radial.y/1.32,radial.z).normalize();
    const center=vector(radial.x*.059,.060+radial.y*.07788,radial.z*.059).addScaledVector(normal,.00048);
    const decal=mesh(details,new T.ShapeGeometry(shape,9),gold,...center.toArray());
    const right=vector(Math.cos(a),0,-Math.sin(a));
    const up=normal.clone().cross(right);
    decal.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(right,up,normal));
  }
  const moon = new T.Shape();
  moon.moveTo(.002,.010);
  moon.bezierCurveTo(.014,.004,.008,-.011,-.001,-.010);
  moon.bezierCurveTo(-.007,-.009,-.011,-.005,-.010,.001);
  moon.bezierCurveTo(.000,-.006,.006,.000,.002,.010);
  put(moon,.43,.85);
  for (let ring=0;ring<3;ring++)for(let index=0;index<8;index++){
    const angle=index*Math.PI/4+ring*.27, latitude=.44+ring*.37;
    if(ring===1&&index===0)continue;
    put(starShape((index%3===0?.0052:.0032)*(ring===0?.78:1)),angle,latitude);
  }
  batch(group,details.children,gold);
  dome.emissive.set('#dca546');
  group.userData.action = (on = gold.emissiveIntensity < .5) => {
    gold.emissiveIntensity = on ? 2.15 : .13;
    dome.emissiveIntensity = on ? .31 : 0;
  };
}

function seeded(seed) {
  return () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

function leafGeometry(radius) {
  const xyz=[0,.005,0], uv=[.5,.5], indices=[];
  for(let i=0;i<40;i++){
    const a=i/40*Math.PI*2, r=radius*(.93+.065*Math.cos(a*7)+.018*Math.cos(a*14));
    const x=Math.cos(a)*r,z=Math.sin(a)*r*.88;
    xyz.push(x,-.001+.003*Math.cos(a*4),z);
    uv.push(.5+x/(radius*2.1),.5-z/(radius*2));
    indices.push(0,(i+1)%40+1,i+1);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);geo.computeVertexNormals();
  return geo;
}

function flowers(group) {
  const clay=propFinish(new T.MeshPhysicalMaterial({color:'#d9c7a4',roughness:.56,
    clearcoat:.28,clearcoatRoughness:.62}),'ceramic');
  const clayDark=color('#87705a',.82,'ceramic'), soil=color('#34291f',1,'rubber');
  const stem=color('#668044',.85);
  const veins=canvasTexture('geranium-veins',128,128,ctx=>{
    const shade=ctx.createRadialGradient(64,64,0,64,64,65);
    shade.addColorStop(0,'#ece9cf');shade.addColorStop(.54,'#cbcec1');
    shade.addColorStop(.68,'#a4aa93');shade.addColorStop(.90,'#dce0cc');
    ctx.fillStyle=shade;ctx.fillRect(0,0,128,128);
    for(let i=0;i<7;i++){
      const a=i*Math.PI*2/7;
      const x=Math.cos(a),y=Math.sin(a);
      ctx.strokeStyle='#f2eddc72';ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(64,64);ctx.quadraticCurveTo(64+x*29-y*2,64+y*29+x*2,64+x*56,64+y*56);ctx.stroke();
      ctx.strokeStyle='#e5ebc54d';ctx.lineWidth=.7;
      for(let k=1;k<4;k++){
        const stem=8+k*10;
        ctx.beginPath();ctx.moveTo(64+x*stem,64+y*stem);
        ctx.lineTo(64+x*(stem+12)-y*9,64+y*(stem+12)+x*9);
        ctx.moveTo(64+x*stem,64+y*stem);
        ctx.lineTo(64+x*(stem+12)+y*9,64+y*(stem+12)-x*9);ctx.stroke();
      }
    }
  });
  const green=['#56753e','#72894b','#405a36'].map(tint=>{
    return propFinish(new T.MeshStandardMaterial({color:tint,roughness:.79,side:T.DoubleSide,map:veins}),'leaf');
  });
  const reds=['#a5272e','#c43335','#df5543'].map(tint=>color(tint,.77,'leaf'));
  turn(group,clay,[[0,0],[.041,0],[.046,.004],[.054,.016],[.064,.088],
    [.066,.094],[.063,.098],[.056,.097],[.054,.089]]);
  turn(group,clayDark,[[.061,.089],[.067,.091],[.067,.095],[.064,.098],[.056,.098],[.055,.095]]);
  turn(group,soil,[[0,.090],[.056,.090],[.057,.093],[0,.093]]);
  const floral = new T.MeshStandardMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,roughness:.82,
    map:canvasTexture('pot-flowers',128,74,ctx=>{
      ctx.strokeStyle='#64764b';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(20,60);ctx.quadraticCurveTo(61,42,103,25);ctx.stroke();
      for(const [x,y,a] of [[36,49,.4],[53,49,-.3],[67,38,.5],[50,31,-.45],[89,34,.2]]) {
        ctx.fillStyle='#61784e';ctx.beginPath();ctx.ellipse(x,y,10,4,a,0,Math.PI*2);ctx.fill();
      }
      for(const [x,y,r] of [[71,25,5.5],[91,19,5],[101,28,3.6]]) {
        for(let i=0;i<5;i++){const a=i*Math.PI*2/5;ctx.fillStyle='#a14437';ctx.beginPath();
          ctx.ellipse(x+Math.cos(a)*r,y+Math.sin(a)*r,r*.75,r*.55,a,0,Math.PI*2);ctx.fill();}
        ctx.fillStyle='#cb8b5d';ctx.beginPath();ctx.arc(x,y,r*.47,0,Math.PI*2);ctx.fill();
      }
    })});
  const marking = new T.CylinderGeometry(.067,.054,.060,16,1,true,-.74,1.48);
  mesh(group,marking,floral,0,.048,0);
  const random=seeded(372), leaves=new T.Group(), stalks=new T.Group();
  for(let i=0;i<15;i++){
    const a=i*2.39996, rad=.045+random()*.046, y=.113+random()*.051;
    const x=Math.sin(a)*rad,z=Math.cos(a)*rad;
    tip(stalks,stem,[0,.091,0],[x,y,z],.0012,5);
    const leaf=mesh(leaves,leafGeometry(.025+random()*.017),green[i%green.length],x,y,z);
    leaf.rotation.set(Math.cos(a)*.34,a,Math.sin(a)*.36);
  }
  const petals=new T.Group();
  for(const [x,y,z,r,count] of [[-.071,.181,.025,.027,10],[.020,.225,.012,.046,17],
                               [.073,.189,-.031,.024,9],[-.021,.201,-.046,.029,12]]) {
    tip(stalks,stem,[0,.093,0],[x,y-.009,z],.0019,6);
    for(let f=0;f<count;f++){
      const a=f*2.39996, reach=r*.84*Math.sqrt((f+.4)/count);
      const px=x+Math.cos(a)*reach, pz=z+Math.sin(a)*reach, py=y+.020*Math.cos(reach/r*1.55);
      tip(stalks,stem,[x,y-.012,z],[px,py,pz],.00065,5);
      for(let i=0;i<5;i++){
        const angle=i*Math.PI*2/5+random()*.20, pr=.006+random()*.002;
        const petal=ball(petals,reds[(f+i)%3],[pr,.0026,pr*.71],
          [px+Math.cos(angle)*pr*.74,py+Math.sin(angle)*.003,pz+Math.sin(angle)*pr*.74],7);
        petal.rotation.y=-angle;
      }
    }
  }
  batch(group,stalks.children,stem);
  for (const material of green) batch(group,leaves.children.filter(part=>part.material===material),material);
  for (const material of reds) batch(group,petals.children.filter(part=>part.material===material),material);
}

function snake(group) {
  const plastic = ['#963431','#c99c42','#325b8c','#38664f','#ddd0b5'].map(c=>color(c,.53,'plastic'));
  const side = .019;
  const profile = new T.Shape();
  profile.moveTo(.00045,.00045);profile.lineTo(.01855,.00045);
  profile.lineTo(.00045,.01855);profile.closePath();
  const wedge = new T.ExtrudeGeometry(profile,{depth:.018,bevelEnabled:true,
    bevelSize:.00034,bevelThickness:.00034,bevelSegments:1,steps:1});
  wedge.translate(0,0,.0005);
  const wedgePositions=wedge.attributes.position;
  for(let i=0;i<wedgePositions.count;i++){
    wedge.attributes.uv.setXY(i,wedgePositions.getX(i)/side,
      (wedgePositions.getY(i)+wedgePositions.getZ(i)*.35)/side);
  }
  // Quarter turns about the square mating faces keep all 24 prisms rigid.
  const turns=[0,0,0,3,1,1,3,2,3,2,3,1,1,2,1,1,0,1,1,2,2,2,1].map(turn=>turn*Math.PI/2);
  const palette=[0,1,2,3,4,1,0,4,2,1,2,3,4,0,1,3,4,2,1,4,0,2,1,2];
  const origin=vector(0,0,0), incoming=vector(0,.5,.5), outgoing=vector(.5,0,.5);
  const chain = new T.Group();
  const parts = palette.map((index,i) => {
    const part = mesh(chain,wedge,plastic[index],0,0,0);
    part.userData.segment = i;
    return part;
  });
  const x=vector(1,0,0), y=vector(0,1,0), z=vector(0,0,1);
  const axis=vector(0,0,0), pivot=vector(0,0,0);
  const frame=new T.Matrix4(), bounds=new T.Box3(), probeBounds=new T.Box3();
  function pose() {
    x.set(1,0,0); y.set(0,1,0); z.set(0,0,1); origin.set(0,0,0);
    for(let i=0;i<parts.length;i++){
      const part=parts[i];
      part.position.copy(origin);
      frame.makeBasis(x,y,z);
      part.quaternion.setFromRotationMatrix(frame);
      pivot.copy(outgoing).multiplyScalar(side).applyMatrix4(frame).add(origin);
      axis.copy(y);
      x.copy(y).negate();
      z.applyAxisAngle(axis,turns[i]??0);
      y.crossVectors(z,x);
      frame.makeBasis(x,y,z);
      origin.copy(incoming).multiplyScalar(-side).applyMatrix4(frame).add(pivot);
    }
    const parent = group.parent;
    if (parent) {
      // Work in prop-local coordinates so the lowest segment stays just above the tabletop.
      bounds.makeEmpty();
      for (const part of parts) {
        part.updateMatrix();
        bounds.union(probeBounds.copy(part.geometry.boundingBox).applyMatrix4(part.matrix));
      }
      chain.position.y=-bounds.min.y;
    }
  }
  group.add(chain);
  wedge.computeBoundingBox();
  pose();
  bounds.setFromObject(chain);
  const center=bounds.getCenter(vector(0,0,0));
  chain.position.set(-center.x,-bounds.min.y,-center.z);
  group.userData.ruler={turns, parts, pose};
}

function marble(group) {
  const r=.011;
  const glass=propFinish(new T.MeshPhysicalMaterial({color:'#a5cde5',roughness:.085,ior:1.49,
    transmission:.95,thickness:.015,attenuationColor:'#286ba7',attenuationDistance:.022,
    clearcoat:.66,clearcoatRoughness:.055}),'glass');
  const ivory=color('#e3e0cf',.32), pale=color('#659bc4',.33);
  ball(group,glass,[r,r,r],[0,r,0],32);
  // Small inclusions sit below the glass surface together with the ribbon.
  for(const c of [[-.0046,.013,.004],[.0035,.005,.003],[.001,.015,-.005]]){
    ball(group,ivory,[.00023,.00021,.00022],c,10);
  }
  const thread = (shift)=>Array.from({length:31},(_,i)=>{
    const t=i/30, latitude=-Math.PI*.44+t*Math.PI*.88, azimuth=-.96+t*2.7+shift;
    return [Math.cos(latitude)*Math.sin(azimuth)*r*.866,r+Math.sin(latitude)*r*.866,
      Math.cos(latitude)*Math.cos(azimuth)*r*.866];
  });
  tube(group,pale,thread(-.12),.00138,32);
  tube(group,ivory,thread(0),.00123,32);
  tube(group,pale,thread(.11),.00091,32);
  group.userData.action = () => { group.rotation.y += Math.PI/2; };
}

function loft(group, material, rings) {
  const xyz=[], uv=[], indices=[];
  const count=16;
  for(const [z,w,y,h] of rings)for(let i=0;i<count;i++){
    const a=i/count*Math.PI*2;
    const soften=n=>Math.sign(n)*Math.pow(Math.abs(n),.72);
    xyz.push(w*soften(Math.cos(a)),y+h*soften(Math.sin(a)),z);
    uv.push(i/count,(z-rings[0][0])/(rings.at(-1)[0]-rings[0][0]));
  }
  for(let r=1;r<rings.length;r++)for(let i=0;i<count;i++){
    const a=(r-1)*count+i,b=(r-1)*count+(i+1)%count;
    indices.push(a,b,b+count,a,b+count,a+count);
  }
  for(let i=1;i<count-1;i++){
    indices.push(0,i+1,i);
    const start=(rings.length-1)*count;
    indices.push(start,start+i,start+i+1);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return mesh(group,geometry,material);
}

function car(group) {
  const red=propFinish(new T.MeshPhysicalMaterial({color:'#a33e30',roughness:.45,
    metalness:.24,clearcoat:.67,clearcoatRoughness:.24}),'lacquer');
  const cream=color('#ccb485',.66,'lacquer'), metal=color('#9f9783',.38,'steel');
  metal.metalness=.74;
  const rubber=color('#35312d',.84,'rubber');
  const glass=propFinish(new T.MeshPhysicalMaterial({color:'#485b60',roughness:.27,ior:1.48,
    clearcoat:.85,clearcoatRoughness:.17}),'glass');
  const yellow=color('#d9ac4f',.36), dark=color('#40382d');
  const wheels=[];
  loft(group,red,[[-.053,.016,.022,.010],[-.045,.024,.024,.013],[-.019,.025,.022,.014],
    [.020,.025,.021,.013],[.046,.021,.019,.009],[.055,.015,.017,.006]]);
  loft(group,glass,[[-.039,.017,.036,.007],[-.027,.019,.040,.011],[-.010,.020,.042,.012],
    [.015,.019,.039,.011],[.034,.014,.032,.005]]);
  loft(group,red,[[-.031,.015,.048,.002],[-.019,.018,.052,.003],[.006,.019,.052,.003],[.020,.015,.049,.002]]);
  for(const s of [-1,1]){
    tip(group,red,[s*.018,.048,-.026],[s*.020,.034,-.038],.00165);
    tip(group,red,[s*.019,.050,-.007],[s*.020,.034,-.010],.00165);
    tip(group,red,[s*.017,.048,.018],[s*.015,.032,.034],.0018);
    tube(group,cream,[[s*.019,.028,-.046],[s*.025,.031,-.025],[s*.025,.030,.010],[s*.023,.025,.034],[s*.018,.022,.049]],.0013);
    box(group,metal,[.0014,.0013,.006],[s*.0251,.033,.002]);
    for(const z of [-.034,.037]){
      const wheel=new T.Group();
      wheel.position.set(s*.023,.0102,z);
      group.add(wheel);
      tip(wheel,rubber,[-s*.003,0,0],[s*.004,0,0],.0102,18);
      tip(wheel,metal,[s*.004,0,0],[s*.0047,0,0],.0057,14);
      tip(wheel,dark,[s*.0048,0,0],[s*.005,0,0],.0022,10);
      tip(wheel,metal,[s*.0047,0,0],[s*.0047,.0046,.002],.0006,6);
      wheels.push(wheel);
    }
    box(group,cream,[.008,.004,.005],[s*.016,.016,-.051]);
    tip(group,metal,[s*.015,.022,.046],[s*.015,.022,.053],.0056,12);
    tip(group,yellow,[s*.015,.022,.053],[s*.015,.022,.055],.00435,12);
  }
  box(group,metal,[.018,.010,.0025],[0,.018,.0545]);
  for(let i=-3;i<=3;i++)box(group,dark,[.0008,.007,.001],[i*.0021,.018,.056]);
  tube(group,metal,[[-.021,.010,.050],[-.016,.009,.055],[.016,.009,.055],[.021,.010,.050]],.0016);
  tube(group,metal,[[-.019,.010,-.050],[-.015,.009,-.055],[.015,.009,-.055],[.019,.010,-.050]],.0016);
  const key=new T.Group();
  key.position.set(.026,.027,-.037);
  group.add(key);
  tip(key,metal,[0,0,0],[.009,0,0],.0015);
  for(const y of [-.0041,.0041]){
    const ring=mesh(key,new T.TorusGeometry(.0035,.00115,6,13),metal,.009,y,0);
    ring.rotation.y=Math.PI/2;
  }
  group.userData.action=()=>{key.rotation.x+=Math.PI/2;};
  group.userData.car={key,wheels};
}

function foldedPaper(group) {
  const inner=color('#d9d1bc',.91,'paper'), edges=color('#e3dac6',.91,'paper');
  inner.side=edges.side=T.DoubleSide;
  const outer = ['北','南','东','西'].map((character,i)=>propFinish(new T.MeshStandardMaterial({
    side:T.DoubleSide,roughness:.9,map:canvasTexture('paper-'+character,128,128,ctx=>{
      ctx.fillStyle=['#efeadf','#f7f1e6','#f2eee4','#ebe7dc'][i];ctx.fillRect(0,0,128,128);
      ctx.strokeStyle='#d8d3c7';ctx.lineWidth=1.1;
      ctx.beginPath();ctx.moveTo(14,117);ctx.lineTo(107,25);ctx.stroke();
      ctx.strokeStyle='#dcd7cc';ctx.beginPath();ctx.moveTo(29,17);ctx.lineTo(103,102);ctx.stroke();
      ctx.translate(74,57);ctx.rotate(i*Math.PI/2+[-.22,.19,-.15,.18][i]);
      ctx.font='43px KaiTi, serif';ctx.textAlign='center';ctx.fillStyle='#514c49';ctx.fillText(character,0,16);
    })}),'paper'));
  const points=[[0,.005,0],[.043,.007,0],[.043,.017,.043],[0,.007,.043],[.012,.033,.024],[.029,.012,.014]];
  function face(part, material, faces){
    const xyz=[],uv=[];
    for(const index of faces){
      const [x,y,z]=points[index];
      xyz.push(x,y-.005,z);uv.push(x/.043,1-z/.043);
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geo.computeVertexNormals();mesh(part,geo,material);
  }
  for(let q=0;q<4;q++){
    const part=new T.Group();
    group.add(part);part.rotation.y=q*Math.PI/2;
    face(part,outer[q],[1,4,2,4,3,2]);
    face(part,inner,[0,1,5,0,5,4,0,4,3]);
    face(part,edges,[1,2,5,2,4,5]);
  }
  group.userData.action=()=>{group.rotation.y+=Math.PI/2;};
  group.userData.folds=group.children.slice();
}

let coverAtlas, coverPromise;
function covers() {
  if (!coverAtlas) {
    coverPromise = new Promise((resolve,reject)=>{
      coverAtlas = new T.TextureLoader().load('./plates/reference-comics.png',resolve,undefined,reject);
    });
    coverPromise.catch(()=>{});
    coverAtlas.colorSpace=T.SRGBColorSpace;
    coverAtlas.anisotropy=8;
  }
  return coverAtlas;
}
export function whenPropTexturesReady() {
  return coverPromise ?? Promise.resolve();
}

const coverBounds=[[10,12,148,199],[164,8,299,199],[9,219,143,411],[169,220,307,413]];
function comics(group) {
  const map=covers();
  const board=['#af3429','#c5332d','#982e29','#b63028'].map(c=>color(c,.7,'paper'));
  const paper=color('#d3bb93',.89,'paper'), ridges=color('#b8a081',.91);
  const width=.148,depth=.208, thickness=.0115;
  const volumes=[];
  for(let i=0;i<4;i++){
    const volume=new T.Group();
    group.add(volume);
    const y=i*thickness;
    volume.position.set([0,-.001,.002,-.001][i],y,[.002,0,-.002,0][i]);
    volume.rotation.y=[-.035,.012,-.016,.043][i];
    box(volume,board[i],[width,.001,depth],[0,.0005,0]);
    box(volume,paper,[width-.004,thickness-.002,depth-.003],[.001,thickness/2,0]);
    box(volume,board[i],[.003,thickness,depth],[-width/2+.0015,thickness/2,0]);
    const geo=new T.PlaneGeometry(width,depth);
    const uv=geo.attributes.uv;
    const [left,top,right,bottom]=coverBounds[i];
    for(let k=0;k<uv.count;k++)uv.setXY(k,(left+uv.getX(k)*(right-left))/318,
      1-bottom/424+uv.getY(k)*(bottom-top)/424);
    const cover=mesh(volume,geo,propFinish(new T.MeshStandardMaterial({map,roughness:.73}),'paper'),0,thickness,0);
    cover.rotation.x=-Math.PI/2;
    for(const z of [-.103,.103])for(const offset of [.003,.006,.009]){
      box(volume,ridges,[width-.006,.0003,.0004],[.001,offset,z]);
    }
    volumes.push(volume);
  }
  group.userData.action=()=>{
    const heights=volumes.map(volume=>volume.position.y);
    volumes.forEach((volume,i)=>{volume.position.y=heights[(i+1)%volumes.length];});
  };
  group.userData.volumes=volumes;
}

export const referenceProps={
  nightlight:{label:'星空灯', build:nightlight},
  flowers:{label:'红花盆栽', build:flowers},
  board:{label:'磁性画板', build:board},
  snake:{label:'彩色魔尺', build:snake},
  marble:{label:'蓝玻璃珠', build:marble},
  car:{label:'红发条车', build:car},
  paper:{label:'东南西北折纸', build:foldedPaper},
  comics:{label:'红封漫画', build:comics},
};

export function buildReferenceProp(id) {
  const group = new T.Group();
  group.name=referenceProps[id].label;
  referenceProps[id].build(group);
  group.updateMatrixWorld(true);
  return group;
}

export function addMarbleTray(group) {
  const material=color('#967e57',.66,'ceramic');
  turn(group,material,[[0,0],[.022,0],[.024,.002],[.025,.007],
    [.023,.007],[.021,.003],[0,.003]]);
}


