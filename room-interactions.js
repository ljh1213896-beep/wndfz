import {reachDistance} from './room-reach.js';
import * as T from 'three';
import {createPaperCrane, fanRotor, musicBox} from './memory-models.js?v=paper-flight-1';
import {sampleCrane, sampleNote} from './memory-flow.js';
import {addKeepsakes} from './room-keepsakes.js?v=valley-voyage-1';
import {createRoomPlay} from './room-play.js?v=route-audit-2';
import {syncExperienceMusic} from './experience-settings.js';

const vector = (values, y = 0) => new T.Vector3(...values).add(new T.Vector3(0, y, 0));
const paperColors = ['#ffc389'].map(color => new T.Color(color));
const noteColors = ['#a8f9ed', '#ffddab'].map(color => new T.Color(color));
const largeItems = new Set(['chair', 'window', 'tv']);
const mediumItems = new Set(['fan', 'lamp', 'boots', 'flowers']);

const descriptions = {
  music: '上紧发条，盒盖打开后会循环播放《房子》。',
  crane: '从桌面起飞，在房间里滑翔，慢慢化成漂流的微光。',
  fan: '扇叶逐渐加速，关掉后会慢慢停下。',
  tea: '热气从杯口升起，可以用指针拨开。',
  lamp: '这盏灯会改变房间里的受光和阴影。',
};

export function createRoomInteractions({toyModel,openChapter,followCrane,model, scene, overlay, depth, viewport, particles, flow, invalidate, reducedMotion, openMemory, complete, screens, storyVisit, developerMode, permitted}) {
  const panel = document.querySelector('#room-tools');
  const openButton = document.querySelector('#open-objects');
  const closeButton = document.querySelector('#close-objects');
  const developerTools = openButton.closest('details');
  const developerToggle = developerTools.querySelector('summary');
  const title = document.querySelector('#room-object-title');
  const list = document.querySelector('#room-object-list');
  const status = document.querySelector('#room-object-status');
  const inputs = document.querySelector('#room-object-controls');
  const objectImage = document.querySelector('#room-object-image');
  const audio = new Audio('./房子.mp3');
  syncExperienceMusic(audio);
  audio.preload = 'none';
  audio.volume = .75;
  audio.loop = true;
  const player = document.querySelector('#music-player');
  const toggleMusic = document.querySelector('#toggle-music');
  const musicStatus = document.querySelector('#music-status');
  let playbackRequested = false;
  let playbackError = false;

  const wood = new T.TextureLoader().load('./vendor/summer-field/weathered_planks-diffuse.jpg', invalidate);
  wood.colorSpace = T.SRGBColorSpace;
  wood.anisotropy = 4;
  const flock = paperColors.map(color => {
    const bird = createPaperCrane(color);
    bird.scale.setScalar(.34);
    const paper=new Set();
    bird.traverse(part=>{if(part.isMesh)paper.add(part.material);});
    for(const material of paper){material.transparent=true;material.depthWrite=false;}
    bird.userData.paper=Array.from(paper);
    bird.visible=false;
    scene.add(bird);
    return bird;
  });
  const notes = [];
  const noteOrigin = new T.Vector3(), velocity = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  const noteDrift = new T.Vector3(), noteFront = new T.Vector3(), flightProbe = new T.Vector3();
  const flightRotation = new T.Matrix4();
  let noteDelay = 0, noteNumber = 0, memoryCue = null;
  const rooms = new Map();
  const eyePosition = new T.Vector3(Infinity, 0, 0);
  const hitPoint = new T.Vector3();
  const obstruction = new T.Raycaster();
  let room, selected, switches = [], progress = 0, playEpoch = 0;
  let winding=false;
  let flight = null, angle = 0, speed = 0, effectsWereActive = false;
  let fanOn = false, teaOn = false, lampOn = true;
  const play = createRoomPlay({openChapter,complete,invalidate,screens,overlay,depth,viewport});
  const worldCues=new Map();

  function buildRoom(spec, view, order) {
    const group = new T.Group();
    scene.add(group);
    const box = musicBox(wood);
    box.group.position.fromArray(spec.music.position);
    box.group.rotation.y = spec.music.yaw;
    if (!order || order.includes('music')) group.add(box.group);

    const crane = createPaperCrane('#e0aa79');
    crane.name = 'PaperCrane';
    crane.position.copy(vector(spec.crane.position, .011));
    crane.rotation.y = 1.12;
    crane.scale.setScalar(.22);
    if (spec.tea) group.add(crane);
    group.updateMatrixWorld(true);

    const dynamic = [group];
    const items = [
      {id: 'music', label: '发条音乐盒', object: box.group, point: vector(spec.music.position, .081)},
    ];
    if (spec.tea) items.push({id: 'crane', label: '千纸鹤', object: crane, point: vector(spec.crane.position, .037)});

    let spin, ribbons;
    if (spec.fan) {
      const body = model.nodes.get(spec.fan.node);
      const rotor = model.nodes.get(spec.fan.rotor);
      if (body?.name === 'Table Fan' && rotor?.name === 'Group#42' && rotor.children.some(child => child.isMesh)) {
        spin = fanRotor(rotor);
        dynamic.push(rotor);
        const hub = rotor.children.find(child => child.isMesh);
        const point=new T.Box3().setFromObject(hub).getCenter(new T.Vector3());
        items.push({id:'fan', label:'老风扇',object:body,point});
        const facing=new T.Vector3(0,1,0).transformDirection(rotor.matrixWorld);
        const across=new T.Vector3().crossVectors(facing,new T.Vector3(0,1,0)).normalize();
        ribbons=[0xd7b48c,0xc18c80,0xbcc5ac].map((color,i)=>{
          const strip=new T.Mesh(new T.PlaneGeometry(.014,.095,1,6).translate(0,-.0475,0),
            new T.MeshStandardMaterial({color,roughness:.92,side:T.DoubleSide}));
          strip.position.copy(point).addScaledVector(across,(i-1)*.044).addScaledVector(facing,.085);
          strip.position.y+=.085;
          strip.rotation.y=Math.atan2(facing.x,facing.z);
          group.add(strip);
          return strip;
        });
      }
    }
    if (spec.tea && model.nodes.get(spec.tea.node)?.name === spec.tea.name) {
      items.push({id: 'tea', label: '桌上的热茶', object: model.nodes.get(spec.tea.node),
        point: vector(spec.tea.position)});
    }
    const lamp = view.lamps[spec.lamp];
    items.push({id: 'lamp', label: lamp.name, object:model.nodes.get(spec.lampNode), point: vector(lamp.position)});
    if (storyVisit && spec.extras) items.push(...addKeepsakes(spec.extras, model, group,toyModel));
    if (order) items.splice(0,items.length,...items.filter(item=>order.includes(item.id)));
    group.updateMatrixWorld(true);
    for (const item of items) {
      item.reach = largeItems.has(item.id) ? 1.65 : mediumItems.has(item.id) ? 1.4 : 1.2;
      item.radius ??= .12;
      item.bounds = item.object ? new T.Box3().setFromObject(item.object).expandByScalar(.055) : null;
      item.meshes = [];
      item.object?.traverseVisible(part => { if (part.isMesh) item.meshes.push(part); });
    }
    return {group, box, crane, spin, ribbons, items, spec, dynamic};
  }

  function button(label, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.textContent = label;
    control.className = 'preview-button';
    control.addEventListener('click', action);
    return control;
  }

  function setPanel(opened) {
    panel.hidden = !opened;
    openButton.setAttribute('aria-expanded', String(opened));
  }

  function closePanel() {
    selected = null;
    syncControls();
    setPanel(false);
  }

  function withinReach(item) {
    return item.object?.visible !== false && reachDistance(eyePosition,item.point) <= item.reach;
  }

  function canAccess(item) {
    return item.object?.visible !== false && (developerMode() || withinReach(item));
  }

  function syncReach() {
    for (const item of room.items) item.option.disabled = !canAccess(item) || !permitted(item.id);
    inputs.inert = Boolean(selected && (!canAccess(selected) || !permitted(selected.id)));
  }

  function syncControls(message) {
    const image = selected?.id === 'music' ? 'memory-box' : selected?.id === 'crane' ? 'memory-bird' : '';
    objectImage.hidden = !image;
    if (image) objectImage.src = `./plates/${image}.webp`;
    title.textContent = selected?.label ?? '房间物件';
    let description = selected ? selected.description ?? descriptions[selected.id]
      : developerMode() ? '选择一件物品开始测试。' : '走近物件后即可操作。';
    if (selected?.id === 'music' && playbackRequested) {
      description = memoryCue
        ? '等音符散开，它们会带你走进歌之森林。'
        : '音乐盒已打开。可在右上角控制《房子》。';
    }
    status.textContent = message ?? description;
    inputs.replaceChildren();
    for (const option of list.children) {
      option.setAttribute('aria-pressed', String(option.dataset.action === selected?.id));
      option.dataset.collected = String(room?.collected?.has(option.dataset.action) ?? false);
    }
    if (!selected) return;
    if (selected.id === 'music') {
      const meter = document.createElement('progress');
      meter.id = 'winding-progress';
      meter.max = 100;
      meter.value = progress;
      meter.setAttribute('aria-label', '发条上弦进度');
      const label = document.createElement('span');
      label.id = 'winding-value';
      label.textContent = Math.floor(progress) + '%';
      const wind = button('上弦', () => interact(selected));
      wind.id = 'wind-music';
      wind.disabled = playbackRequested || winding;
      if (!playbackRequested) inputs.append(meter, label, wind);
      else if (!memoryCue) inputs.append(button('再听一次回忆', () => interact(selected)));
    } else if (selected.id === 'crane') {
      const release = button(flight ? '纸鹤飞行中' : '放飞纸鹤', () => interact(selected));
      release.disabled = !!flight;
      inputs.append(release);
    } else if (selected.action) {
      const item = selected;
      const touch = button(play.hint(item), () => interact(item));
      inputs.append(touch);
    } else {
      const labels = {
        fan: fanOn ? '关风扇' : '开风扇',
        tea: teaOn ? '散去热气' : '升起热气',
        lamp: lampOn ? '关灯' : '开灯',
      };
      inputs.append(button(labels[selected.id], () => interact(selected)));
    }
  }

  function syncPlayer() {
    player.dataset.playing = String(!audio.paused);
    toggleMusic.disabled = !playbackRequested;
    toggleMusic.textContent = !audio.paused ? '暂停' : playbackError ? '继续播放' : '播放';
    musicStatus.textContent = !playbackRequested ? '等待上弦' : !audio.paused ? '循环播放' : playbackError ? '点击继续' : '已暂停';
    invalidate();
  }

  function playSong() {
    const epoch = ++playEpoch;
    playbackError = false;
    audio.play().catch(() => {
      if (epoch !== playEpoch) return;
      playbackError = true;
      syncPlayer();
    });
    syncPlayer();
  }

  function cueMemory() {
    memoryCue = { remaining: 2 };
    noteDelay = 0;
    syncControls();
    invalidate();
  }

  function wind(){
    if (winding || playbackRequested) return;
    winding=true;
    syncControls('给发条上弦…');
    invalidate();
  }

  function advanceWinding(dt){
    if(!winding)return;
    progress=Math.min(100,progress+dt*100);
    const meter=document.querySelector('#winding-progress');
    const percent=document.querySelector('#winding-value');
    if(meter)meter.value=progress;
    if(percent)percent.textContent=Math.floor(progress)+'%';
    if(progress===100){
      winding=false;
      playbackRequested=true;
      playSong();
      cueMemory();
    }
  }

  toggleMusic.addEventListener('click', () => {
    if (!playbackRequested) return;
    if (audio.paused) playSong();
    else { ++playEpoch; audio.pause(); }
  });
  for (const event of ['play', 'pause', 'playing', 'waiting']) audio.addEventListener(event, syncPlayer);

  function launch(ray) {
    if (!room || flight) return;
    const {crane} = room.spec;
    const routes = flock.map((bird, i) => {
      const spread = i*.16;
      const start = vector(crane.position, .038);
      const [rise, glide, turn] = crane.routes.map(point => vector(point));
      if(ray) {
        rise.addScaledVector(ray.direction,.13);
        glide.addScaledVector(ray.direction,.27);
      }
      rise.z += spread*.35;
      glide.z += spread;
      turn.z += spread*1.6;
      return {
        bird, color: paperColors[i], samples: sampleCrane(bird), delay: i*.34,
        path: new T.CatmullRomCurve3([start, rise, glide, turn]),
      };
    });
    flight = {routes, time: 0};
    room.crane.visible = false;
    if (selected?.id === 'crane') syncControls();
    invalidate();
  }

  function updateFlight(dt) {
    if (!flight) return;
    flight.time += dt;
    for (const {bird, color, samples, delay, path} of flight.routes) {
      const age = flight.time - delay;
      if (age < 0 || age > 4.05) {bird.visible=false;continue;}
      const opacity=1-T.MathUtils.smoothstep(age,2.15,3.04);
      bird.visible=opacity>.005;
      for(const material of bird.userData.paper)material.opacity=opacity;
      const t = Math.min(.998, age / 4.15);
      path.getPointAt(t, bird.position);
      if (storyVisit) followCrane(bird.position,dt);
      path.getPointAt(Math.min(1, t+.004), flightProbe);
      velocity.subVectors(flightProbe, bird.position).divideScalar(.004*4.15);
      flightRotation.lookAt(flightProbe, bird.position, up);
      bird.quaternion.setFromRotationMatrix(flightRotation);
      const glide = T.MathUtils.smoothstep(t, .12, .64);
      bird.rotateZ(Math.sin(t*5.2)*.19);
      const flap = Math.sin(age*14) * (reducedMotion ? .15 : .56) * (1-.78*glide);
      bird.userData.wings.forEach((wing, side) => { wing.rotation.z = side ? -flap : flap; });
      bird.updateMatrixWorld(true);
      flow.draw(samples, age, 2.66, T.MathUtils.smoothstep(age, 1.92, 2.74), velocity, color);
    }
    if (flight.time > 5.6) {
      flight = null;
      room.crane.visible = true;
      if (selected?.id === 'crane') syncControls('微光散尽了，可以再放飞一次。');
      if (storyVisit) openChapter('crane',done=>{if(done)complete('crane');});
    }
  }

  function updateNotes(dt, camera) {
    const playing = !audio.paused && audio.readyState >= 2;
    if (playbackRequested && (memoryCue || playing) && room.box.lid.rotation.x < -.90
        && memoryCue?.remaining !== 0) {
      noteDelay -= dt;
      if (noteDelay <= 0) {
        const part = new T.Object3D();
        const double = noteNumber % 3 === 1;
        noteOrigin.copy(room.box.drum.position);
        room.box.group.localToWorld(noteOrigin);
        noteFront.set(0, 0, 1).applyQuaternion(room.box.group.quaternion);
        notes.push({part, start: noteOrigin.clone(), front: noteFront.clone(), samples: sampleNote(part, double), age: 0,
          color: noteColors[noteNumber % noteColors.length], phase: noteNumber++ * 2.4});
        if (memoryCue) memoryCue.remaining--;
        noteDelay = reducedMotion ? 1.35 : .92;
      }
    }
    for (let i = notes.length - 1; i >= 0; i--) {
      const note = notes[i];
      note.age += dt;
      if (note.age > 2.7) { notes.splice(i, 1); continue; }
      const t = note.age;
      const side = Math.sin(note.phase) * .10;
      const rise = Math.exp(-t*.94);
      noteDrift.set(.043*Math.sin(t*2.7), .35*(1-rise), side*t + .052*Math.sin(t*1.9)).addScaledVector(note.front, t*.062);
      velocity.set(.116*Math.cos(t*2.7), .329*rise, side + .099*Math.cos(t*1.9)).addScaledVector(note.front, .062);
      note.part.position.copy(note.start).add(noteDrift);
      note.part.quaternion.copy(camera.quaternion);
      note.part.rotateZ(.16*Math.sin(t*2.1+note.phase));
      note.part.scale.setScalar(.30 + .78*T.MathUtils.smoothstep(t, 0, .50));
      note.part.updateMatrixWorld(true);
      flow.draw(note.samples, t, 1.61, T.MathUtils.smoothstep(t, .13, .52), velocity, note.color);
    }
  }

  function toggle(item) {
    let message;
    if (item.id === 'tea') {
      teaOn = !teaOn;
      particles.showSteam(teaOn);
      message = teaOn ? descriptions.tea : '热气散开了。';
    } else if (item.id === 'fan') {
      if(storyVisit){
        if(fanOn)return;
        fanOn=true;
        worldCues.set('fan-chapter',2.4);
        particles.pulse(item.point);
        syncControls('纸条轻起来了，风正把它们吹向山谷。');
        invalidate();
        return;
      }
      fanOn = !fanOn;
      message = fanOn ? '风扇已打开。' : '风扇正在慢慢停下。';
    } else if (item.id === 'lamp') {
      lampOn = !lampOn;
      switches[room.spec.lamp]?.(lampOn);
      message = lampOn ? '灯亮了。' : '灯关了。';
    }
    if (item.id==='lamp' && storyVisit && room.spec.tea && !lampOn) {
      worldCues.delete('lamp');
      openChapter('dream',done=>{
        lampOn=true;
        switches[room.spec.lamp]?.(true);
        syncControls('睁开眼，又看到了床头的灯。');
        if(done)complete('lamp');
        invalidate();
      });
      return;
    }
    const triggered = {tea:teaOn, lamp:storyVisit ? lampOn : true};
    if (triggered[item.id]) worldCues.set(item.id,.75);
    else worldCues.delete(item.id);
    particles.pulse(item.point);
    syncControls(message);
    invalidate();
  }

  function selectItem(item) {
    if (item === selected) return;
    selected = item;
    syncControls();
    invalidate();
  }

  function interact(item, ray, clicked = false) {
    if (!item || !canAccess(item) || !permitted(item.id)) return false;
    selectItem(item);
    if (item.id === 'music') {
      if (!playbackRequested) wind();
      else if (!memoryCue) {
        cueMemory();
        if (audio.paused) playSong();
      }
    } else if (item.id === 'crane') launch(ray);
    else if (storyVisit && item.id === 'tea') {
      teaOn=true;
      particles.showSteam(true);
      openChapter('tea',done=>{
        particles.showSteam(false);
        teaOn=false;
        if(done)complete('tea');
      });
    }
    else if (!item.action) toggle(item);
    else {
      const segment=clicked ? item.hit?.userData.segment : undefined;
      play.action(item,ray,segment);
      if (!panel.hidden) syncControls();
    }
    return true;
  }

  function closeAndFocus() {
    closePanel();
    (developerTools.open ? openButton : developerToggle).focus({preventScroll:true});
  }

  openButton.addEventListener('click', () => {
    if (!panel.hidden) {
      closeAndFocus();
      return;
    }
    setPanel(true);
    developerTools.open = false;
    closeButton.focus({preventScroll:true});
  });
  closeButton.addEventListener('click', closeAndFocus);

  function reset() {
    if (!room) return;
    winding=false;
    progress = playbackRequested ? 100 : 0;
    particles.showSteam(false);
    fanOn = teaOn = false;
    lampOn = true;
    switches[room.spec.lamp]?.(true);
    angle = speed = noteDelay = 0;
    memoryCue = null;
    worldCues.clear();
    play.leave();
    for(const bird of flock)bird.visible=false;
    flight = null;
    notes.length = 0;
    flow.clear();
    effectsWereActive = false;
    room.crane.visible = true;
    room.box.lid.rotation.x = room.box.key.rotation.x = room.box.drum.rotation.x = 0;
    room.spin?.(0);
    selected = null;
    eyePosition.set(Infinity, 0, 0);
    syncControls();
    setPanel(false);
  }

  return {
    setRoom(spec, view, lighting, collected, order) {
      if (room) {
        room.group.visible = false;
      }
      if (!rooms.has(spec)) rooms.set(spec, buildRoom(spec, view, order));
      room = rooms.get(spec);
      room.collected = collected;
      room.group.visible = true;
      switches = lighting.switches;
      room.blockers = [];
      const collectBlockers = mesh => {
        if (mesh.isMesh && !mesh.material.transparent && !mesh.material.transmission) room.blockers.push(mesh);
      };
      model.root.traverseVisible(collectBlockers);
      room.group.traverseVisible(collectBlockers);
      play.setRoom(room,lighting);
      const controls = [];
      for (const item of room.items) {
        const option = button(item.label, () => {
          if (canAccess(item) && permitted(item.id)) selectItem(item);
        });
        option.dataset.action = item.id;
        item.option = option;
        controls.push(option);
      }
      list.replaceChildren(...controls);
      syncControls();
      syncReach();
      setPanel(false);
    },
    get particleRoots() { return room?.dynamic ?? []; },
    get interactionItems() { return room.items; },
    get endingAudio() { return audio; },
    get active() { return !!(winding || worldCues.size || play.active || memoryCue || flight || speed > .01 || notes.length || flow.active || !audio.paused); },
    returnFromMemory() {
      if (panel.hidden) closePanel();
      else closeAndFocus();
    },
    reset,
    refreshCollection() {
      syncControls();
      syncReach();
      panel.scrollTop = 0;
    },
    interact,
    permits(item) { return Boolean(item && permitted(item.id)); },
    stepJoint(item,direction) { return Boolean(item && permitted(item.id) && play.stepJoint(item,direction)); },
    targetAt(ray, eye) {
      if (!room) return;
      eyePosition.copy(eye);
      obstruction.ray.copy(ray);
      const choices = [];
      for (const item of room.items) {
        if (!canAccess(item)) continue;
        const along = ray.direction.dot(hitPoint.subVectors(item.point, ray.origin));
        const withinAim = along > 0 && ray.distanceSqToPoint(item.point) <= item.radius ** 2;
        if (!withinAim && !(item.bounds && ray.intersectsBox(item.bounds))) continue;
        obstruction.far = developerMode() ? eyePosition.distanceTo(item.point) + 1 : item.reach + 1;
        const exact = obstruction.intersectObjects(item.meshes, false)[0];
        if (exact || withinAim) choices.push({item, distance: exact?.distance ?? along, hit:exact?.object});
      }
      if (!choices.length) return;
      choices.sort((a,b)=>Number(Boolean(b.hit))-Number(Boolean(a.hit)) || a.distance-b.distance);
      obstruction.far=Math.max(...choices.map(choice=>choice.distance));
      const first=obstruction.intersectObjects(room.blockers, false).find(hit=>{
        for (let owner=hit.object;owner;owner=owner.parent) if (!owner.visible) return false;
        return true;
      });
      const target=choices.find(({item,distance})=>{
        if (!first || first.distance >= distance - .06) return true;
        for (let owner=first.object;owner;owner=owner.parent) if (owner===item.object) return true;
        return false;
      });
      if (target) {
        target.item.hit=target.hit;
        return target.item;
      }
    },
    hint(item) {
      if (!item) return '';
      if (item.id==='music' && !playbackRequested) return item.label+' · 上弦 '+Math.floor(progress)+'%';
      if (item.action) return item.label+' · '+play.hint(item);
      if (storyVisit && item.id==='fan') return fanOn?'纸条随风扬起':'开风扇，让纸条吹起来';
      if (storyVisit && item.id==='lamp') return lampOn?'熄灯，听一听房间':'重新点亮屋子';
      return item.label;
    },
    update(dt, camera, elapsed) {
      if (!room) return {changed: false, redraw: false};
      eyePosition.copy(camera.position);
      if (!panel.hidden) syncReach();
      advanceWinding(elapsed);
      const {box} = room;
      const lidTarget = playbackRequested ? -1.48 : 0;
      const lid = T.MathUtils.damp(box.lid.rotation.x, lidTarget, 8, dt);
      const key = T.MathUtils.damp(box.key.rotation.x, -progress * .19, 15, dt);
      let changed = Math.abs(lid - box.lid.rotation.x) > .0005 || Math.abs(key - box.key.rotation.x) > .0005;
      box.lid.rotation.x = lid;
      box.key.rotation.x = key;
      box.drum.rotation.x = key * .12;
      speed = T.MathUtils.damp(speed, fanOn ? (reducedMotion ? 8 : 24) : 0, 2.9, dt);
      room.ribbons?.forEach((strip,i)=>{
        strip.rotation.order='YXZ';
        const strength=speed/(reducedMotion?8:24);
        strip.rotation.x=-strength*(1.04+.16*Math.sin(angle*1.7+i));
        strip.rotation.z=.09*strength*Math.cos(angle+i);
      });
      if (speed > .014) {
        angle = (angle + speed * dt) % (2 * Math.PI);
        room.spin?.(angle);
        changed = true;
      }
      flow.begin(dt);
      updateFlight(elapsed);
      updateNotes(dt, camera);
      flow.end(dt);
      if (memoryCue?.remaining === 0 && !notes.length && !flow.active) {
        memoryCue = null;
        syncControls();
        openMemory();
      }
      for (const [id,time] of worldCues) {
        if (time<=elapsed) {
          worldCues.delete(id);
          if(id==='fan-chapter'){
            openChapter('fan',done=>{
              fanOn=false;
              syncControls(done?'纸风车回到了桌边。':'风扇慢慢停了下来。');
              if(done)complete('fan');
              invalidate();
            });
          }else complete(id);
        } else worldCues.set(id,time-elapsed);
      }
      if (play.update(elapsed)) changed=true;
      const effects = !!(flight || notes.length || flow.active);
      const redraw = effects || effectsWereActive;
      effectsWereActive = effects;
      return {changed, redraw};
    },
  };
}
