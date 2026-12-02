const canvas=document.querySelector('#paper');
const ctx=canvas.getContext('2d',{willReadFrequently:true});
const [width,height]=[canvas.width,canvas.height];
const colours=[
  ['石墨','#494139'],['砖红','#a7453e'],['橘黄','#c67c31'],['金色','#bc9f44'],
  ['草绿','#54764a'],['天蓝','#4b7ca2'],['紫罗兰','#745984'],
];
const tray=document.querySelector('#colours');
const submit=document.querySelector('#send'),undo=document.querySelector('#undo');
const thickness=[...document.querySelectorAll('[data-width]')];
let palette=0, size=5.1, pointer=null, last, marked=false, seed=9207, submitted=false;
const history=[];
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const [index,[name,colour]] of colours.entries()){
  const swatch=document.createElement('button');
  swatch.type='button';swatch.title=name;swatch.setAttribute('aria-label',name);
  swatch.style.setProperty('--colour',colour);
  swatch.onclick=()=>{palette=index;styleButtons();};
  tray.append(swatch);
}
for(const control of thickness)control.onclick=()=>{size=Number(control.dataset.width);styleButtons();};
function styleButtons(){
  [...tray.children].forEach((swatch,i)=>swatch.setAttribute('aria-pressed',String(i===palette)));
  for(const control of thickness)control.setAttribute('aria-pressed',String(Number(control.dataset.width)===size));
}
styleButtons();
const paper=document.createElement('canvas');paper.width=width;paper.height=height;
const paperInk=paper.getContext('2d');
paperInk.fillStyle='#f1ead6';paperInk.fillRect(0,0,width,height);
for(let i=0;i<82000;i++){
  paperInk.fillStyle=i%3===0?'#584d3522':'#fffdfaa0';
  paperInk.fillRect(random()*width,random()*height,.4+random()*2.0,.42+random()*.9);
}
ctx.drawImage(paper,0,0);
try{
  const saved=sessionStorage.getItem('warm-house-submitted-drawing');
  if(saved){const previous=new Image();previous.onload=()=>{if(!marked && pointer===null){ctx.drawImage(previous,0,0);marked=true;refresh();}};previous.src=saved;}
}catch{}
function refresh(){submit.disabled=!marked||pointer!==null||submitted;undo.disabled=!history.length||pointer!==null;}
function point(e){
  const r=canvas.getBoundingClientRect();
  return {x:(e.clientX-r.left)*width/r.width,y:(e.clientY-r.top)*height/r.height,
    pressure:e.pointerType==='pen'&&e.pressure?e.pressure:.62};
}
function mark(a,b){
  const dx=b.x-a.x,dy=b.y-a.y,distance=Math.hypot(dx,dy);
  const count=Math.max(1,Math.ceil(distance/.92));
  ctx.fillStyle=colours[palette][1];
  for(let i=1;i<=count;i++){
    const f=i/count,x=a.x+dx*f,y=a.y+dy*f;
    const radius=size*(.39+.68*(a.pressure+(b.pressure-a.pressure)*f));
    for(let j=0;j<Math.ceil(radius*3.4);j++){
      const angle=random()*Math.PI*2,r=Math.pow(random(),.85)*radius;
      ctx.globalAlpha=.13+random()*.48;
      ctx.fillRect(x+Math.cos(angle)*r,y+Math.sin(angle)*r,.48+random()*.85,.62+random()*1.07);
    }
  }
  ctx.globalAlpha=1;
}
canvas.addEventListener('pointerdown',e=>{
  if(pointer!==null||e.button!==0||submitted)return;
  e.preventDefault();
  pointer=e.pointerId;if(e.pointerType!=='gesture')canvas.setPointerCapture(pointer);
  history.push({image:ctx.getImageData(0,0,width,height),marked});
  if(history.length>13)history.shift();
  last=point(e);mark(last,last);marked=true;refresh();
});
canvas.addEventListener('pointermove',e=>{
  if(e.pointerId!==pointer)return;
  const events=e.getCoalescedEvents?.()??[];
  for(const sample of events.length?events:[e]){
    const current=point(sample);mark(last,current);last=current;
  }
});
for(const type of ['pointerup','lostpointercapture','pointercancel'])canvas.addEventListener(type,e=>{
  if(e.pointerId!==pointer)return;
  pointer=null;refresh();
});
undo.onclick=()=>{
  const step=history.pop();if(!step)return;
  ctx.putImageData(step.image,0,0);marked=step.marked;refresh();
};
submit.onclick=()=>{
  if(!marked||pointer!==null||submitted)return;
  submitted=true;refresh();
  try{sessionStorage.setItem('warm-house-submitted-drawing',canvas.toDataURL('image/png'));}catch{}
  document.querySelector('#feedback').textContent='画作已收好，沿着彩铅线条去海港。';
  if(parent===window)location.assign('../coloured-pencil/');
  else parent.postMessage({chapter:'board',type:'drawing-submitted'},location.origin);
};
