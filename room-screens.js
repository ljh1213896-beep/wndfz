import * as T from 'three';

const screens = {
  rural: [[{node:208, center:[-4.45,1.112,-1.773], width:.363, height:.296, facing:1, power:.43}]],
  town: [[], [
    {node:935, center:[53.05,1.104,-.490], width:.265, height:.207, facing:1, power:.31},
    {node:200, material:'*66', center:[57.075,1.183,1.781], width:.344, height:.269, facing:-1, power:.41},
  ]],
};

const plants = [
  {node:1097, name:'组#21', x:37.575, z:-1.012, base:.768},
  {node:3513, name:'组件#54', x:53.59, z:-1.06, base:.003},
];

export function alignRoomPlants(model) {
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
  let current = [], lastFrame = -Infinity, imageReady = false;
  const views = new Map();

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
    select(index) {
      for (const item of current) item.group.visible = false;
      if (!views.has(index)) {
        const items = [];
        for (const spec of screens[kind]?.[index] ?? []) {
          const node = model.nodes.get(spec.node);
          if (!node) continue;
          const group = new T.Group();
          group.name = 'CRT signal';
          const material = new T.MeshStandardMaterial({
            map: signal, color: '#a8bed0', roughness:.65, alphaTest:.5,
            emissiveMap: signal, emissive: '#e1f2ff', emissiveIntensity:.72,
          });
          const screen = new T.Mesh(glassGeometry(node,spec),material);
          group.add(screen);
          const glow = new T.SpotLight('#abcaff', spec.power, 1.05, 1.13, .78, 2);
          glow.position.fromArray(spec.center);
          glow.position.x += spec.facing*.095;
          glow.target.position.fromArray(spec.center);
          glow.target.position.x += spec.facing*.40;
          glow.target.position.y -= .20;
          group.add(glow,glow.target);
          scene.add(group);
          items.push({group, glow, power:spec.power});
        }
        views.set(index,items);
      }
      current = views.get(index);
      for (const item of current) item.group.visible = true;
      lastFrame = -Infinity;
      return current.map(item => item.group);
    },
    update(ms) {
      if (!current.length || ms-lastFrame < (reducedMotion ? 260 : 110)) return false;
      lastFrame = ms;
      paint(ms);
      const pulse = 1+.09*Math.sin(ms*.011) + (reducedMotion ? 0 : .055*Math.sin(ms*.037));
      for (const item of current) item.glow.intensity = item.power*pulse;
      return true;
    },
    get active() { return current.length > 0; },
  };
}
