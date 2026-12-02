import * as T from 'three';
import {particleMotionGLSL} from './particle-motion.js';

// One stratified sample per cell. The seed is stable as the camera moves.
function samples(countX,countY){
 const array=new Float32Array(countX*countY*3);
 let seed=18411;
 const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 for(let i=0,k=0;i<countX*countY;i++){
  const cell=(i*1669)%(countX*countY),x=cell%countX,y=Math.floor(cell/countX);
  array[k++]=(x+random())/countX;array[k++]=(y+random())/countY;array[k++]=random();
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.BufferAttribute(array,3));return geo;
}
const vert=`
uniform sampler2D plate,field,birdMap,boxMap,officeClean;
uniform float clock,soft,spread,ending,lit,office,zoom,sizePx,focus,action,curtain,flight,channel,wake,bearDissolve,bearLayer;
uniform vec4 bounds;uniform vec2 mouse, viewport, cursorFlow;
varying vec2 filmUV;varying vec3 tint;varying float opacity;
${particleMotionGLSL}
float officeDepth(vec2 uv) {
 float chair=93./255.;
 float wall=47./255.;
 float desk=max(wall,(uv.y*500.-283.)/255.);
 float chairEdge=mix(.38,.344,smoothstep(.423,.68,uv.y));
 float onChair=smoothstep(chairEdge-.004,chairEdge+.004,uv.x)*smoothstep(.416,.442,uv.y);
 return mix(mix(wall,chair,onChair),desk,smoothstep(.681,.697,uv.y));
}
void main(){
 vec2 uv=bounds.xy+position.xy*bounds.zw;float seed=position.z;filmUV=uv;
 vec4 data=texture2D(field,uv);float group=floor(data.g*255.+.5);
 vec3 rgb=texture2D(plate,uv).rgb;
 float depth=data.r;
 float bearMask=1.;
 float reveal=smoothstep(.06,.75,bearDissolve);
 if(bearLayer>.5){
   // The office depth map already isolates the bear inside this sample grid.
   bearMask=smoothstep(.59,.72,depth);
 }else if(office>.5&&reveal>0.){
   vec2 inside=smoothstep(vec2(.235,.365),vec2(.257,.397),uv)
     *(1.-smoothstep(vec2(.486,.837),vec2(.512,.872),uv));
   float blendAmount=inside.x*inside.y*reveal;
   if(blendAmount>0.){
     rgb=mix(rgb,texture2D(officeClean,uv).rgb,blendAmount);
     depth=mix(depth,officeDepth(uv),blendAmount*smoothstep(.59,.72,depth));
   }
 }
 if(office<.5&&(group==4.||group==5.)){
 vec2 coords=group==4.?(uv*vec2(900.,450.)-vec2(430.,239.))/vec2(35.,25.):(uv*vec2(900.,450.)-vec2(365.,270.))/vec2(28.,21.);
 vec4 obj=group==4.?texture2D(boxMap,coords):texture2D(birdMap,coords);
 rgb=mix(rgb,obj.rgb,obj.a);
 }
 float lum=dot(rgb,vec3(.24,.62,.14));
 vec3 p=vec3((uv.x-.5)*16.,(.5-uv.y)*mix(8.,9.,office),depth*2.6-1.25);
 // Two spatial scales of coherent wind over a stable surface; a minority of
 // grains lift free and describe the airflow in front of the material.
 float mobile=smoothstep(.80,.99,seed), phase=seed*62.8;
 float time=clock*mix(1.,.22,soft);
 vec3 flow=vec3(sin(1.3*p.y+time*.8)+.45*cos(2.1*p.x-time),cos(1.6*p.x-time*.73)+.42*sin(2.3*p.y+time),sin(p.x-p.y+time*.67));
 p+=flow*(.011+mobile*(.065+.085*(.5+.5*sin(time+phase))))*mix(1.,.25,soft);
 p.z+=mobile*(.12+.32*sin(phase+time*.78))+.016*(seed-.5);
 float response=sin(action*6.)*exp(-action*.76);
 if(office<.5){
 if(group==1.&&focus==1.){vec2 pivot=vec2(3.5,-1.64);float a=response*.13;vec2 v=p.xy-pivot;p.xy=pivot+mat2(cos(a),sin(a),-sin(a),cos(a))*v;}
 if(group==7.)p.x+=sign(uv.x-.34)*curtain*.36;
 if(group==8.)p.x+=sin(time*2.6+uv.y*36.)*.04+response*.40*float(focus==2.);
 if(group==5.){p.y+=flight*.67;p.x+=flight*.23*sin(time*1.7);}
 if(group==4.&&focus==4.){p.y+=response*.06;rgb+=vec3(.3,.15,.04)*abs(response);}
 if(group==9.&&channel>.5){rgb=channel>1.5?.55+.38*cos(floor(uv.x*180.)+vec3(0.,2.,4.)):mix(vec3(.12,.24,.23),vec3(.88,.66,.33),step(uv.y,.22+.008*sin(uv.x*520.)));}
 }
 float delay=group==3.?.40:(group==0.?.22:0.);
 float separation=smoothstep(delay+seed*.15,.96,spread);
 p+=vec3(flow.xy+vec2(.35,.85),sin(phase))*(1.+seed*3.5)*separation*mix(1.,.08,soft);
 if(bearLayer>.5){
   float release=smoothstep(.06+seed*.20,.89,bearDissolve);
   p+=vec3(.32+flow.x*.69,1.1+flow.y*.62,flow.z*.74)*release*(.52+seed*1.8)*mix(1.,.4,soft);
 }
 vec4 clip=projectionMatrix*modelViewMatrix*vec4(p,1.);
 vec2 d=clip.xy/clip.w-mouse;
 float ripple=exp(-dot(d*vec2(1.65,1.),d*vec2(1.65,1.))*53.)*wake;
 if(office>.5){
   vec3 flutter=grainFlutter(seed,clock);
   vec3 drift=flutter*.075 + grainSwell(p*.58,clock)*.11*(.67+.33*seed);
   vec4 micro=projectionMatrix*vec4(mat3(viewMatrix)*drift,0.);
   vec2 pixels=d*viewport*.5;
   float radius=max(1.,viewport.y*.0775);
   float local=exp(-dot(pixels,pixels)/(radius*radius))*wake;
   vec2 offset=grainOffset(micro.xy/clip.w*viewport*.5,flutter,viewport.y);
   offset+=grainBrush(pixels,radius,cursorFlow)*local;
   clip.xy+=offset*2.*clip.w/viewport*(1.-.78*soft);
   ripple=0.;
 } else {
   clip.xy+=ripple*(d*.20+vec2(sin(time*3.+p.y*5.),cos(time*2.+p.x*4.))*.009)*clip.w*(1.-.85*soft);
 }
 gl_Position=clip;float light=pow(max(lum,.001),.56);
 tint=clamp(pow(rgb,vec3(.71))*(1.17+.30*seed)+mobile*light*.22,0.,1.);
 tint+=ripple*.12*light;
 opacity=(1.-separation*.97)*(.80+.2*seed);
 if(bearLayer>.5){
   opacity*=bearMask*reveal*(1.-smoothstep(.38+seed*.15,.91,bearDissolve));
 }
 if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))opacity=0.;
 if(ending>.5){
 float frame=group==3.?1.:0.;
 float rim=(1.-smoothstep(.007,.032,abs(uv.y-(.132+uv.x*.15))))*(1.-smoothstep(.04,.21,abs(uv.x-.36)));
 opacity*=max(frame,rim*.53)*(.15+.85*lit);
 float pane=(1.-smoothstep(.300,.315,uv.x))*smoothstep(.34,.36,uv.y);
 tint=mix(tint*.53,vec3(1.,.68,.33)*(.66+.34*seed),lit*(.13+.87*pane));
 }
 if(office>.5&&focus==10.)tint+=vec3(.45,.23,.065)*exp(-length(uv-vec2(.37,.61))*11.)*(1.-reveal);
 gl_PointSize=clamp(sizePx*(.78+seed*.82+mobile*.31)*zoom,.85,9.);
}
`;
const frag=`uniform float surface,ending;uniform sampler2D plate;varying vec2 filmUV;varying vec3 tint;varying float opacity;void main(){if(surface>.5){if(opacity<.015)discard;vec3 c=ending>.5?tint:pow(texture2D(plate,filmUV).rgb,vec3(.85));gl_FragColor=vec4(c,opacity*.88);return;}float d=length(gl_PointCoord-.5)*2.;if(d>1.||opacity<.012)discard;gl_FragColor=vec4(tint,(1.-smoothstep(.44,1.,d))*opacity);}`;
export async function makeCloud(scene){
 const loader=new T.TextureLoader();
 const textures=await Promise.all(['../scene-assets/rural.jpg','../scene-assets/room-field.png','office.jpg','office-field.png','bird.webp','box.webp','office-clean.png'].map(name=>loader.loadAsync('plates/'+name)));
 textures.forEach((t,i)=>{t.flipY=false;t.generateMipmaps=false;t.minFilter=t.magFilter=i===1||i===3?T.NearestFilter:T.LinearFilter});
 const uniforms=Object.fromEntries(Object.entries({surface:0,plate:textures[0],field:textures[1],birdMap:textures[4],boxMap:textures[5],officeClean:textures[6],bounds:new T.Vector4(0,0,1,1),clock:0,soft:0,spread:0,ending:0,lit:0,office:0,zoom:1,sizePx:1,focus:0,action:99,curtain:0,flight:0,channel:0,wake:0,bearDissolve:0,bearLayer:0,mouse:new T.Vector2(5,5),viewport:new T.Vector2(1,1),cursorFlow:new T.Vector2()}).map(([k,value])=>[k,{value}]));
 const material=new T.ShaderMaterial({uniforms,vertexShader:vert,fragmentShader:frag,transparent:true,depthWrite:false});
 const mesh=new T.Points(samples(1440,810),material);mesh.frustumCulled=false;scene.add(mesh);
 const bearMat=new T.ShaderMaterial({
  uniforms:{...uniforms,bearLayer:{value:1},bounds:{value:new T.Vector4(.247,.389,.25,.458)}},
  vertexShader:vert,fragmentShader:frag,transparent:true,depthWrite:false,
 });
 const bear=new T.Points(samples(288,302),bearMat);bear.frustumCulled=false;
 bear.visible=false;bear.renderOrder=1;scene.add(bear);
 // Close-ups receive an additional local sample grid instead of magnified gaps.
 const patchMat=material.clone();for(const k of Object.keys(uniforms))if(k!=='bounds')patchMat.uniforms[k]=uniforms[k];
 const patch=new T.Points(samples(720,480),patchMat);patch.frustumCulled=false;patch.visible=false;scene.add(patch);
 // A continuous fine-grained surface resolves details between moving grains.
 const baseGeo=new T.PlaneGeometry(1,1,240,135),uv=baseGeo.attributes.uv,xyz=baseGeo.attributes.position;
 for(let i=0;i<xyz.count;i++)xyz.setXYZ(i,uv.getX(i),1-uv.getY(i),.32);
 const baseMat=material.clone();for(const k of Object.keys(uniforms))if(k!=='surface')baseMat.uniforms[k]=uniforms[k];
 baseMat.uniforms.surface.value=1;baseMat.side=T.DoubleSide;
 const baseMesh=new T.Mesh(baseGeo,baseMat);baseMesh.frustumCulled=false;baseMesh.renderOrder=-1;scene.add(baseMesh);
 let quality=1,slowFrames=0,fastFrames=0;
 return {count:mesh.geometry.attributes.position.count,render(state){
 if(state.dt>.095){slowFrames++;fastFrames=0}else if(state.dt<.035){fastFrames++;slowFrames=0}
 if(slowFrames>=3){quality=Math.max(.20,quality*.68);slowFrames=0}
 if(fastFrames>=90){quality=Math.min(1,quality*1.12);fastFrames=0}
 for(const layer of [mesh,patch,bear])layer.geometry.setDrawRange(0,Math.floor(layer.geometry.attributes.position.count*quality));
 baseMesh.visible=!state.desk;
 const desk=state.desk?2:0;uniforms.plate.value=textures[desk];uniforms.field.value=textures[desk+1];
 for(const [k,v] of Object.entries(state.params))uniforms[k].value=v;
 bear.visible=state.desk&&state.params.bearDissolve>0&&state.params.bearDissolve<.91;
 uniforms.sizePx.value/=Math.pow(quality,.16);
 patch.visible=!!state.crop;if(state.crop)patchMat.uniforms.bounds.value.set(...state.crop);
 }};
}
