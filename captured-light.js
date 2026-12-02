import * as T from 'three';
import {entrance,setLens} from './survey.js';

// Freeze the reference coordinates in each mesh's local geometry. Moving the
// chair or opening a door moves its captured surface colour with the object.
export function captureRoom(scene,renderer) {
 const camera=new T.PerspectiveCamera(50,2,.045,75);
 camera.position.copy(entrance);
 setLens(camera,2);camera.updateMatrixWorld();scene.updateMatrixWorld(true);
 const target=new T.WebGLRenderTarget(1774,887);
 target.depthTexture=new T.DepthTexture(1774,887,T.UnsignedIntType);
 const hidden=[];
 scene.traverse(m=>{if(m.visible&&(m.userData.windowFrame||m.isSprite||(m.isMesh&&m.material.transparent&&!m.material.alphaTest))){hidden.push(m);m.visible=false}});
 const previous=renderer.getRenderTarget(),cheap=new T.MeshBasicMaterial({side:T.DoubleSide});
 scene.overrideMaterial=cheap;renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);
 renderer.setRenderTarget(previous);scene.overrideMaterial=null;cheap.dispose();
 hidden.forEach(m=>m.visible=true);
 const loader=new T.TextureLoader(),colour=loader.load('plates/survey-colour.jpg'),mask=loader.load('plates/survey-regions.png');
 const fills=loader.load('plates/survey-fill.png');fills.colorSpace=T.SRGBColorSpace;fills.generateMipmaps=false;fills.minFilter=T.LinearFilter;
 colour.colorSpace=T.SRGBColorSpace;colour.anisotropy=renderer.capabilities.getMaxAnisotropy();
 mask.magFilter=mask.minFilter=T.NearestFilter;mask.generateMipmaps=false;
 const projection=camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse);
 const materials=new Set(),used=new Set(),p=new T.Vector4();
 const illumination={value:1};
 scene.traverse(mesh=>{
  if(!mesh.isMesh||mesh.material.transparent||mesh.material.isShaderMaterial)return;
  let node=mesh,category=0;
  while(node){if(node.userData.survey!==undefined){category=node.userData.survey;break}
   if(node.userData.owner){category=-1;break}node=node.parent}
  if(used.has(mesh.geometry))mesh.geometry=mesh.geometry.clone();
  used.add(mesh.geometry);
  const pos=mesh.geometry.attributes.position,coords=new Float32Array(pos.count*4),ids=new Float32Array(pos.count).fill(category);
  const transform=projection.clone().multiply(mesh.matrixWorld);
  for(let i=0;i<pos.count;i++){p.set(pos.getX(i),pos.getY(i),pos.getZ(i),1).applyMatrix4(transform);p.toArray(coords,i*4)}
  mesh.geometry.setAttribute('refClip',new T.BufferAttribute(coords,4));mesh.geometry.setAttribute('refRegion',new T.BufferAttribute(ids,1));
  for(const m of [].concat(mesh.material))materials.add(m);
 });
 for(const m of materials){const prior=m.onBeforeCompile;
  m.onBeforeCompile=function(s,r){prior.call(this,s,r);
   Object.assign(s.uniforms,{surveyMap:{value:colour},regionMap:{value:mask},regionFill:{value:fills},surveyDepth:{value:target.depthTexture},surveyLight:illumination});
   s.vertexShader='attribute vec4 refClip; attribute float refRegion; varying vec4 picture; varying float region;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npicture=refClip;region=refRegion;');
   s.fragmentShader='uniform sampler2D surveyMap,regionMap,regionFill,surveyDepth;uniform float surveyLight;varying vec4 picture;varying float region;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 uvz=picture.xyz/max(.0001,picture.w)*.5+.5;
   vec2 border=min(uvz.xy,1.-uvz.xy);
   float inside=smoothstep(0.,.008,min(border.x,border.y))*step(.0001,picture.w);
   float visible=1.-smoothstep(.00004,.00022,uvz.z-texture2D(surveyDepth,uvz.xy).r);
   float same=1.-step(.6,abs(texture2D(regionMap,uvz.xy).r*255.-region));
   float nearEntry=1.-smoothstep(.07,1.2,distance(cameraPosition,vec3(0.,1.72,4.8)));
      vec2 tile=vec2(mod(region,8.),3.-floor(region/8.));
   vec4 surface=texture2D(regionFill,(tile+clamp(uvz.xy,.003,.997))/vec2(8.,4.));
   float valid=inside*step(-.5,region);
   // At walking distance carry the measured local colour into previously
   // hidden patches, leaving the relief and occlusion to the actual mesh.
   vec3 shaded=outgoingLight*(.82+.18*surveyLight);
   vec3 recovered=surface.rgb*surveyLight*(.78+.32*clamp(dot(shaded,vec3(.21,.72,.07)),0.,1.));
   outgoingLight=mix(shaded,recovered,valid*surface.a*(1.-nearEntry)*.53);
   float weight=valid*visible*mix(.42*same,1.,nearEntry);
   outgoingLight=mix(outgoingLight,texture2D(surveyMap,uvz.xy).rgb*surveyLight,weight);
   #include <opaque_fragment>`);
  };m.needsUpdate=true;
 }
 // Clip the distant landscape to the physical opening from every viewpoint.
 const sky=scene.children.find(m=>m.userData.windowFrame);
 if(sky){
  const m=sky.material,decorate=m.onBeforeCompile;
  m.onBeforeCompile=function(s,r){
   decorate.call(this,s,r);s.uniforms.windowFrame={value:sky.userData.windowFrame};
   s.vertexShader='varying vec3 outsidePoint;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\noutsidePoint=(modelMatrix*vec4(transformed,1.)).xyz;');
   s.fragmentShader='uniform mat4 windowFrame;varying vec3 outsidePoint;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
    vec3 eyeLocal=(windowFrame*vec4(cameraPosition,1.)).xyz;
    vec3 viewLocal=(windowFrame*vec4(outsidePoint,1.)).xyz;
    vec2 crossing=mix(eyeLocal.xy,viewLocal.xy,eyeLocal.z/(eyeLocal.z-viewLocal.z));
    if(abs(crossing.x)>1.59||crossing.y<-.02||crossing.y>2.82)discard;`)
    .replace('mix(.42*same,1.,nearEntry)','nearEntry').replace('valid*surface.a*(1.-nearEntry)*.53','0.');
  };m.needsUpdate=true;
 }
 return illumination;
}





