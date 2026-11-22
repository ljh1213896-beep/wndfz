import * as T from 'three';
import {musicBox} from './memory-models.js';

const clamp = value => Math.max(0, Math.min(1, value));
function ease(value) {
  const t = clamp(value);
  return t*t*(3-2*t);
}

function loadImage(src) {
  const image = new Image();
  image.src = src;
  return image.decode().then(() => image);
}

function cloudStamp() {
  const stamp = document.createElement('canvas');
  stamp.width = 380;
  stamp.height = 210;
  const ctx = stamp.getContext('2d');
  for (const [x, y, radius, alpha] of [[96,111,90,.63],[175,120,112,.72],[238,88,86,.78],[300,123,75,.58]]) {
    const mist = ctx.createRadialGradient(x,y,0,x,y,radius);
    mist.addColorStop(0,`rgba(255,252,227,${alpha})`);
    mist.addColorStop(.46,`rgba(255,252,230,${alpha*.57})`);
    mist.addColorStop(1,'rgba(255,255,245,0)');
    ctx.fillStyle = mist;
    ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
  }
  return stamp;
}

function paintBox(ctx, x, y, size, t) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/160,size/160);
  ctx.rotate(-.10);
  const shape = (points, fill, outline = '#503b2e', width = 1.5) => {
    ctx.beginPath();
    points.forEach(([px,py],i) => i ? ctx.lineTo(px,py) : ctx.moveTo(px,py));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) { ctx.strokeStyle = outline; ctx.lineWidth = width; ctx.stroke(); }
  };
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#34482247';
  ctx.beginPath();
  ctx.ellipse(6,33,77,27,.14,0,Math.PI*2);
  ctx.fill();
  shape([[-62,-15],[-49,-70],[47,-64],[61,-12]],'#ac7451');
  shape([[-53,-20],[-43,-61],[41,-55],[49,-18]],'#d5a573','#825a3d');
  shape([[-43,-42],[-8,-48],[30,-43],[39,-29],[-24,-28]],'#e4b982',null);
  shape([[-65,9],[-59,-18],[54,-16],[69,12]],'#dda87a');
  shape([[-54,5],[-49,-13],[47,-12],[57,7]],'#65513e');
  shape([[-64,8],[69,10],[61,39],[-58,38]],'#ac7750');
  shape([[-59,13],[62,15],[56,34],[-54,33]],'#c9905e','#936641',.7);
  shape([[-26,3],[-21,-8],[33,-7],[29,4]],'#e1b978','#776142',.8);
  for(let i=0;i<12;i++){
    const x = -20+i*4.25, y = -5 + Math.sin(i*2+t*7)*1.3;
    shape([[x,y],[x+2,y],[x+1,2],[x-1,2]],'#fff0ba',null);
  }
  ctx.strokeStyle = '#f3ca8a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(68,20);
  ctx.lineTo(79,20);
  ctx.lineTo(84,15+3*Math.sin(t*6));
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(88,15+3*Math.sin(t*6),5,3,.12,0,Math.PI*2);
  ctx.fillStyle = '#8e5d42';
  ctx.fill();
  ctx.strokeStyle = '#dba571a0';
  ctx.lineWidth = .75;
  for(let i=0;i<5;i++){
    ctx.beginPath();
    ctx.moveTo(-52+i*5,17+i*3);
    ctx.quadraticCurveTo(1,13+i*3,52-i*5,19+i*3);
    ctx.stroke();
  }
  shape([[-7,16],[6,16],[7,22],[-6,22]],'#eccc8d','#855c3d',.7);
  ctx.restore();
}

function renderEndingBox(image) {
  const renderer = new T.WebGLRenderer({alpha: true, antialias: true});
  renderer.setSize(640, 560, false);
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.24;

  const wood = new T.Texture(image);
  wood.colorSpace = T.SRGBColorSpace;
  wood.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  wood.needsUpdate = true;
  const {group, lid} = musicBox(wood);
  lid.rotation.x = -1.48;
  const scene = new T.Scene();
  scene.add(group, new T.HemisphereLight('#fff2ce', '#735346', 2.2));
  const key = new T.DirectionalLight('#ffe4ad', 2.65);
  key.position.set(-.5,.85,.75);
  const rim = new T.DirectionalLight('#ffcc86', 1.6);
  rim.position.set(.6,.5,-.45);
  scene.add(key,rim);

  const camera = new T.PerspectiveCamera(31, 640/560, .01, 4);
  camera.position.set(.28,.245,.43);
  camera.lookAt(.011,.094,0);
  renderer.render(scene,camera);

  // Preserve the transparent render while releasing the temporary WebGL resources.
  const plate = document.createElement('canvas');
  plate.width = 640;
  plate.height = 560;
  plate.getContext('2d').drawImage(renderer.domElement,0,0);
  wood.dispose();
  renderer.dispose();
  return plate;
}

function sampleEndingBox(plate) {
  const {width,height} = plate;
  const rgba = plate.getContext('2d').getImageData(0,0,width,height).data;
  const colors = new Map();
  for (let y=0;y<height;y+=4) {
    for (let x=0;x<width;x+=4) {
      const seed = ((Math.imul(x+31,1597334677) ^ Math.imul(y+71,3812015801)) >>> 0)/4294967296;
      const px = x+Math.floor(seed*4);
      const py = y+Math.floor((seed*31%1)*4);
      const i = (py*width+px)*4;
      if (rgba[i+3] < 140) continue;
      const channel = value => (value & 224)+15;
      const color = `rgb(${channel(rgba[i])},${channel(rgba[i+1])},${channel(rgba[i+2])})`;
      if (!colors.has(color)) colors.set(color, []);
      colors.get(color).push({x:px/width, y:py/height, seed});
    }
  }
  return colors;
}

function paintEndingParticles(ctx, colors, x, y, width, height, age, progress, reducedMotion) {
  const amplitude = reducedMotion ? .018 : .086;
  for (const [color, grains] of colors) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (const grain of grains) {
      const wave = grain.x*12+grain.y*9-age*1.55;
      const lift = ease((progress-(1-grain.y)*.28-grain.seed*.36)/.46);
      const flow = lift*amplitude;
      const px = x+width*(grain.x+flow*(.30+Math.sin(wave)*.75)+(grain.seed-.5)*flow*.7);
      const py = y+height*(grain.y-flow*(.68+.45*Math.cos(wave*.74+grain.x*4)));
      const radius = Math.max(.64,width*(.0028+grain.seed*.0018));
      ctx.moveTo(px+radius,py);
      ctx.arc(px,py,radius,0,Math.PI*2);
    }
    ctx.fill();
  }
}

function paintNotes(ctx, box, t, strength, reducedMotion) {
  const {x,y,size} = box;
  ctx.save();
  ctx.lineCap = 'round';
  for(let i=0;i<4;i++){
    const age = (t-i*.49)%2.24;
    if(age <= 0) continue;
    const fade = ease(age/.19)*(1-ease((age-1.1)/1.14));
    const px = x+size*(.03+Math.sin(age*2.5+i*.85)*age*.15);
    const py = y-size*(.16+age*(reducedMotion ? .31 : .56));
    const r = size*(.032+age*.006);
    ctx.save();
    ctx.translate(px,py);
    ctx.rotate(-.24+Math.sin(age*2+i)*.16);
    ctx.globalAlpha = strength*fade;
    ctx.strokeStyle = ctx.fillStyle = i%2 ? '#f6df9d' : '#fff4cd';
    ctx.shadowBlur = size*.06;
    ctx.shadowColor = '#5b663c';
    ctx.lineWidth = Math.max(1.2,r*.30);
    ctx.beginPath();
    ctx.ellipse(-r*.24,0,r*.68,r*.42,-.31,0,Math.PI*2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r*.28,0);
    ctx.lineTo(r*.28,-r*2.7);
    ctx.quadraticCurveTo(r*.53,-r*2.4,r*1.24,-r*1.94);
    ctx.stroke();
    ctx.shadowBlur = 0;
    for(let j=0;j<8;j++){
      const trail = (j+1)/8;
      ctx.globalAlpha = strength*fade*(1-trail)*.71;
      ctx.fillRect(Math.sin(i+j*3.2+age)*r*trail,r*(1+trail*4),r*.26,r*.26);
    }
    ctx.restore();
  }
  ctx.restore();
}

export function createMusicMemory({reducedMotion, onClose}) {
  const dialog = document.querySelector('#music-memory');
  const canvas = document.querySelector('#memory-canvas');
  const ctx = canvas.getContext('2d');
  const header = dialog.querySelector('.memory-header');
  const player = document.querySelector('#music-player');
  const playerHome = player.parentElement;
  const closeButton = document.querySelector('#close-memory');
  const replay = document.querySelector('#replay-memory');
  let viewed = false;
  const verse = dialog.querySelector('.memory-verse');
  const loading = document.querySelector('#memory-loading');
  const art = document.createElement('canvas');
  const artCtx = art.getContext('2d', {willReadFrequently: true});
  const clouds = cloudStamp();
  const dissolveAt = 2;
  const poemAt = reducedMotion ? 3.6 : 5.3;
  let meadow, box, endingModel, endingGrains, endingModelRequested = false, frame = 0, start, reveal = false, palette = new Map(), restoreFocus;
  const assets = loadImage('./plates/childhood-meadow.png')
    .then(image => { meadow = image; return true; }, () => false);

  function prepareEndingModel() {
    if (endingModelRequested) return;
    endingModelRequested = true;
    loadImage('./plates/oak-patina.jpg')
      .then(image => { endingModel = renderEndingBox(image); })
      .catch(error => {
        console.warn('Music box render unavailable', error);
        endingModel = document.createElement('canvas');
        endingModel.width = 640;
        endingModel.height = 560;
        paintBox(endingModel.getContext('2d'), 320, 287, 410, 0);
      })
      .then(() => { endingGrains = sampleEndingBox(endingModel); });
  }

  function prepareArt() {
    if (!meadow) return;
    const scale = Math.min(1.35, 1340 / canvas.clientWidth);
    const w = Math.max(1, Math.round(canvas.clientWidth * scale));
    const h = Math.max(1, Math.round(canvas.clientHeight * scale));
    canvas.width = art.width = w;
    canvas.height = art.height = h;
    const crop = Math.max(w / meadow.width, h / meadow.height) * 1.045;
    const iw = meadow.width*crop, ih = meadow.height*crop;
    artCtx.drawImage(meadow, (w-iw)/2, (h-ih)*.53, iw, ih);
    box = {x:w*(w>h ? .67 : .73), y:h*(w>h ? .70 : .66), size:Math.min(w*.24,h*.29)};
    paintBox(artCtx,box.x,box.y,box.size,0);

    const pixels = artCtx.getImageData(0,0,w,h).data;
    palette = new Map();
    const stride = Math.max(4, Math.sqrt(w*h / 25000));
    let seed = 58031;
    function random() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed/4294967296;
    }
    for (let y = 0; y < h; y += stride) {
      for (let x = 0; x < w; x += stride) {
        const px = Math.min(w-1, Math.floor(x + random()*stride));
        const py = Math.min(h-1, Math.floor(y + random()*stride));
        const i = (py*w + px)*4;
        const color = [pixels[i],pixels[i+1],pixels[i+2]].map(v => Math.min(255, (v & 224)+15));
        const key = `rgb(${color.join(',')})`;
        if (!palette.has(key)) palette.set(key, []);
        const phase = random()*Math.PI*2;
        const delay = .43*px/w + .22*py/h + .15*random();
        palette.get(key).push({x:px, y:py, phase, delay, size:stride*(.29+.24*random())});
      }
    }
  }

  function paint(ms) {
    if (!dialog.open) return;
    start ??= ms;
    const t = (ms-start)/1000;
    const {width:w, height:h} = canvas;
    const mix = ease((t-dissolveAt)/(reducedMotion ? 1.2 : 2.75));
    ctx.fillStyle = '#283b25';
    ctx.fillRect(0,0,w,h);
    ctx.globalAlpha = 1-mix*.97;
    const zoom = reducedMotion ? 1 : 1+.038*ease(t/2.8);
    const pan = reducedMotion ? 0 : w*.017*ease(t/2.8);
    const bw = meadow.width*Math.max(w/meadow.width,h/meadow.height)*1.045*zoom;
    const bh = bw*meadow.height/meadow.width;
    ctx.drawImage(meadow,(w-bw)/2+pan,(h-bh)*.53,bw,bh);
    const movingBox = {...box, x:box.x+pan, y:box.y-(reducedMotion ? 0 : Math.sin(t*2.15)*box.size*.011)};
    paintBox(ctx,movingBox.x,movingBox.y,movingBox.size,t);
    ctx.globalAlpha = (1-mix*.82)*.82;
    const travel = reducedMotion ? 6 : Math.min(w,h)*.31;
    for (const [x,y,size,direction] of [[-.21,.54,.67,1],[.73,-.07,.55,-1],[.61,.71,.61,-1],[.08,-.11,.41,1]]) {
      const width = Math.max(w,h)*size;
      const dx = direction*travel*(.64*Math.sin(t*.34) + .34*Math.sin(t*.14));
      const dy = travel*.22*Math.sin(t*.22+x*4);
      ctx.drawImage(clouds,x*w+dx,y*h+dy,width,width*.55);
    }
    if (mix > 0) {
      ctx.globalAlpha = ease(mix*2)*.96;
      const distance = Math.min(w,h)*(reducedMotion ? .014 : .105);
      for (const [color, points] of palette) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (const p of points) {
          const depart = ease((mix-p.delay)/.45);
          const wave = t*.72 + p.y/h*9 + Math.sin(p.x/w*12-p.y/h*5)*2.3;
          const eddy = Math.sin(p.x/w*13 + t*.45 + Math.cos(wave)*1.8);
          const x = p.x + distance*depart*(.34+Math.sin(wave)*.57) + Math.sin(t*1.45+p.phase)*depart;
          const y = p.y - distance*depart*(.31+eddy*.48) + Math.cos(t*1.18+p.phase)*depart;
          const radius = p.size*(.38+.12*depart);
          ctx.moveTo(x+radius,y);
          ctx.arc(x,y,radius,0,Math.PI*2);
        }
        ctx.fill();
      }
    }
    const keepsake = ease((t-poemAt+.24)/1.3);
    if (keepsake > 0) {
      const narrow = w/h < .88;
      const ending = {x:w*(narrow ? .68 : .75),y:h*(narrow ? .36 : .51),size:Math.min(w*.37,h*.40)};
      ctx.globalAlpha = keepsake;
      if (endingModel) {
        const width = ending.size*1.38;
        const height = width*endingModel.height/endingModel.width;
        const x = ending.x-width*.5, y = ending.y-height*.51;
        const age = t-poemAt;
        const progress = ease((age-(reducedMotion ? 1.35 : 2.25))/(reducedMotion ? 1.4 : 2.9));
        ctx.globalAlpha = keepsake*(1-progress);
        ctx.drawImage(endingModel,x,y,width,height);
        if (endingGrains && progress > 0) {
          ctx.globalAlpha = keepsake*ease(progress*1.65);
          paintEndingParticles(ctx,endingGrains,x,y,width,height,age,progress,reducedMotion);
        }
      } else {
        paintBox(ctx,ending.x,ending.y,ending.size,t);
      }
      paintNotes(ctx,ending,t,keepsake*.66,reducedMotion);
    }
    ctx.globalAlpha = 1;
    paintNotes(ctx,movingBox,t,(1-keepsake)*(1-mix*.54),reducedMotion);
    if (!reveal && t >= poemAt) {
      reveal = true;
      viewed = true;
      closeButton.textContent = '收下回忆 · 返回房间';
      verse.hidden = false;
      replay.parentElement.hidden = false;
      dialog.classList.add('memory-ending');
    }
    if (t < poemAt+9 || !reducedMotion) frame = requestAnimationFrame(paint);
  }

  async function restart() {
    cancelAnimationFrame(frame);
    start = undefined;
    reveal = false;
    verse.hidden = replay.parentElement.hidden = true;
    dialog.classList.remove('memory-ending');
    loading.hidden = !!meadow;
    if (!(await assets)) {
      loading.textContent = '这段回忆暂时无法打开。';
      return;
    }
    if (!dialog.open) return;
    loading.hidden = true;
    prepareArt();
    frame = requestAnimationFrame(paint);
  }

  closeButton.addEventListener('click', () => dialog.close());
  replay.addEventListener('click', () => {
    closeButton.focus({preventScroll:true});
    restart();
  });
  dialog.addEventListener('close', () => {
    cancelAnimationFrame(frame);
    playerHome.append(player);
    if (restoreFocus?.isConnected) restoreFocus.focus({preventScroll:true});
    else document.querySelector('#toggle-music').focus({preventScroll:true});
    onClose(viewed);
  });
  window.addEventListener('resize', () => {
    if (dialog.open && meadow) {
      prepareArt();
      if (reducedMotion && reveal) {
        cancelAnimationFrame(frame);
        paint(performance.now());
      }
    }
  });

  return {
    get open() { return dialog.open; },
    show() {
      if (dialog.open) return;
      viewed = false;
      closeButton.textContent = '回到房间';
      restoreFocus = document.activeElement;
      header.append(player);
      dialog.showModal();
      prepareEndingModel();
      restart();
    },
  };
}
