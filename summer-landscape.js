import * as T from 'three';
import {mergeGeometries} from './vendor/utils/BufferGeometryUtils.js';
import {GLTFLoader} from './vendor/loaders/GLTFLoader.js';

const base='./vendor/summer-field/';
const rand=(i,k)=>T.MathUtils.euclideanModulo(Math.sin(i*81.353+k*27.141)*43758.5453,1);
function newSky(scene) {
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,fog:false,
    uniforms:{dusk:{value:0}},
    vertexShader:`varying vec3 direction;
      void main(){direction=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 direction;uniform float dusk;
      float hash(vec2 v){return fract(sin(dot(v,vec2(123.4,351.7)))*46172.79);}
      float noise(vec2 v){vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){vec3 d=normalize(direction);vec3 sun=normalize(vec3(-.54,.17-.25*dusk,-1.));
        float h=max(d.y,0.),r=length(d-sun);
        vec3 horizon=mix(vec3(.99,.66,.38),vec3(.48,.30,.32),dusk);
        vec3 zenith=mix(vec3(.22,.46,.77),vec3(.036,.071,.18),dusk);
        vec3 col=mix(horizon,zenith,pow(smoothstep(0.,.8,h),.56));
        vec2 p=d.xz/max(.13,h)*vec2(.65,1.5);
        float cloud=noise(p)*.5+noise(p*2.)*.3+noise(p*4.2)*.2;
        col=mix(col,vec3(1.,.83,.70)*(1.-dusk*.55),smoothstep(.52,.84,cloud)*.38*smoothstep(.01,.22,h));
        col+=vec3(1.,.63,.27)*(exp(-r*8.)*.7+exp(-r*44.)*1.6+(1.-smoothstep(.009,.014,r))*7.)*(1.-dusk*.82);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  scene.add(new T.Mesh(new T.SphereGeometry(82,40,24),material));
  return material.uniforms.dusk;
}

function meadow(scene) {
  // Taper and bend each blade along its length. A single draw also carries the darker root and sunlit tip.
  // Preallocate the interleaved blade batches to keep startup memory bounded.
  const blades=148000;
  const pos=new Float32Array(blades*15),colors=new Float32Array(blades*15),uv=new Float32Array(blades*10),idx=new Uint32Array(blades*9);
  let vertex=0,element=0;
  const shadow=(x,z)=>{
    const dist=z+10.6;
    const canopy=Math.exp(-((x-1.1-dist*.60)**2/9+(dist-3.5)**2/42));
    return canopy*(.77+.23*Math.sin(x*8.3+Math.sin(z*7)));
  };
  for(let i=0;i<blades;i++){
    const clump=Math.floor(i/5),near=clump%4!==0;
    const x=(rand(clump,1)-.5)*(near?24:48)+(rand(i,12)-.5)*.19,z=7-rand(clump,2)*(near?22:40)+(rand(i,13)-.5)*.16;
    const path=T.MathUtils.smoothstep(Math.abs(x-(4.3-.23*z)),.35,1.1);
    const h=(.19+.57*rand(i,3))*(.1+.9*path);
    const w=.003+.008*rand(i,4),a=rand(i,5)*Math.PI*2;
    const wx=Math.cos(a)*w,wz=Math.sin(a)*w,bend=(.19+.56*rand(i,6))*h;
    const shade=(.48+.59*rand(i,7))*(1-shadow(x,z)*.82);
    const golden=.09+.78*rand(i,9)+.21*Math.sin(x*.85+Math.sin(z*.72));
    const start=vertex;
    for(const [height,width,side] of [[0,1,-1],[0,1,1],[.55,.72,-1],[.55,.72,1],[1,0,0]]){
      pos.set([x+wx*width*side+bend*height*height*Math.sin(a)+.07*height*height,height*h-.02,z+wz*width*side+bend*height*height*Math.cos(a)],vertex*3);
      colors.set([shade*(.020+height*(.135+.39*golden)),shade*(.049+height*(.20+.17*golden)),shade*(.012+height*.045*golden)],vertex*3);
      uv.set([height,rand(i,10)*6.28],vertex++*2);
    }
    idx.set([start,start+1,start+2,start+1,start+3,start+2,start+2,start+3,start+4],element);element+=9;
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.BufferAttribute(pos,3));geo.setAttribute('color',new T.BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.BufferAttribute(uv,2));geo.setIndex(new T.BufferAttribute(idx,1));
  const uniforms=T.UniformsUtils.merge([T.UniformsLib.fog,{time:{value:0},dusk:{value:0}}]);
  const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexColors:true,fog:true,
    vertexShader:`#include <fog_pars_vertex>
    uniform float time;varying vec3 ink;void main(){vec3 p=position;
    float gust=sin(time*.9+p.x*.47+p.z*.36)+.35*sin(time*1.6+uv.y);
    p.x+=uv.x*uv.x*gust*.085;vec4 mvPosition=modelViewMatrix*vec4(p,1.);
    ink=color*(1.+uv.x*gust*.08);gl_Position=projectionMatrix*mvPosition;
    #include <fog_vertex>
    }`,fragmentShader:`#include <fog_pars_fragment>
    uniform float dusk;varying vec3 ink;void main(){gl_FragColor=vec4(ink*mix(vec3(1.16,1.01,.88),vec3(.18,.25,.39),dusk),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
    }`
  });
  scene.add(new T.Mesh(geo,mat));return uniforms;
}

export async function landscape(scene){
  const loader=new T.TextureLoader();
  async function surface(name,repeat,color=0xffffff){
    const [map,normalMap]=await Promise.all(['diffuse','nor_gl'].map(k=>loader.loadAsync(base+name+'-'+k+'.jpg')));
    for(const t of [map,normalMap]){t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(...repeat);t.anisotropy=4;}
    map.colorSpace=T.SRGBColorSpace;
    return new T.MeshStandardMaterial({map,normalMap,color,roughness:.92,normalScale:new T.Vector2(.55,.55)});
  }
  const [earth,bark,boards,roof,deck,leaves,tyre]=await Promise.all([
    surface('leafy_grass',[24,24],0xaab77b),surface('jolcham_oak_bark_01',[1,2.5]),surface('wood_planks_grey',[2,2],0xe2d6ba),
    surface('roof_slates_02',[3,2],0x976858),surface('weathered_planks',[3,1]),loader.loadAsync(base+'oak-leaf.png'),
    new GLTFLoader().loadAsync(base+'old_tyre/old_tyre.gltf')
  ]);
  leaves.colorSpace=T.SRGBColorSpace;
  const siding=boards.clone();
  siding.onBeforeCompile=shader=>{shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
    '#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.70,.64,.51),.72);');};
  siding.customProgramCacheKey=()=>'limewashed-siding';
  const dark=new T.MeshStandardMaterial({color:0x44392d}),trim=new T.MeshStandardMaterial({color:0xe2d6bc});
  const light=new T.MeshBasicMaterial({color:0xffce83});
  const cube=new T.BoxGeometry(), buckets=new Map();
  function plank(x,y,z,w,h,d,m,tilt=0){
    const g=cube.clone().scale(w,h,d).rotateX(tilt).translate(x,y,z);
    if(!buckets.has(m))buckets.set(m,[]);buckets.get(m).push(g);
  }
  const ground=new T.Mesh(new T.PlaneGeometry(110,110),earth);ground.rotation.x=-Math.PI/2;ground.position.y=-.035;scene.add(ground);
  // Gabled clapboard farmhouse with a deep porch, lit sash windows and shutters.
  const hx=9.5,hz=-16;
  plank(hx,2.05,hz,6.8,4.1,4.2,siding);
  for(const side of [-1,1])plank(hx,4.78,hz+side*1.14,7.55,.16,2.9,roof,side*.53);
  // Close both triangular gable ends.
  const shape=new T.Shape();shape.moveTo(-2.1,0);shape.lineTo(2.1,0);shape.lineTo(0,1.37);shape.closePath();
  const gable=new T.ShapeGeometry(shape);
  for(const side of [-1,1]){const g=new T.Mesh(gable,trim);g.position.set(hx+side*3.39,4.06,hz);g.rotation.y=side*Math.PI/2;scene.add(g);}
  const front=hz+2.13;
  for(const y of [1.17,3.08])for(const dx of [-2.52,-.83,.83,2.52]){
    plank(hx+dx,y,front,.82,1.13,.08,trim);
    plank(hx+dx,y,front+.06,.66,.95,.04,y>2?dark:light);
    for(const side of [-1,1])plank(hx+dx+side*.54,y,front,.20,1.10,.10,dark);
    plank(hx+dx,y,front+.09,.042,.97,.04,trim);plank(hx+dx,y,front+.09,.67,.042,.04,trim);
  }
  plank(hx,.38,front+.69,7.35,.25,1.67,deck);plank(hx,2.27,front+.68,7.5,.13,1.92,roof,.12);
  for(let i=0;i<6;i++)plank(hx-3.43+i*1.37,1.28,front+1.38,.09,1.68,.09,trim);
  for(const side of [-1,1]){
    plank(hx+side*2.27,.97,front+1.36,2.12,.06,.07,trim);
    for(let i=0;i<11;i++)plank(hx+side*(1.25+i*.197),.73,front+1.36,.034,.49,.038,trim);
  }
  for(let i=0;i<3;i++)plank(hx,.075+i*.065,front+2.13-i*.22,1.75,.14+i*.13,.33,deck);
  const posts=[...Array(56)].map((_,i)=>-34+i*1.18);
  for(const x of posts){if(x>4&&x<7)continue;plank(x,.63,-8.6,.10,1.29,.10,deck);for(const y of [.40,.91])plank(x+.57,y,-8.6,1.23,.095,.07,deck);}
  for(const [material,parts] of buckets){const geo=mergeGeometries(parts);scene.add(new T.Mesh(geo,material));parts.forEach(g=>g.dispose());}
  cube.dispose();

  // Build branching silhouettes, then cluster photographed alpha-cutout oak sprays along the terminal branches.
  const segments=[],cards=[],up=new T.Vector3(0,1,0);
  let serial=0;
  function branch(from,dir,len,radius,depth){
    const k=serial++,end=from.clone().addScaledVector(dir,len);
    const g=new T.CylinderGeometry(radius*.65,radius,len,depth>2?8:5);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir));g.translate(...from.clone().lerp(end,.5).toArray());segments.push(g);
    if(depth<3)for(let i=0;i<(depth===0?7:5);i++){
      const radius=len*(.42+rand(k,i+17));
      cards.push({x:end.x+(rand(k+i,44)-.5)*radius*1.8,y:end.y+(rand(k+i,23)-.45)*radius,z:end.z+(rand(k+i,32)-.5)*radius*1.8,
        size:.58+len*.90,angle:rand(k+i,61)*6.28,color:rand(k+i,81)});
    }
    if(!depth)return;
    const arms=depth===4?5:3;
    for(let i=0;i<arms;i++){
      const a=i*6.283/arms+k*1.83+rand(k,i)*.7;
      const v=new T.Vector3(Math.cos(a),.33+rand(k,i+5)*1.17,Math.sin(a)).addScaledVector(dir,.42).normalize();
      branch(from.clone().lerp(end,.56+.43*rand(k,i+1)),v,len*(.55+.19*rand(k,i+9)),radius*.55,depth-1);
    }
  }
  branch(new T.Vector3(1.18,0,-10.6),up,3.4,.36,4);
  for(let i=0;i<58;i++){
    const a=i*.1085,x=Math.sin(a)*34,z=-7-Math.cos(a)*24;
    const gap=Math.exp(-((x+17)**2/22+(z+28)**2/28));
    const h=(2.2+rand(i,12)*2.4)*(1-.82*gap);
    branch(new T.Vector3(x,0,z),up,h,.26,2);
    // Fill in low hawthorn and saplings along the field edge; the openings are uneven.
    for(let j=0;j<36;j++){
      const k=i*36+j,v=rand(k,29);
      cards.push({x:x+(rand(k,32)-.5)*4.3,y:.32+v*h*.95,z:z+rand(k,33)*1.7,
        size:1.1+rand(k,34)*1.6,angle:rand(k,35)*6.28,color:rand(k,36)*.62});
    }
  }
  const wood=new T.Mesh(mergeGeometries(segments),bark);scene.add(wood);segments.forEach(g=>g.dispose());
  const canopy=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshLambertMaterial({map:leaves,alphaTest:.40,side:T.DoubleSide}),cards.length);
  const pose=new T.Object3D(),tint=new T.Color();
  cards.forEach((c,i)=>{pose.position.set(c.x,c.y,c.z);pose.rotation.set((c.color-.5)*1.9,c.angle,(rand(i,4)-.5)*2.8);
    pose.scale.setScalar(c.size);pose.updateMatrix();canopy.setMatrixAt(i,pose.matrix);canopy.setColorAt(i,tint.setHSL(.185+c.color*.023,.36,.36+c.color*.34));});scene.add(canopy);
  const swing=tyre.scene,box=new T.Box3().setFromObject(swing),size=box.getSize(new T.Vector3());
  const rig=new T.Group();rig.add(swing);swing.position.sub(box.getCenter(new T.Vector3()));
  rig.scale.setScalar(.78/Math.max(size.x,size.y,size.z));if(size.y<Math.min(size.x,size.z))rig.rotation.x=Math.PI/2;
  rig.position.set(-1.05,.87,-9.83);scene.add(rig);
  const rope=new T.Mesh(new T.CylinderGeometry(.014,.014,2.38,6),dark);rope.position.set(-1.05,2.37,-9.83);scene.add(rope);

  // Pale seed heads catch the low sun above the green blades.
  const heads=new T.InstancedMesh(new T.SphereGeometry(1,4,3),new T.MeshLambertMaterial({color:0xe4c982}),720);
  for(let i=0;i<heads.count;i++){
    const x=(rand(i,41)-.5)*19,z=5-rand(i,42)*15;
    pose.position.set(x,.50+rand(i,43)*.22,z);pose.scale.set(.008,.057,.008);
    pose.rotation.set(.18+rand(i,44)*.36,rand(i,45)*6.28,-.22);pose.updateMatrix();heads.setMatrixAt(i,pose.matrix);
  }scene.add(heads);
  const sky=newSky(scene),grass=meadow(scene);
  scene.fog=new T.FogExp2(0xb59b82,.015);
  return {step(time,dusk){grass.time.value=time;sky.value=grass.dusk.value=dusk;
    scene.fog.color.set(0xb59b82).lerp(new T.Color(0x515064),dusk);}};
}

