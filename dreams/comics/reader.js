const picker=document.querySelector('#comic-files'),reader=document.querySelector('.comic-reader');
const page=document.querySelector('#comic-page'),count=document.querySelector('#comic-count');
const previous=document.querySelector('#prev-page'),next=document.querySelector('#next-page');
let pages=[],index=0,turn;

function display(direction=0){
  const current=pages[index];if(!current)return;
  turn?.cancel();
  page.src=current.url;page.alt='漫画第 '+(index+1)+' 页';
  count.textContent=(index+1)+' / '+pages.length;
  previous.disabled=index===0;next.disabled=index===pages.length-1;
  if(direction&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
    turn=page.animate([{transform:'rotateY('+(-direction*34)+'deg)',opacity:.68},{transform:'rotateY(0deg)',opacity:1}],{duration:260,easing:'ease-out'});
  }
  if(pages.length===1||direction)parent.postMessage({chapter:'comics',type:'ready'},location.origin);
}
function change(direction){
  const selected=Math.min(pages.length-1,Math.max(0,index+direction));
  if(selected!==index){index=selected;display(direction);}
}
picker.addEventListener('change',()=>{
  const images=[...picker.files].filter(f=>['image/png','image/jpeg','image/webp','image/avif'].includes(f.type));
  if(!images.length)return;
  pages.forEach(({url})=>URL.revokeObjectURL(url));
  images.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN',{numeric:true}));
  pages=images.map(file=>({url:URL.createObjectURL(file)}));
  index=0;document.body.classList.add('reading-local');reader.hidden=false;display();
});
previous.onclick=()=>change(-1);next.onclick=()=>change(1);
addEventListener('keydown',e=>{
  if(reader.hidden)return;
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();change(e.key==='ArrowLeft'?-1:1);}
});
addEventListener('pagehide',()=>pages.forEach(({url})=>URL.revokeObjectURL(url)),{once:true});
