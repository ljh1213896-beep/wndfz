// Original three-colour panels drawn for the folding paper book.
const ink='#413b41',paper='#f2e4c6',red='#ad5146',jade='#628681',ochre='#cd9d62';
function comicSheet(page,cover=false){
 const c=document.createElement('canvas');c.width=640;c.height=840;
 const p=c.getContext('2d');p.fillStyle=paper;p.fillRect(0,0,640,840);
 let seed=14;function rnd(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
 function polygon(points,color){p.fillStyle=color;p.strokeStyle=ink;p.lineWidth=2;p.beginPath();points.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y));p.closePath();p.fill();p.stroke();}
 function crane(x,y,size){
  p.save();p.translate(x,y);p.scale(size,size);
  polygon([[0,0],[-71,-65],[-24,9],[12,17]],red);
  polygon([[0,0],[45,-78],[26,7],[12,17]],'#fdf0d4');
  polygon([[-28,8],[14,19],[45,-10],[64,-14],[49,-20],[31,-18],[12,0]],ochre);p.restore();
 }
 function panel(top,h,phase){
  p.save();p.translate(32,top);p.beginPath();p.rect(0,0,576,h);p.clip();
  p.fillStyle=phase===2?'#93a7a5':'#d9d3b0';p.fillRect(0,0,576,h);
  for(let i=0;i<8;i++){const x=i*91-20,y=h*(.37+rnd()*.18),w=72+rnd()*27;
   polygon([[x,y],[x+w,y-5],[x+w, h],[x,h]],i%2?ochre:'#e3d6af');
   polygon([[x-7,y],[x+12,y-28],[x+w-14,y-35],[x+w+7,y-8]],i%2?jade:'#816f63');
   for(let j=0;j<2;j++){p.fillStyle=ink;p.fillRect(x+12+j*29,y+14,17,24);p.fillStyle='#eaca89';p.fillRect(x+14+j*29,y+16,6,19);}
  }
  p.strokeStyle=ink;p.lineWidth=3;p.beginPath();p.moveTo(-4,4);p.quadraticCurveTo(240,h*.28,590,3);p.stroke();
  if(phase===0){p.fillStyle='#876c55';p.fillRect(0,h*.75,576,h*.25);crane(190,h*.71,.65);crane(341,h*.76,.9);}
  if(phase===1){crane(380,h*.32,.87);p.setLineDash([9,8]);p.beginPath();p.moveTo(35,h*.78);p.bezierCurveTo(160,h*.1,200,h*.99,323,h*.41);p.stroke();}
  if(phase===2){p.fillStyle='#574e46';p.fillRect(391,0,17,h);p.fillRect(0,h*.68,576,10);crane(268,h*.62,.75);}
  p.restore();p.lineWidth=4;p.strokeStyle=ink;p.strokeRect(32,top,576,h);
 }
 const names=['窗台上的纸','借一阵风','它认得家'];
 p.fillStyle=cover?red:ink;p.font='bold 47px SimSun,serif';p.fillText(cover?'纸鹤过街':names[page],36,77);
 panel(110,cover?490:255,page);if(!cover)panel(387,235,(page+1)%3);
 p.fillStyle=ink;p.font='25px SimSun,serif';p.fillText(['那天，我折了两只。','风把其中一只带走了。','晚饭前，它停在另一扇窗。'][page],40,692);
 for(let i=0;i<13000;i++){p.fillStyle=rnd()<.5?'#674d3920':'#fff6dd33';p.fillRect(rnd()*640,rnd()*840,1.3,1.3);}
 p.font='18px serif';p.fillText('纸上小人书   /   '+(page+1),40,796);return c;
}
const sheets=[0,1,2].map(i=>comicSheet(i));
window.inkInside=(e,left,right,insert)=>{
 for(const [leaf,index] of [[left,e.page],[right,(e.page+1)%3],[insert,(e.page+2)%3]]){
  const ctx=leaf.print.getContext('2d');ctx.drawImage(sheets[index],0,0,leaf.print.width,leaf.print.height);
 }
};
const empty=document.createElement('canvas');empty.width=empty.height=8;
const cards=sheets.map((_,i)=>({page:i,slug:'paper-crane-'+i,name:'纸鹤过街',finish:'三色小人书',w:640,h:840,paper:[241,224,194],paint:true,edge:.09,relief:1.2,tint:'print',message:['纸鹤过街'],insert:{size:[.88,.88]},src:{front:comicSheet(i,true).toDataURL(),fx:empty.toDataURL()}}));
let index=0;
const book=window.openFold(document.querySelector('canvas'),{cards,fonts:{hand:'serif'},autoplay:false,record:false,getPaused:()=>false,
 onIndex:i=>{index=i;},onOpen:opened=>{if(opened)parent.postMessage({chapter:'comics',type:'ready'},location.origin);},
 onReady:()=>{},onSide:()=>{},onProgress:()=>{},onFail:()=>{document.querySelector('p').textContent='画册加载失败，请返回重试。';}});
document.querySelector('#comic-next-book').onclick=()=>book.goTo((index+1)%3);
addEventListener('keydown',e=>{if(document.body.classList.contains('reading-local')||e.target.closest('button,label,input'))return;if(e.code==='Space'||e.key==='Enter'){e.preventDefault();book.toggleOpen();}if(e.key==='ArrowRight')book.go(1);if(e.key==='ArrowLeft')book.go(-1);});
