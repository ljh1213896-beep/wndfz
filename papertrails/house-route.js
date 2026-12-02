// Papertrails supplies the lighting, weather, movement, and terrain.
const chapters = [
  {name:'东 · 春晴', clue:'跟上白色路标，走进花瓣飘落的小路。', biome:'blossom', fold:0},
  {name:'南 · 夏晴', clue:'顺着路标往前走，穿过有阳光的田野。', biome:'heartland', fold:1},
  {name:'南 · 夏雨', clue:'雨落进林子，继续跟着前方的路标。', biome:'pinewood', fold:1},
  {name:'西 · 秋晴', clue:'雨停了，沿落叶继续往前。', biome:'heartland', grade:'pinewood', fold:2},
  {name:'北 · 冬雪', clue:'穿过落雪的小路，屋子就在前面。', biome:'snow', fold:3},
  {name:'到家', clue:'走进前方亮着灯的屋门。', biome:'heartland', fold:-1},
];

function findPath(world, start) {
  const step = .6;
  const queue = [{i:0,j:0,x:start.x,z:start.z,distance:0,from:null}];
  const visited = new Set(['0/0']);
  let destination = queue[0], best = -Infinity;
  for (const point of queue) {
    const clearance = world.clearance(point.x,point.z);
    if (point.distance >= 9 && clearance > .37) {
      const score = 30 - Math.abs(point.distance-22)*1.8 + Math.min(clearance,1.4)*3 - point.j*.12;
      if (score > best) { best = score; destination = point; }
    }
    if (point.distance > 26) continue;
    for (const [di,dj] of [[0,-1],[1,0],[-1,0],[0,1]]) {
      const i = point.i+di, j = point.j+dj, key = i+'/'+j;
      if (Math.abs(i)>26 || Math.abs(j)>26 || visited.has(key)) continue;
      const x = start.x+i*step, z = start.z+j*step;
      if (world.clearance(x,z)<.19 || world.clearance((x+point.x)*.5,(z+point.z)*.5)<.18) continue;
      visited.add(key);
      queue.push({i,j,x,z,from:point,distance:point.distance+step});
    }
  }
  if (destination.distance < 9) destination = queue.at(-1);
  const path = [];
  for (let point = destination; point; point = point.from) path.push(point);
  return path.reverse();
}

function makeHouse(T, scene, world, end) {
  const house = new T.Group();
  const approach = end.from || {x:end.x,z:end.z+1};
  house.position.set(end.x,world.heightAt(end.x,end.z)+.017,end.z);
  house.rotation.y = Math.atan2(approach.x-end.x,approach.z-end.z);
  house.scale.setScalar(.88);
  house.visible = false;
  scene.add(house);

  const sheet = document.createElement('canvas');
  sheet.width = sheet.height = 128;
  const ink = sheet.getContext('2d');
  ink.fillStyle = '#f5ead2';
  ink.fillRect(0,0,128,128);
  let seed = 112;
  const random = () => (seed=(Math.imul(seed,1664525)+0x3c6ef35f)>>>0)/4294967296;
  for (let i=0;i<6800;i++) {
    ink.fillStyle = i%3===0 ? '#5d462915' : '#fffdf49b';
    ink.fillRect(random()*128,random()*128,.3+random()*2.1,.3+random()*.7);
  }
  const paper = new T.CanvasTexture(sheet);
  paper.colorSpace = T.SRGBColorSpace;
  function panel(sx,sy,sz,x,y,z,color) {
    const mesh = new T.Mesh(new T.BoxGeometry(sx,sy,sz),new T.MeshStandardMaterial({color,map:paper,roughness:.94}));
    mesh.position.set(x,y,z);
    house.add(mesh);
    return mesh;
  }
  panel(1.69,.055,1.45,0,.023,0,'#ecd3a6');
  panel(1.68,1.31,.048,0,.65,-.68,'#d6ac7c');
  for (const side of [-1,1]) {
    panel(.052,1.31,1.38,side*.82,.65,0,'#e7c79a');
    panel(.54,1.31,.055,side*.568,.65,.68,'#eacbac');
    panel(1.1,.056,1.62,side*.465,1.52,0,'#ab5542').rotation.z = -side*.44;
    panel(.048,1.04,.07,side*.28,.53,.717,'#9a6446');
    const window = panel(.29,.38,.021,side*.537,.77,.715,'#ffbb64');
    window.material.emissive.set('#ffbc66');
    window.material.emissiveIntensity = .78;
    panel(.025,.38,.03,side*.537,.77,.731,'#8d694e');
    panel(.29,.025,.03,side*.537,.77,.731,'#8d694e');
  }
  panel(1.08,.29,.06,0,1.18,.68,'#eacbac');
  const gable = new T.Shape();
  gable.moveTo(-.782,1.305);
  gable.lineTo(.782,1.305);
  gable.lineTo(0,1.7);
  gable.closePath();
  for (const z of [-.681,.683]) {
    const mesh = new T.Mesh(new T.ShapeGeometry(gable),new T.MeshStandardMaterial({
      color:'#d7b283',map:paper,side:T.DoubleSide,roughness:.94,
    }));
    mesh.position.z = z;
    house.add(mesh);
  }
  panel(.67,.041,.32,0,.029,.785,'#b08b65');
  const light = new T.PointLight('#ffc17d',1.5,3.1,1.8);
  light.position.set(0,.64,.03);
  house.add(light);
  return house;
}

export function createHouseRoute({THREE:T,world,scene,camera,daynight,life,controls,start}) {
  const path = findPath(world,start);
  const end = path.at(-1);
  const thresholds = [.17,.35,.55,.72,.90].map(fraction=>Math.round((path.length-1)*fraction));
  const house = makeHouse(T,scene,world,end);
  const panel = document.createElement('section');
  panel.className = 'paper-compass';
  panel.innerHTML = '<div class="paper-fold" aria-hidden="true"><span>东</span><span>南</span><span>西</span><span>北</span></div>'
    + '<div class="paper-instruction"><b></b><p></p></div>';
  document.body.append(panel);
  const title = panel.querySelector('b'), hint = panel.querySelector('p');
  const folds = [...panel.querySelectorAll('span')];
  const bearing = document.createElement('button');
  bearing.type = 'button';
  bearing.className = 'paper-bearing';
  bearing.setAttribute('aria-label','走向前方路标');
  document.body.append(bearing);

  const shape = new T.Shape();
  shape.moveTo(-.17,.065);
  shape.lineTo(0,-.075);
  shape.lineTo(.17,.065);
  shape.lineTo(.106,.10);
  shape.lineTo(0,.025);
  shape.lineTo(-.106,.10);
  shape.closePath();
  const arrow = new T.Mesh(new T.ShapeGeometry(shape),new T.MeshBasicMaterial({
    color:'#fff1bb',toneMapped:false,side:T.DoubleSide,depthTest:false,depthWrite:false,
  }));
  arrow.renderOrder = 20;
  scene.add(arrow);
  const projected = new T.Vector3(), local = new T.Vector3(), facing = new T.Vector3();
  let progress = 0, stage = 0, elapsed = 0, goal = path[1] || end, atDoor = false, finished = false;
  function setStage() {
    const chapter = chapters[stage];
    title.textContent = chapter.name;
    hint.textContent = chapter.clue;
    folds.forEach((fold,index)=>fold.classList.toggle('active',chapter.fold===index));
    daynight.grade.force(chapter.grade ?? chapter.biome);
    life?.forceBiome(chapter.biome);
    house.visible = stage>=4;
    panel.dataset.stage = String(stage);
  }
  function walk() {
    if (!finished) controls.walkTo(goal.x,goal.z);
  }
  bearing.addEventListener('click',walk);
  addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.repeat||event.target===bearing||finished)return;
    event.preventDefault();
    walk();
  });
  setStage();
  return {update(dt,position) {
    if (finished) return;
    elapsed += dt;
    let nearestDistance = .68;
    const limit = Math.min(path.length-1,progress+12,thresholds[stage]??path.length-1);
    for (let i=progress;i<=limit;i++) {
      const point = path[i];
      const distance = Math.hypot(position.x-point.x,position.z-point.z);
      if (distance<nearestDistance) { nearestDistance=distance; progress=i; }
    }
    while (stage<chapters.length-1 && progress>=thresholds[stage]) {
      stage++;
      setStage();
    }
    goal = path[Math.min(progress+3,thresholds[stage]??path.length-1)];
    arrow.position.set(goal.x,world.heightAt(goal.x,goal.z)+.65+.065*Math.sin(elapsed*3),goal.z);
    arrow.quaternion.copy(camera.quaternion);
    camera.getWorldDirection(facing);
    const inFront = facing.dot(projected.copy(arrow.position).sub(camera.position))>0;
    projected.copy(arrow.position).project(camera);
    bearing.hidden = !inFront || Math.abs(projected.x)>1 || Math.abs(projected.y)>1;
    if (!bearing.hidden) bearing.style.transform =
      `translate(${(projected.x*.5+.5)*innerWidth}px,${(.5-projected.y*.5)*innerHeight}px) translate(-50%,-50%)`;
    if (stage!==chapters.length-1) return;
    house.worldToLocal(local.copy(position));
    if (Math.abs(local.x)<.37 && local.z>=.43 && local.z<1.2) atDoor=true;
    if (Math.abs(local.x)>.51 || local.z>1.35 || local.z<-.57) atDoor=false;
    if (!atDoor || Math.abs(local.x)>=.34 || local.z<=-.43 || local.z>=.24) return;
    finished=true;
    arrow.visible=false;
    bearing.hidden=true;
    title.textContent='到家了';
    hint.textContent='灯还亮着。';
    if (parent!==window) parent.postMessage({chapter:'paper',type:'home'},location.origin);
  }};
}
