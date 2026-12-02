import * as T from 'three';
import {chapterIntro} from './chapter-lines.js?v=paper-chapters-1';
import {localChapter} from './local-chapters.js?v=ring-return-1';
import {illustratedChapter} from './illustrated-chapters.js?v=route-audit-2';
import {RGBELoader} from './vendor/RGBELoader.js';
import {marbleTray,flowerWindow} from './tabletop-chapters.js?v=tray-clearance-1';

let environment;
function reflectionMap(){
  environment??=new RGBELoader().loadAsync('./plates/venice-sunset.hdr').then(map=>{
    map.mapping=T.EquirectangularReflectionMapping;return map;
  }).catch(error=>{environment=null;throw error;});
  return environment;
}
const chapters={marble:marbleTray,flowers:flowerWindow};
export function createChildhoodGames(dialog){
  const message=dialog.querySelector('p'),controls=dialog.querySelector('footer');
  const back=dialog.querySelector('header button');
  let session,renderer,audio;
  function leave(completed=false){
    const current=session;if(!current)return;
    session=null;current.abort.abort();clearTimeout(current.timer);cancelAnimationFrame(current.frame);
    dialog.close();controls.replaceChildren();
    current.scene.clear();renderer?.renderLists.dispose();renderer?.dispose();renderer?.forceContextLoss();renderer=null;
    // A fresh canvas can create a context immediately even when the previous one is being released.
    const old=dialog.querySelector('canvas');old.replaceWith(old.cloneNode(false));
    current.onClose(completed);
  }
  back.onclick=()=>leave();dialog.oncancel=e=>{e.preventDefault();if(!back.hidden)leave();};
  return {get open(){return dialog.open;},async show(id,onClose,reveal){
    if(session)return;
    const surface=dialog.querySelector('canvas');
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.025,100);
    const current=session={scene,abort:new AbortController(),onClose};
    dialog.dataset.chapter=id;
    dialog.toggleAttribute('data-cursor-hidden',id==='crane');
    dialog.showModal();
    const intro=chapterIntro(dialog,id,current.abort.signal);
    surface.tabIndex=-1;
    surface.focus({preventScroll:true});
    const status=t=>{if(session===current)message.textContent=t;};
    status('正在打开回忆…');
    if(localChapter(dialog,id,leave,current.abort.signal,reveal,intro) || illustratedChapter(dialog,id,leave,current.abort.signal))return;
    try{
      renderer=new T.WebGLRenderer({canvas:surface,antialias:true,alpha:true});renderer.toneMapping=T.ACESFilmicToneMapping;renderer.setClearColor(0,0);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
      const fill=new T.HemisphereLight(0xffe5bb,0x657d83,1.7);scene.add(fill);const key=new T.DirectionalLight(0xffe3be,2.2);
      key.position.set(-3,5,4);scene.add(key);
      const ray=new T.Raycaster(),pointer=new T.Vector2();
      const map=await reflectionMap();
      if(session!==current)return;scene.environment=map;
      const game=await chapters[id]({scene,camera,canvas:surface,status,keyLight:key,fillLight:fill,signal:current.abort.signal,canvasActive:()=>session===current,
        mesh(geo,color,x,y,z){const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.49}));m.position.set(x,y,z);scene.add(m);return m;},
        button(label,press){const b=document.createElement('button');b.textContent=label;b.onclick=press;controls.append(b);},
        listen(el,type,fn){el.addEventListener(type,fn,{signal:current.abort.signal});},
        pick(e,items){const r=surface.getBoundingClientRect();pointer.set((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);
          ray.setFromCamera(pointer,camera);return ray.intersectObjects(items,false);},
        tone(note){audio??=new AudioContext();void audio.resume();const start=audio.currentTime;
          for(const [multiple,volume,decay] of [[1,.13,.82],[3,.031,.36]]){
            const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=440*2**((note-69)/12)*multiple;
            g.gain.setValueAtTime(volume,start);g.gain.exponentialRampToValueAtTime(.0001,start+decay);
            o.connect(g).connect(audio.destination);o.start(start);o.stop(start+decay);}
        },
        finish(label){if(session!==current || current.timer)return;status(label);current.timer=setTimeout(()=>leave(true),1400);}
      });
      if(session!==current)return;
      let last=performance.now(),width,height;
      function frame(now){
        if(session!==current)return;
        if(width!==surface.clientWidth||height!==surface.clientHeight){
          width=surface.clientWidth;height=surface.clientHeight;renderer.setSize(width,height,false);camera.aspect=width/height;
          camera.zoom=Math.min(1,camera.aspect*1.16);camera.updateProjectionMatrix();
        }
        const seconds=(now-last)/1000;last=now;
        game.step(Math.min(.35,seconds));
        renderer.render(scene,camera);current.frame=requestAnimationFrame(frame);
      }
      frame(last);
    }catch(error){console.error(error);status('这段回忆加载失败，可以返回房间重试。');}
  }};
}

