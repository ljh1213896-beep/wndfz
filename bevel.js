import * as T from 'three';
// Three bevel samples on each shoulder, with a single planar span between them.
const cache=new Map();
function bevelGeometry(w,h,d){
 const half=[w/2,h/2,d/2],r=Math.min(.018,Math.min(...half)*.24);
 const p=[],n=[],uv=[],ix=[];
 for(let face=0;face<6;face++){
 const axis=Math.floor(face/2),u=(axis+1)%3,v=(axis+2)%3,sign=face%2?-1:1,start=p.length/3;
 function stops(l){return [-l,-l+r*.24,-l+r*.64,-l+r,l-r,l-r*.64,l-r*.24,l]}
 const us=stops(half[u]),vs=stops(half[v]);
 for(let j=0;j<8;j++)for(let i=0;i<8;i++){
 const q=[0,0,0];q[axis]=sign*half[axis];q[u]=us[i];q[v]=vs[j];
 const inner=q.map((x,k)=>T.MathUtils.clamp(x,-half[k]+r,half[k]-r)),normal=q.map((x,k)=>x-inner[k]),len=Math.hypot(...normal);
 for(let k=0;k<3;k++){normal[k]/=len;p.push((inner[k]+r*normal[k])/(2*half[k]));n.push(normal[k]*2*half[k])}
 uv.push(.5+us[i]/(2*half[u]),.5+vs[j]/(2*half[v]));
 if(i<7&&j<7){const a=start+j*8+i;if(sign===1)ix.push(a,a+1,a+8,a+1,a+9,a+8);else ix.push(a,a+8,a+1,a+1,a+8,a+9)}
 }}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);return g
}
export function softenFurniture(objects){
 for(const o of objects)o.g.traverse(m=>{
 if(!m.isMesh||m.geometry.type!=='BoxGeometry'||m.geometry.parameters.width!==1||m.geometry.parameters.height!==1||m.geometry.parameters.depth!==1)return;
 const dims=m.scale.toArray();if(Math.min(...dims)<.028||Math.max(...dims)<.11)return;
 const id=dims.map(x=>x.toFixed(4)).join('/');if(!cache.has(id))cache.set(id,bevelGeometry(...dims));m.geometry=cache.get(id)
 });
}
