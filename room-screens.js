import * as T from 'three';

const screens = {
  rural: [[{node:208, television:true, center:[-4.45,1.112,-1.773], width:.363, height:.296, facing:1, power:.43}]],
  town: [[], [
    {node:935, center:[53.05,1.104,-.490], width:.265, height:.207, facing:1, power:.31},
    {node:200, television:true, material:'*66', center:[57.075,1.183,1.781], width:.344, height:.269, facing:-1, power:.41},
  ]],
};

const plants = [
  {node:3513, name:'组件#54', x:53.59, z:-1.06, base:.003},
];

export function alignRoomPlants(model) {
  const crowdedPlanter=model.nodes.get(1097);
  if(crowdedPlanter?.name==='组#21')crowdedPlanter.visible=false;
  const bounds = new T.Box3(), center = new T.Vector3();
  for (const placement of plants) {
    const node = model.nodes.get(placement.node);
    if (node?.name !== placement.name) continue;
    bounds.setFromObject(node).getCenter(center);
    const origin = node.getWorldPosition(new T.Vector3());
    const destination = origin.clone().add(new T.Vector3(
      placement.x-center.x, placement.base-bounds.min.y, placement.z-center.z
    ));
    node.parent.worldToLocal(destination);
    node.matrix.setPosition(destination);
    node.matrixWorldNeedsUpdate = true;
  }
  model.root.updateMatrixWorld(true);
}

// Fit the signal to the original glass depth at each vertex, including the curved CRT faces.
function glassGeometry(node, spec) {
  const geometry = new T.PlaneGeometry(1,1,16,12);
  const position = geometry.attributes.position;
  const cast = new T.Raycaster();
  const facing = new T.Vector3(spec.facing,0,0);
  const origin = new T.Vector3();
  const meshes = [];
  node.traverse(mesh => {
    if (mesh.isMesh && (!spec.material || mesh.material.name === spec.material)) meshes.push(mesh);
  });
  const [x,y,z] = spec.center;
  for (let i=0;i<position.count;i++) {
    const sy = y + position.getY(i)*spec.height;
    const sz = z - spec.facing*position.getX(i)*spec.width;
    origin.set(x+spec.facing*.14,sy,sz);
    cast.set(origin, facing.clone().negate());
    const hit = cast.intersectObjects(meshes,false)[0];
    position.setXYZ(i,(hit?.point.x ?? x)+spec.facing*.0018,sy,sz);
  }
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createRoomScreens({kind, model, scene, invalidate, reducedMotion}) {
  const frame = document.createElement('canvas');
  frame.width = 320;
  frame.height = 240;
  const ctx = frame.getContext('2d');
  const noise = document.createElement('canvas');
  noise.width = 160;
  noise.height = 120;
  const noiseCtx = noise.getContext('2d');
  const grain = noiseCtx.createImageData(noise.width,noise.height);
  const signal = new T.CanvasTexture(frame);
  signal.colorSpace = T.SRGBColorSpace;
  signal.anisotropy = 4;
  const chart = new Image();
  const movie = document.createElement('video');
  movie.muted = movie.loop = movie.playsInline = true;
  movie.crossOrigin = 'anonymous';
  movie.preload = 'none';
  const sample = './plates/crt-preview.webm';
  const movieFrame=document.createElement('canvas');
  movieFrame.width=320;
  movieFrame.height=240;
  const movieContext=movieFrame.getContext('2d');
  const film=new T.CanvasTexture(movieFrame);
  film.colorSpace=T.SRGBColorSpace;
  const lightProbe = document.createElement('canvas');
  lightProbe.width = 16;
  lightProbe.height = 12;
  const probeContext = lightProbe.getContext('2d', {willReadFrequently:true});
  const linear = Float32Array.from({length:256}, (_, i) => {
    const s = i / 255;
    return s <= .04045 ? s / 12.92 : Math.pow((s + .055) / 1.055, 2.4);
  });
  const white = new T.Color();
  const unreadable = new WeakSet();
  let current = [], lastFrame = -Infinity, imageReady = false;
  let television, completed;
  let channel = 0;
  let darkRoom = false;
  let night = false;
  const views = new Map();

  function readScreenLight(item, picture) {
    const {width, height} = lightProbe;
    if (!picture || unreadable.has(picture)) return;
    probeContext.clearRect(0,0,width,height);
    try {
      probeContext.drawImage(picture,0,0,width,height);
      const pixels = probeContext.getImageData(0,0,width,height).data;
      const half = width / 2;
      for (let side=0; side<2; side++) {
        let r=0, g=0, b=0;
        for (let y=0; y<height; y++) {
          for (let x=0; x<half; x++) {
            const offset = 4 * (y * width + x + side * half);
            r += linear[pixels[offset]];
            g += linear[pixels[offset+1]];
            b += linear[pixels[offset+2]];
          }
        }
        const sample = item.glows[side];
        const peak = Math.max(.001,r,g,b);
        sample.color.setRGB(r/peak,g/peak,b/peak).lerp(white,.16);
        sample.luma = (.2126*r+.7152*g+.0722*b) / (half*height);
      }
    } catch {
      unreadable.add(picture);
      lightProbe.width = width;
    }
  }

  function paint(ms) {
    const {width:w,height:h} = frame;
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(0,0,w,h,21);
    ctx.clip();
    ctx.fillStyle = '#181d26';
    ctx.fillRect(0,0,w,h);
    if (imageReady) {
      const roll = Math.floor(ms/155) % 53 === 12 && !reducedMotion;
      ctx.drawImage(chart, 0, 0, chart.naturalWidth, chart.naturalHeight, 0, 0, w, h);
      if (roll) {
        const row = Math.floor(ms*.17)%h;
        ctx.drawImage(chart,0,row/h*chart.naturalHeight,chart.naturalWidth,chart.naturalHeight*.05,-3,row,w+3,12);
      }
    }
    const data = grain.data;
    for (let i=0;i<data.length;i+=4) {
      const value = Math.random() < .48 ? 0 : 255;
      data[i] = data[i+1] = data[i+2] = value;
      data[i+3] = Math.random() * (reducedMotion ? 17 : 42);
    }
    noiseCtx.putImageData(grain,0,0);
    ctx.drawImage(noise,0,0,w,h);
    ctx.fillStyle = '#06152328';
    for (let y=1;y<h;y+=3) ctx.fillRect(0,y,w,1);
    const sweep = (ms*.034)%h;
    const band = ctx.createLinearGradient(0,sweep-12,0,sweep+15);
    band.addColorStop(0,'#ffffff00');
    band.addColorStop(.6,'#e6f6ff30');
    band.addColorStop(1,'#ffffff00');
    ctx.fillStyle = band;
    ctx.fillRect(0,sweep-12,w,27);
    ctx.restore();
    signal.needsUpdate = true;
  }

  if (screens[kind]?.some(view => view.length)) {
    chart.onload = () => { imageReady = true; paint(performance.now()); invalidate(); };
    chart.src = './plates/crt-test-signal.png';
    paint(0);
  }

  return {
    suppressLight(value) {
      darkRoom = value;
      lastFrame = -Infinity;
      if (darkRoom) for (const item of current) {
        for (const {light} of item.glows) light.intensity = 0;
      }
    },
    get channelLabel() { return ['切到录像','关电视','开电视'][channel]; },
    changeChannel(onComplete) {
      if (!television) return;
      channel=(channel+1)%3;
      completed=channel===1?onComplete:null;
      television.screen.visible=channel!==2;
      lastFrame = -Infinity;
      const material=television.screen.material;
      material.map=material.emissiveMap=channel===1?film:signal;
      if (channel===1) {
        movieContext.fillStyle='#151925';
        movieContext.fillRect(0,0,320,240);
        film.needsUpdate=true;
        movie.play().catch(()=>{
          if (completed!==onComplete) return;
          channel=0;
          material.map=material.emissiveMap=signal;
          completed=null;
          invalidate();
        });
      } else movie.pause();
      invalidate();
    },
    pause() { movie.pause(); },
    select(index, mediaSource = sample) {
      movie.pause();
      const source=new URL(mediaSource,location.href).href;
      if (movie.src!==source) movie.src=source;
      channel=0;
      completed=null;
      for (const item of current) item.group.visible = false;
      if (!views.has(index)) {
        const items = [];
        for (const spec of screens[kind]?.[index] ?? []) {
          const node = model.nodes.get(spec.node);
          if (!node) continue;
          const group = new T.Group();
          group.name = 'CRT signal';
          const screenMap=spec.television ? signal :
            new T.TextureLoader().load('./scene-assets/solar-loading-ui.webp',()=>{
              lastFrame = -Infinity;
              invalidate();
            });
          screenMap.colorSpace=T.SRGBColorSpace;
          const material = new T.MeshStandardMaterial({
            map: screenMap, color: '#a8bed0', roughness:.65, alphaTest:.5,
            emissiveMap: screenMap, emissive: '#e1f2ff', emissiveIntensity:.72,
          });
          const screen = new T.Mesh(glassGeometry(node,spec),material);
          group.add(screen);
          const glows = [-1,1].map(side => {
            const light = new T.SpotLight('#ffffff', 0, 1.45, .91, .86, 2);
            light.name = '屏幕反光';
            light.position.fromArray(spec.center);
            light.position.x += spec.facing*.092;
            light.position.z -= spec.facing*side*spec.width*.24;
            light.target.position.fromArray(spec.center);
            light.target.position.x += spec.facing*.48;
            light.target.position.y -= .21;
            light.target.position.z -= spec.facing*side*.23;
            group.add(light,light.target);
            return {light,color:new T.Color(),luma:0};
          });
          scene.add(group);
          items.push({group, glows, power:spec.power, screen, television:spec.television, sampledPicture:null});
        }
        views.set(index,items);
      }
      current = views.get(index);
      television=current.find(item=>item.television);
      if (television) {
        television.screen.visible=true;
        television.screen.material.map=television.screen.material.emissiveMap=signal;
      }
      for (const item of current) item.group.visible = true;
      lastFrame = -Infinity;
      return current.map(item => item.group);
    },
    update(ms, regularNight) {
      if (!current.length) return false;
      if (night===regularNight && lastFrame!==-Infinity) {
        if (!this.active || ms-lastFrame < (channel===1 ? 75 : reducedMotion ? 260 : 110)) return false;
      }
      night = regularNight;
      lastFrame = ms;
      if (television && channel===0) paint(ms);
      if (channel===1 && movie.readyState>=2) {
        movieContext.drawImage(movie,0,0,320,240);
        movieContext.fillStyle='#111b2930';
        for (let y=0;y<240;y+=4) movieContext.fillRect(0,y,320,1);
        film.needsUpdate=true;
        if (movie.currentTime>=1.35 && completed) {
          const seen=completed;
          completed=null;
          seen();
        }
      }
      for (const item of current) {
        const emitting = item.screen.visible && !darkRoom;
        const picture = item.screen.material.emissiveMap.image;
        if (emitting && picture && (item.television || item.sampledPicture!==picture)) {
          readScreenLight(item,picture);
          item.sampledPicture = picture;
        }
        for (const {light,color,luma} of item.glows) {
          const power = emitting ? item.power * 2.75 * Math.sqrt(luma) * (night ? 1 : .23) : 0;
          if (item.television) {
            light.color.lerp(color,.64);
            light.intensity = power > 0 ? T.MathUtils.lerp(light.intensity,power,.58) : 0;
          } else {
            light.color.copy(color);
            light.intensity = power;
          }
        }
      }
      return true;
    },
    get active() { return Boolean(television?.screen.visible); },
  };
}
