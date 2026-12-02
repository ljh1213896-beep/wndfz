import * as T from 'three';

const size = 256;
const finishes = new Map();
const recipes = {
  plastic: {grain:.033, mottling:.10, bump:.00016, wear:22},
  lacquer: {grain:.029, mottling:.14, bump:.00010, wear:32},
  ceramic: {grain:.032, mottling:.13, bump:.00013, wear:9},
  paper: {grain:.074, mottling:.10, bump:.00014, wear:65},
  leaf: {grain:.045, mottling:.13, bump:.00012, wear:0},
  steel: {grain:.047, mottling:.14, bump:.00013, wear:25},
  rubber: {grain:.064, mottling:.095, bump:.00026, wear:0},
  glass: {grain:.012, mottling:.024, bump:.000013, wear:10},
};

function noise(x,y,seed) {
  let bits=Math.imul(x+seed,374761393)^Math.imul(y+91,668265263);
  bits=Math.imul(bits ^ (bits >>> 13),1274126177);
  return ((bits ^ (bits >>> 16))>>>0)/4294967296;
}

function valueNoise(x,y,cells,seed) {
  const scale=cells/size, px=x*scale, py=y*scale;
  const ix=Math.floor(px), iy=Math.floor(py);
  const sx=px-ix,sy=py-iy;
  const u=sx*sx*(3-2*sx),v=sy*sy*(3-2*sy);
  const a=noise(ix%cells,iy%cells,seed),b=noise((ix+1)%cells,iy%cells,seed);
  const c=noise(ix%cells,(iy+1)%cells,seed),d=noise((ix+1)%cells,(iy+1)%cells,seed);
  return T.MathUtils.lerp(T.MathUtils.lerp(a,b,u),T.MathUtils.lerp(c,d,u),v);
}

function texture(canvas, colorSpace) {
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=colorSpace;
  map.anisotropy=4;
  return map;
}

function finishMaps(type) {
  const recipe=recipes[type];
  const contexts=Array.from({length:3},()=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    return canvas.getContext('2d');
  });
  const surfaces=contexts.map(ctx=>ctx.createImageData(size,size));
  const seed=type.length*17+type.charCodeAt(0);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const cloud=.62*valueNoise(x,y,7,seed)+.38*valueNoise(x,y,29,seed+1)-.5;
    const grain=noise(x,y,seed+2)-.5;
    const patch=recipe.mottling*cloud;
    const values=[
      243+247*(patch+grain*recipe.grain),
      224+253*(patch*.82+grain*recipe.grain*.68),
      128+178*(patch*1.4+grain*recipe.grain),
    ];
    const at=(y*size+x)*4;
    surfaces.forEach(({data},i)=>{
      const tone=values[i];
      data[at]=data[at+1]=data[at+2]=tone;
      data[at+3]=255;
    });
  }
  contexts.forEach((ctx,i)=>ctx.putImageData(surfaces[i],0,0));
  for(let i=0;i<recipe.wear;i++){
    const x=noise(i,1,seed)*size,y=noise(i,2,seed)*size;
    const length=2+noise(i,3,seed)*14;
    const angle=type==='paper'?.17*(noise(i,4,seed)-.5):noise(i,4,seed)*Math.PI;
    contexts.forEach((ctx,index)=>{
      const shades=type==='paper'?['#75644730','#ffffff29','#544d2648']:
        ['#a89b893b','#ffffff66','#554c4059'];
      ctx.strokeStyle=shades[index];
      ctx.lineWidth=noise(i,5,seed)*.65+.23;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x+Math.cos(angle)*length,y+Math.sin(angle)*length);
      ctx.stroke();
    });
  }
  return {
    map:texture(contexts[0].canvas,T.SRGBColorSpace),
    roughnessMap:texture(contexts[1].canvas,T.NoColorSpace),
    bumpMap:texture(contexts[2].canvas,T.NoColorSpace),
  };
}

export function propFinish(material,type) {
  if (!finishes.has(type)) finishes.set(type,finishMaps(type));
  const maps=finishes.get(type);
  if(type!=='glass') material.map ??= maps.map;
  material.roughnessMap=maps.roughnessMap;
  material.bumpMap=maps.bumpMap;
  material.bumpScale=recipes[type].bump;
  return material;
}

let studioProbe;
export function propStudioProbe() {
  if(studioProbe)return studioProbe;
  const width=128,height=64,pixels=new Uint16Array(width*height*4);
  const key=new T.Vector3(-.65,.57,.57).normalize(),rim=new T.Vector3(.73,.34,-.60).normalize();
  const panel=new T.Vector3(.44,.13,.89).normalize(),direction=new T.Vector3();
  const panelRight=new T.Vector3(0,1,0).cross(panel).normalize();
  const panelUp=panel.clone().cross(panelRight);
  for(let y=0;y<height;y++){
    const elevation=(.5-(y+.5)/height)*Math.PI;
    for(let x=0;x<width;x++){
      const turn=(x+.5)/width*Math.PI*2-Math.PI;
      direction.set(Math.cos(elevation)*Math.sin(turn),Math.sin(elevation),Math.cos(elevation)*Math.cos(turn));
      const soft=Math.pow(Math.max(0,direction.dot(key)),31)*5;
      const cool=Math.pow(Math.max(0,direction.dot(rim)),25)*3;
      const horizontal=Math.abs(direction.dot(panelRight)), vertical=Math.abs(direction.dot(panelUp));
      const pane=(1-T.MathUtils.smoothstep(horizontal,.12,.17))*(1-T.MathUtils.smoothstep(vertical,.14,.20));
      const mullion=.18+.82*T.MathUtils.smoothstep(Math.min(horizontal,vertical),.009,.022);
      const window=direction.dot(panel)>.6 ? pane*mullion*4.1 : 0;
      const bounce=.065+.16*Math.max(direction.y,0);
      const i=(y*width+x)*4;
      pixels[i]=T.DataUtils.toHalfFloat(bounce+soft+cool*.58+window*.88);
      pixels[i+1]=T.DataUtils.toHalfFloat(bounce*.90+soft*.88+cool*.76+window*.95);
      pixels[i+2]=T.DataUtils.toHalfFloat(bounce*.83+soft*.73+cool+window);
      pixels[i+3]=T.DataUtils.toHalfFloat(1);
    }
  }
  studioProbe=new T.DataTexture(pixels,width,height,T.RGBAFormat,T.HalfFloatType);
  studioProbe.mapping=T.EquirectangularReflectionMapping;
  studioProbe.colorSpace=T.LinearSRGBColorSpace;
  studioProbe.minFilter=studioProbe.magFilter=T.LinearFilter;
  studioProbe.flipY=true;
  studioProbe.needsUpdate=true;
  return studioProbe;
}

