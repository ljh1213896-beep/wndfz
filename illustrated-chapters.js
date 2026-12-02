// Reuse the project's painted stills. All positions are in the original image's space.
const plates={tea:['memory-tea'],boots:['memory-rain'],comics:['memory-chair','memory-flight','memory-open-window']};
const instructions={
  tea:'轻轻划过杯口，拨开热气', boots:'踩一下泛着涟漪的水洼',
  comics:'拖动右边的纸角，翻到下一格',
};
export function illustratedChapter(dialog,id,leave,signal){
  if(!plates[id])return false;
  const surface=dialog.querySelector('canvas'),ctx=surface.getContext('2d');
  const backdrop=document.createElement('canvas'),backdropContext=backdrop.getContext('2d');
  const status=dialog.querySelector('section p');
  const images=plates[id].map(name=>{
    const img=new Image();img.src='./plates/'+name+'.webp';return img;
  });
  const pools=[[.23,.83],[.55,.75],[.80,.87]],ripples=[];
  let frame,t=0,last=0,origin=null,page=0,turn=0,turning=false,cleared=0,finished=false;
  let view, previous=null, smoke=1, backdropImage;
  function finish(line){
    finished=true;status.textContent=line;
    const timer=setTimeout(()=>leave(true),1300);
    signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
  }
  function puddle(){
    if(finished)return;
    const [x,y]=pools[cleared];
    ripples.push({x,y,t});
    cleared++;
    if(cleared===3)finish('三步走过雨后的院子，靴底沾着家的泥。');
    else status.textContent=instructions.boots+' · '+cleared+' / 3';
  }
  function blow(amount){
    smoke=Math.max(0,smoke-amount);
    if(smoke===0 && !finished)finish('热气散开，那杯茶还在等你。');
  }
  function point(e){const r=surface.getBoundingClientRect();return [(e.clientX-r.left-view.x)/view.w,(e.clientY-r.top-view.y)/view.h];}
  const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal});
  listen(surface,'pointerdown',e=>{
    if(!view || finished)return;
    const [x,y]=point(e);if(e.pointerType!=='gesture')surface.setPointerCapture(e.pointerId);
    if(id==='boots'){
      const target=pools[cleared];if(target && Math.hypot((x-target[0])/ .12,(y-target[1])/ .12)<1)puddle();
    }else if(id==='tea')previous=[x,y];
    else if(x>.37 && y>.04 && y<1){origin=x;turn=0;}
  });
  listen(surface,'pointermove',e=>{
    if(!view||finished)return;
    const [x,y]=point(e);
    if(id==='tea' && previous){
      if(x>.24 && x<.7 && y>.12 && y<.69)blow(Math.min(.09,Math.hypot(x-previous[0],y-previous[1]))*.55);
      previous=[x,y];
    }else if(origin!==null)turn=Math.min(.98,Math.max(0,(origin-x)*1.55));
  });
  listen(surface,'pointerup',()=>{if(origin!==null)turning=turn>.20;origin=previous=null;});
  listen(surface,'lostpointercapture',()=>{origin=previous=null;});
  listen(window,'keydown',e=>{
    if(finished || !view)return;
    if(id==='comics' && e.key==='ArrowRight'){e.preventDefault();turning=true;}
    if(id==='boots' && e.code==='Space' && !e.repeat){e.preventDefault();puddle();}
    if(id==='tea' && e.code==='Space'){e.preventDefault();blow(.09);}
  });
  function printPage(img,x,y,w,h){
    ctx.fillStyle='#f1dfb5';ctx.fillRect(x,y,w,h);
    ctx.filter='sepia(.66) saturate(.7) contrast(1.28)';
    ctx.drawImage(img,x+w*.037,y+h*.066,w*.926,h*.825);ctx.filter='none';
    ctx.strokeStyle='#5d4535';ctx.lineWidth=1;ctx.strokeRect(x+w*.037,y+h*.066,w*.926,h*.825);
    ctx.fillStyle='#715d46';ctx.font=Math.max(10,h*.032)+'px Georgia';ctx.textAlign='right';
    ctx.fillText('— '+(images.indexOf(img)+1)+' —',x+w*.95,y+h*.96);
  }
  status.textContent=instructions[id]+({tea:' · 也可按住空格',boots:' · 也可按空格',comics:' · 也可用右方向键'})[id];
  Promise.all(images.map(im=>im.decode())).then(()=>{
    if(signal.aborted)return;
    function paint(now){
      if(signal.aborted)return;
      const dt=Math.min(.06,(now-(last||now))/1000);last=now;t+=dt;
      const width=surface.clientWidth,height=surface.clientHeight,dpr=Math.min(devicePixelRatio,1.6);
      if(surface.width!==Math.round(width*dpr)||surface.height!==Math.round(height*dpr)){
        surface.width=Math.round(width*dpr);surface.height=Math.round(height*dpr);
      }
      ctx.setTransform(dpr,0,0,dpr,0,0);
      const img=images[page],ratio=img.naturalWidth/img.naturalHeight;
      const w=Math.min(width*(id==='comics'?.86:1),height*ratio*(id==='comics'?.79:1)),h=w/ratio,x=(width-w)/2,y=(height-h)/2;
      view={x,y,w,h};
      if (backdropImage!==img || backdrop.width!==surface.width || backdrop.height!==surface.height) {
        backdrop.width=surface.width;backdrop.height=surface.height;
        backdropContext.setTransform(dpr,0,0,dpr,0,0);
        backdropContext.fillStyle='#231f1c';backdropContext.fillRect(0,0,width,height);
        backdropContext.globalAlpha=.31;
        backdropContext.filter='blur(18px)';
        backdropContext.drawImage(img,-25,-25,width+50,height+50);
        backdropImage=img;
      }
      ctx.drawImage(backdrop,0,0,width,height);
      if(id==='comics'){
        if(turning)turn=Math.min(1,turn+dt*1.6);
        else if(origin===null)turn=Math.max(0,turn-dt*2.8);
        ctx.save();ctx.shadowColor='#0d0b0bd6';ctx.shadowBlur=24;ctx.shadowOffsetY=10;
        printPage(images[Math.min(2,page+1)],x,y,w,h);ctx.restore();
        const remaining=w*(1-turn);
        ctx.save();ctx.beginPath();ctx.rect(x,y,remaining,h);ctx.clip();printPage(img,x,y,w,h);ctx.restore();
        if(turn>.001 && turn<1){
          const flap=Math.min(w*.13,Math.sin(turn*Math.PI)*w*.22);
          const g=ctx.createLinearGradient(x+remaining-flap,0,x+remaining,0);
          g.addColorStop(0,'#66514022');g.addColorStop(.52,'#f3e4c4');g.addColorStop(1,'#b69b74');
          ctx.fillStyle=g;ctx.fillRect(x+remaining-flap,y,flap,h);
        }
        if(turn>=1){page++;turn=0;turning=false;if(page===2)finish('最后一格，窗里还亮着灯。');}
      }else{
        ctx.drawImage(img,x,y,w,h);
        ctx.save();ctx.translate(x,y);ctx.scale(w,h);
        if(id==='tea'){
          ctx.globalCompositeOperation='screen';
          for(let i=0;i<18;i++){
            const u=(t*.19+i/18)%1,dx=.454+Math.sin(u*6+t*.7+i)*(.009+u*.029),dy=.52-u*.35;
            const r=.018+u*.045,g=ctx.createRadialGradient(dx,dy,0,dx,dy,r);
            g.addColorStop(0,'rgba(255,241,210,'+(smoke*.21*Math.sin(Math.PI*u))+')');g.addColorStop(1,'rgba(255,241,210,0)');
            ctx.fillStyle=g;ctx.fillRect(dx-r,dy-r,r*2,r*2);
          }
        }else{
          const target=pools[cleared];
          const rings=target?[...ripples,{x:target[0],y:target[1],t:t-(t%1.7)}]:ripples;
          for(const p of rings){const age=t-p.t;if(age>2)continue;
            for(let i=0;i<3;i++){const r=age*.049+.013-i*.012;if(r<=0)continue;
              ctx.strokeStyle='rgba(255,228,171,'+Math.max(0,.90-age*.44)+')';ctx.lineWidth=.002;
              ctx.beginPath();ctx.ellipse(p.x,p.y,r,r*.42,0,0,Math.PI*2);ctx.stroke();}
          }
        }
        ctx.restore();
      }
      frame=requestAnimationFrame(paint);
    }
    frame=requestAnimationFrame(paint);
  }).catch(()=>{if(!signal.aborted)status.textContent='画面未加载，请返回房间后重试。';});
  signal.addEventListener('abort',()=>cancelAnimationFrame(frame),{once:true});
  return true;
}
