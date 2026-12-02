import {chapterIntro} from './chapter-lines.js?v=ring-return-1';

const originals = {
  fan: {url:'./dreams/painted-valley/',label:'到屋檐下拾起纸风车'},
  music: {url:'./dreams/song-forest/',label:'歌之森林'},
  computer: {url:'./dreams/solar/',label:'在小星球上走走，登上飞船出发',done:'回到电脑桌前'},
  board: {url:'./dreams/drawing-board/',label:'画出你心中的温暖的房子',done:'收起画笔'},
  crane: {url:'./dreams/crane/',label:'纸鹤飞越云海，降落在屋前'},
  flowers: {url:'./dreams/flowers/',label:'拖动视线，看一阵风经过红花',done:'回到窗台'},
  comics: {url:'./dreams/comics/',label:'翻开封面，看看纸鹤飞去了哪里',done:'合上漫画书'},
  dream: {url:'./dreams/dream/',label:'移动鼠标转头 · W 或 ↑ 跟着金色蝴蝶 · 触屏按住前行'},
  paper: {url:'./papertrails/story.html?hint=0&mute=1&v=native-seasons-1',label:'沿折痕穿过四季，走进亮灯的房子'},
  nightlight: {url:'./firefly-jar/house.html?webgl&autostart&house-story', label:'走近萤火，捉进玻璃罐'},
  toy: {url:'./threejs/water-ring-toss-game/story.html', goal:2, label:'按左右气泵或 Q / E，让彩环从针尖落下'},
};

export function localChapter(dialog,id,end,signal,reveal,intro) {
  const config=originals[id];
  if (!config) return false;
  const frame=document.createElement('iframe');
  const message=dialog.querySelector('section p');
  const exit=dialog.querySelector('header button');
  const controls=dialog.querySelector('footer');
  const button=document.createElement('button');
  let progress=0, ready=false, poll, boardSubmitted=false;
  const timers=[];
  const later=(fn,ms)=>timers.push(setTimeout(fn,ms));
  const veil=document.createElement('div');
  veil.className='sleep-caption';
  function caption(line){veil.textContent=line;veil.classList.add('visible');}
  let introFinished=false,waking=false,returning=false;
  if(id==='dream'){
    dialog.append(veil);
    intro.then(()=>{
      if(signal.aborted)return;
      introFinished=true;
      if(ready)startDream();
    });
  }
  function startDream(){
    frame.contentWindow.postMessage('start-dream',location.origin);
  }
  function releaseHint(){
    if (!ready || (id!=='computer' && id!=='board')) return;
    message.textContent=frame.contentDocument?.pointerLockElement
      ? '按 Esc 松开鼠标，即可回房间。'
      : id==='computer' ? '可以继续探索，或回到电脑桌前。' : '可以继续散步，或收起画笔。';
  }
  function enter(){
    ready=true;
    if(id==='dream'){if(introFinished)startDream();}
    else {
      message.hidden=false;
      if (config.done) button.hidden=false;
      releaseHint();
    }
  }
  function wake(data){
    if(waking)return;
    if(!introFinished)return;
    waking=true;caption(data.line);
    if(data.sound){
      const ctx=new AudioContext(),osc=ctx.createOscillator(),amp=ctx.createGain();
      osc.frequency.value=data.sound==='alarm' ? 820 : 162;osc.connect(amp).connect(ctx.destination);
      amp.gain.value=0;
      for(const t of data.sound==='alarm' ? [0,.19,.65,.84] : [0,.26,.53]){
        amp.gain.setTargetAtTime(.045,ctx.currentTime+t,.008);
        amp.gain.setTargetAtTime(0,ctx.currentTime+t+.08,.012);
      }
      osc.start();osc.stop(ctx.currentTime+1.1);osc.onended=()=>ctx.close();
    }
    later(()=>end(true),3300);
  }
  frame.className='local-chapter';
  frame.title=config.label;
  frame.src=config.url;
  if (config.done) {
    button.textContent=config.done;
    button.hidden=true;
    button.onclick=()=>{if(ready)end(true);};
    controls.append(button);
  }
  function returnAfterCaption() {
    if(returning || signal.aborted)return;
    returning=true;
    exit.hidden=true;
    void intro.then(()=>chapterIntro(dialog,id+'-return',signal,{fade:false})).then(()=>{
      if(!signal.aborted)end(true);
    });
  }
  function update(n) {
    if (!Number.isInteger(n) || n<progress || returning) return;
    progress=Math.min(config.goal,n);
    message.textContent=config.label+' · '+progress+' / '+config.goal;
    if(progress===config.goal)returnAfterCaption();
  }
  async function showCeiling(){
    if(dialog.classList.contains('ceiling-blend'))return;
    dialog.classList.add('ceiling-blend');
    const duration=matchMedia('(prefers-reduced-motion: reduce)').matches ? 2000 : 4600;
    reveal?.();
    const fades = [frame, dialog.querySelector('header'), dialog.querySelector('section')].map(element =>
      element.animate([{opacity:1},{opacity:0}],{duration,easing:'ease-in-out',fill:'forwards'}));
    signal.addEventListener('abort',()=>fades.forEach(fade=>fade.cancel()),{once:true});
    await Promise.allSettled(fades.map(fade=>fade.finished));
    if(!signal.aborted)end(true);
  }
  window.addEventListener('message',event=>{
    if(event.origin!==location.origin || event.source!==frame.contentWindow || event.data?.chapter!==id)return;
    const foundCrown=id==='music'&&event.data.type==='crown';
    const foundWindmill=id==='fan'&&event.data.type==='windmill';
    const walkedHome=id==='paper'&&event.data.type==='home';
    if(id==='board'&&event.data.type==='drawing-submitted'&&!boardSubmitted){
      boardSubmitted=true;
      frame.title='彩铅海港小镇';
      message.textContent='沿着彩铅线条，去海港散步';
      frame.src='./dreams/coloured-pencil/';
      return;
    }
    if(id==='crane'&&event.data.type==='flight-ready'){
      intro.then(()=>{if(!signal.aborted)frame.contentWindow.postMessage('start-flight',location.origin);});
      return;
    }
    if(id==='crane'&&event.data.type==='landed'&&!returning){
      returning=true;
      end(true);
      return;
    }
    if(foundCrown||foundWindmill||walkedHome){
      returnAfterCaption();
    } else if(id==='nightlight' && event.data.type==='ending')exit.hidden=true;
    else if(id==='nightlight' && event.data.type==='ceiling')showCeiling();
    else if(event.data.type==='ready')enter();
    else if(id==='dream' && event.data.type==='wake')wake(event.data);
    else if(config.goal)update(event.data.progress);
  },{signal});

  frame.addEventListener('load',()=>{
    const child=frame.contentDocument;
    if (!child || child.title.includes('Error response')) {message.textContent='场景文件未加载，请返回后重试。';return;}
    child.addEventListener('pointerlockchange',releaseHint,{signal});
    child.addEventListener('keydown',e=>{
      if(returning || e.key!=='Escape' || e.repeat || child.pointerLockElement || ['nightlight','computer'].includes(id))return;
      e.preventDefault();
      if(id==='crane')end(false);
      else exit.click();
    },{signal,capture:true});
    if(id==='computer'||id==='board'&&boardSubmitted){
      clearInterval(poll);
      let start;
      poll=setInterval(()=>{
        const lab=frame.contentWindow.lab;
        if(!lab?.ready)return;
        const feet=(lab.walker||lab.player).feet;
        start??=feet.clone();
        if(feet.distanceTo(start)>1.4){clearInterval(poll);enter();}
      },250);
    }
    frame.focus();
  },{signal});
  signal.addEventListener('abort',()=>{message.hidden=false;exit.hidden=false;clearInterval(poll);timers.forEach(clearTimeout);veil.remove();dialog.classList.remove("ceiling-blend");frame.remove();},{once:true});
  if(config.goal)update(0);else message.textContent=config.label;
  if(id==='crane')exit.hidden=true;
  if(['crane','paper','nightlight','board','music','fan'].includes(id))message.hidden=true;
  dialog.prepend(frame);
  return true;
}
