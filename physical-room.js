import * as T from 'three';
import {RGBELoader} from './vendor/RGBELoader.js';

// A real HDR environment lights the varnish, glass and enamel from every angle.
let sky;
export function lightRoom(model,station,renderer){
 const {scene,objects}=model,window=station.window;
 sky=new RGBELoader().load('plates/venice-sunset.hdr',texture=>{
  texture.mapping=T.EquirectangularReflectionMapping;
  const generator=new T.PMREMGenerator(renderer);
  const {width,height,data}=texture.image;
  const w=256,h=128,values=new Uint16Array(w*h*4);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const src=4*(Math.floor((y+.5)*height/h)*width+Math.floor((x+.5)*width/w));
   values.set(data.subarray(src,src+4),4*(y*w+x));
  }
  const probe=new T.DataTexture(values,w,h,T.RGBAFormat,T.HalfFloatType);
  probe.mapping=T.EquirectangularReflectionMapping;probe.flipY=texture.flipY;probe.needsUpdate=true;
  scene.environment=generator.fromEquirectangular(probe).texture;
  probe.dispose();generator.dispose();
 });
 sky.mapping=T.EquirectangularReflectionMapping;

 renderer.toneMapping=T.ACESFilmicToneMapping;
 renderer.toneMappingExposure=1.05;
 scene.fog=null;
 const pane=scene.children.find(m=>m.userData.windowFrame);
 if(pane)scene.remove(pane);
 const opening=new T.Mesh(new T.PlaneGeometry(3.14,2.82),new T.ShaderMaterial({
  side:T.DoubleSide,uniforms:{sky:{value:sky}},vertexShader:`
  varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
  fragmentShader:`uniform sampler2D sky;varying vec3 world;
  void main(){vec3 d=normalize(world-cameraPosition);vec2 uv=vec2(atan(d.z,d.x)*.159154943+.5,asin(d.y)*.318309886+.5);
  gl_FragColor=vec4(texture2D(sky,uv).rgb*.8,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`}));
 opening.position.set(0,1.4,-.095);opening.raycast=()=>{};window.add(opening);
 const spot=scene.children.find(n=>n.isSpotLight);
 spot.position.copy(window.localToWorld(new T.Vector3(0,1.65,-.05)));
 spot.target.position.copy(window.localToWorld(new T.Vector3(.25,-.25,4)));
 spot.color.setHex(0xffdbbd);spot.intensity=38;spot.angle=1.1;spot.penumbra=.92;
 spot.castShadow=true;spot.shadow.normalBias=.014;spot.shadow.mapSize.set(1024,1024);
 scene.children.find(n=>n.isDirectionalLight).intensity=.45;
 scene.children.find(n=>n.isHemisphereLight).intensity=.38;
 scene.traverse(n=>{if(n.isMeshStandardMaterial)return;if(n.isMesh)for(const m of [].concat(n.material))if(m.isMeshStandardMaterial)m.envMapIntensity=.34});
 const deck=station.deck, timber=deck.children.find(m=>m.isMesh).material;
 for(const x of [-2.22,2.22])for(const z of [-1.22,1.22]){
  const h=deck.position.y/deck.scale.y,post=new T.Mesh(new T.BoxGeometry(.14,h,.15),timber);
  post.position.set(x,-h/2,z);post.castShadow=post.receiveShadow=true;deck.add(post);
  model.blockers.push(new T.Box3().setFromObject(post).expandByScalar(.12));
 }
 // Seat the small objects on their actual supports after fitting the furniture.
 const byName=new Map(objects.map(o=>[o.name,o.g]));
 for(const [support,top,items] of [
  ['餐桌',1.08,[['搪瓷杯',-.68,.22],['面包',.02,-.12],['碗碟',.02,-.14]]],
  ['书桌',1.08,[['台灯',-.53,-.24]]],['矮柜',1.25,[['红暖壶',.27,.07],['盆栽',-.29,-.08]]]
 ])for(const [name,x,z] of items){
  const g=byName.get(name);g.position.copy(byName.get(support).localToWorld(new T.Vector3(x,top+(name==='面包'?.055:0),z)));
 }
}


