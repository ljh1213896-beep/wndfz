import * as T from 'three';
import {createPaperCrane, fanRotor, musicBox} from './memory-models.js?v=town-recovery-1';
import {sampleCrane, sampleNote} from './memory-flow.js';

const vector = (values, y = 0) => new T.Vector3(...values).add(new T.Vector3(0, y, 0));
const paperColors = ['#ffc389', '#ed9e93', '#9ad6e2'].map(color => new T.Color(color));
const noteColors = ['#a8f9ed', '#ffddab'].map(color => new T.Color(color));

const descriptions = {
  music: '上紧发条，盒盖打开后会循环播放《房子》。',
  crane: '从桌面起飞，在房间里滑翔，慢慢化成漂流的微光。',
  fan: '扇叶逐渐加速，关掉后会慢慢停下。',
  tea: '热气从杯口升起，可以用指针拨开。',
  lamp: '这盏灯会改变房间里的受光和阴影。',
};

export function createRoomInteractions({model, scene, particles, flow, focus, returnView, invalidate, reducedMotion, openMemory, openObjectMemory}) {
  const panel = document.querySelector('#room-tools');
  const openButton = document.querySelector('#open-objects');
  const title = document.querySelector('#room-object-title');
  const list = document.querySelector('#room-object-list');
  const status = document.querySelector('#room-object-status');
  const inputs = document.querySelector('#room-object-controls');
  const hotspots = document.querySelector('#room-hotspots');
  const objectImage = document.querySelector('#room-object-image');
  const audio = new Audio('./房子.mp3');
  audio.preload = 'none';
  audio.volume = .75;
  audio.loop = true;
  const player = document.querySelector('#music-player');
  const toggleMusic = document.querySelector('#toggle-music');
  const musicStatus = document.querySelector('#music-status');
  let playbackRequested = false;
  let playbackError = false;

  const wood = new T.TextureLoader().load('./plates/oak-patina.jpg', invalidate);
  wood.colorSpace = T.SRGBColorSpace;
  wood.anisotropy = 4;
  const flock = paperColors.map(color => {
    const bird = createPaperCrane(color);
    bird.scale.setScalar(.34);
    return bird;
  });
  const notes = [];
  const noteOrigin = new T.Vector3(), velocity = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  const noteDrift = new T.Vector3(), noteFront = new T.Vector3(), flightProbe = new T.Vector3();
  const flightRotation = new T.Matrix4();
  let noteDelay = 0, noteNumber = 0, memoryCue = null, objectCue = null;
  const rooms = new Map();
  const projector = new T.Vector3(), direction = new T.Vector3();
  const obstruction = new T.Raycaster();
  let room, selected, switches = [], progress = 0, playEpoch = 0;
  let flight = null, angle = 0, speed = 0, effectsWereActive = false;
  let fanOn = false, teaOn = false, lampOn = true, projectedAt = 0;

  function buildRoom(spec, view) {
    const group = new T.Group();
    scene.add(group);
    const box = musicBox(wood);
    box.group.position.fromArray(spec.music.position);
    box.group.rotation.y = spec.music.yaw;
    group.add(box.group);

    const crane = createPaperCrane('#e0aa79');
    crane.name = 'PaperCrane';
    crane.position.copy(vector(spec.crane.position, .011));
    crane.rotation.y = 1.12;
    crane.scale.setScalar(.22);
    group.add(crane);
    group.updateMatrixWorld(true);

    const dynamic = [group];
    const items = [
      {id: 'music', label: '发条音乐盒', object: box.group, point: vector(spec.music.position, .081), eye: spec.music.eye},
    ];
    items.push({id: 'crane', label: '千纸鹤', object: crane, point: vector(spec.crane.position, .037),
      look: vector(spec.crane.position, .5).lerp(vector(spec.crane.routes[2]), .59), eye: spec.crane.eye});

    let spin;
    if (spec.fan) {
      const body = model.nodes.get(spec.fan.node);
      const rotor = model.nodes.get(spec.fan.rotor);
      if (body?.name === 'Table Fan' && rotor?.name === 'Group#42' && rotor.children.some(child => child.isMesh)) {
        spin = fanRotor(rotor);
        dynamic.push(rotor);
        const hub = rotor.children.find(child => child.isMesh);
        items.push({id: 'fan', label: '老风扇', object: body,
          point: new T.Box3().setFromObject(hub).getCenter(new T.Vector3()), eye: spec.fan.eye});
      }
    }
    if (spec.tea && model.nodes.get(spec.tea.node)?.name === spec.tea.name) {
      items.push({id: 'tea', label: '桌上的热茶', object: model.nodes.get(spec.tea.node),
        point: vector(spec.tea.position), eye: spec.tea.eye});
    }
    const lamp = view.lamps[spec.lamp];
    items.push({id: 'lamp', label: lamp.name, point: vector(lamp.position),
      eye: view.eye, look: vector(view.target)});
    return {group, box, crane, spin, items, spec, dynamic};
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
    hotspots.hidden = !opened;
    if (opened) projectedAt = 0;
  }

  function closePanel() {
    selected = null;
    memoryCue = objectCue = null;
    syncControls();
    setPanel(false);
    returnView();
  }

  function syncControls(message) {
    const image = selected?.id === 'music' ? 'memory-box' : selected?.id === 'crane' ? 'memory-bird' : '';
    objectImage.hidden = !image;
    if (image) objectImage.src = `./plates/${image}.webp`;
    title.textContent = selected?.label ?? '房间物件';
    let description = selected ? descriptions[selected.id] : '选择一个物件靠近。';
    if (selected?.id === 'music' && playbackRequested) {
      description = memoryCue
        ? '等音符散开，草地上的回忆就会浮现。'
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
      label.textContent = Math.round(progress) + '%';
      const wind = button('上弦', () => windBy(25));
      wind.id = 'wind-music';
      wind.disabled = playbackRequested;
      if (!playbackRequested) inputs.append(meter, label, wind);
      else if (!memoryCue) inputs.append(button('再听一次回忆', () => {
        cueMemory();
        if (audio.paused) playSong();
      }));
    } else if (selected.id === 'crane') {
      const release = button(flight ? '纸鹤飞行中' : '放飞纸鹤', launch);
      release.disabled = !!flight;
      inputs.append(release);
    } else {
      const labels = {
        fan: fanOn ? '关风扇' : '开风扇',
        tea: teaOn ? '散去热气' : '升起热气',
        lamp: lampOn ? '关灯' : '开灯',
      };
      inputs.append(button(labels[selected.id], () => toggle(selected)));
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

  function windBy(amount) {
    if (selected?.id !== 'music' || playbackRequested) return;
    progress = Math.min(100, progress + amount);
    document.querySelector('#winding-progress').value = progress;
    document.querySelector('#winding-value').textContent = Math.round(progress) + '%';
    if (progress === 100) {
      playbackRequested = true;
      cueMemory();
      playSong();
      toggleMusic.focus({preventScroll: true});
    }
    invalidate();
  }

  toggleMusic.addEventListener('click', () => {
    if (!playbackRequested) return;
    if (audio.paused) playSong();
    else { ++playEpoch; audio.pause(); }
  });
  for (const event of ['play', 'pause', 'playing', 'waiting']) audio.addEventListener(event, syncPlayer);

  function launch() {
    if (!room || flight) return;
    const {crane} = room.spec;
    const routes = flock.map((bird, i) => {
      const spread = (i-1)*.16;
      const start = vector(crane.position, .038);
      const [rise, glide, turn] = crane.routes.map(point => vector(point));
      rise.z += spread*.35;
      glide.z += spread;
      turn.z += spread*1.6;
      return {
        bird, color: paperColors[i], samples: sampleCrane(bird), delay: i*.34,
        path: new T.CatmullRomCurve3([start, rise, glide, turn]),
      };
    });
    flight = {routes, time: 0};
    if (openObjectMemory) objectCue = {id:'crane', wait:0};
    room.crane.visible = false;
    if (selected?.id === 'crane') syncControls();
    invalidate();
  }

  function updateFlight(dt) {
    if (!flight) return;
    flight.time += dt;
    for (const {bird, color, samples, delay, path} of flight.routes) {
      const age = flight.time - delay;
      if (age < 0 || age > 4.05) continue;
      const t = Math.min(.998, age / 4.15);
      path.getPointAt(t, bird.position);
      path.getPointAt(Math.min(1, t+.004), flightProbe);
      velocity.subVectors(flightProbe, bird.position).divideScalar(.004*4.15);
      flightRotation.lookAt(flightProbe, bird.position, up);
      bird.quaternion.setFromRotationMatrix(flightRotation);
      const glide = T.MathUtils.smoothstep(t, .12, .64);
      bird.rotateZ(Math.sin(t*5.2)*.19);
      const flap = Math.sin(age*14) * (reducedMotion ? .15 : .56) * (1-.78*glide);
      bird.userData.wings.forEach((wing, side) => { wing.rotation.z = side ? -flap : flap; });
      bird.updateMatrixWorld(true);
      flow.draw(samples, age, 2.66, T.MathUtils.smoothstep(age, 0, .28), velocity, color);
    }
    if (flight.time > (objectCue?.id === 'crane' ? 6.9 : 5.6)) {
      flight = null;
      room.crane.visible = true;
      if (selected?.id === 'crane') syncControls('微光散尽了，可以再放飞一次。');
    }
  }

  function updateNotes(dt, camera) {
    if (playbackRequested && !audio.paused && audio.readyState >= 2 && room.box.lid.rotation.x < -.90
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
      fanOn = !fanOn;
      message = fanOn ? '风扇已打开。' : '风扇正在慢慢停下。';
    } else if (item.id === 'lamp') {
      lampOn = !lampOn;
      switches[room.spec.lamp]?.(lampOn);
      message = lampOn ? '灯亮了。' : '灯关了。';
    }
    const triggered = {fan:fanOn, tea:teaOn, lamp:true};
    if (openObjectMemory && triggered[item.id]) objectCue = {id:item.id, wait:reducedMotion ? .35 : 1.35};
    else objectCue = null;
    particles.pulse(item.point);
    syncControls(message);
    invalidate();
  }

  function activate(item) {
    if (item.id !== selected?.id) objectCue = null;
    if (item.id !== 'music') memoryCue = null;
    selected = item;
    setPanel(true);
    syncControls();
    if (item.eye) focus(item.eye, item.look ?? item.point);
    invalidate();
  }

  openButton.addEventListener('click', () => panel.hidden ? setPanel(true) : closePanel());
  document.querySelector('#close-objects').addEventListener('click', () => {
    closePanel();
    openButton.focus();
  });

  function reset() {
    if (!room) return;
    progress = playbackRequested ? 100 : 0;
    particles.showSteam(false);
    fanOn = teaOn = false;
    lampOn = true;
    switches[room.spec.lamp]?.(true);
    angle = speed = noteDelay = 0;
    memoryCue = objectCue = null;
    flight = null;
    notes.length = 0;
    flow.clear();
    effectsWereActive = false;
    room.crane.visible = true;
    room.box.lid.rotation.x = room.box.key.rotation.x = room.box.drum.rotation.x = 0;
    room.spin?.(0);
    selected = null;
    syncControls();
    setPanel(false);
  }

  return {
    setRoom(spec, view, lamps, collected) {
      if (room) {
        room.group.visible = false;
      }
      if (!rooms.has(spec)) rooms.set(spec, buildRoom(spec, view));
      room = rooms.get(spec);
      room.collected = collected;
      room.group.visible = true;
      switches = lamps;
      room.blockers = [];
      model.root.traverseVisible(mesh => {
        if (mesh.isMesh && !mesh.material.transparent && !mesh.material.transmission) room.blockers.push(mesh);
      });
      const controls = [];
      const markers = [];
      for (const item of room.items) {
        const option = button(item.label, () => activate(item));
        option.dataset.action = item.id;
        controls.push(option);
        const marker = button(item.label, () => activate(item));
        marker.className = 'room-hotspot';
        marker.hidden = true;
        marker.setAttribute('aria-label', item.label);
        marker.title = item.label;
        marker.dataset.action = item.id;
        item.marker = marker;
        markers.push(marker);
      }
      list.replaceChildren(...controls);
      hotspots.replaceChildren(...markers);
      syncControls();
      setPanel(false);
    },
    get particleRoots() { return room?.dynamic ?? []; },
    get active() { return !!(objectCue || flight || speed > .01 || notes.length || flow.active || !audio.paused); },
    reset,
    refreshCollection() {
      syncControls();
      panel.scrollTop = 0;
    },
    pick(ray) {
      if (!room) return;
      const choices = room.items.filter(item => {
        const radius = item.id === 'fan' ? .255 : item.id === 'lamp' ? .21 : .14;
        return ray.distanceSqToPoint(item.point) < radius * radius &&
          ray.direction.dot(item.point.clone().sub(ray.origin)) > 0;
      }).sort((a, b) => ray.distanceSqToPoint(a.point) - ray.distanceSqToPoint(b.point));
      if (!choices.length) return;
      obstruction.ray.copy(ray);
      obstruction.far = Math.max(...choices.map(item => ray.origin.distanceTo(item.point)));
      const hits = obstruction.intersectObjects(room.blockers, false);
      const first = hits.find(hit => hit.object.visible);
      for (const item of choices) {
        let owner = first?.object;
        while (owner && owner !== item.object) owner = owner.parent;
        if (owner || !first || first.distance >= ray.origin.distanceTo(item.point) - .17) {
          activate(item);
          return true;
        }
      }
    },
    positionHotspots(camera) {
      if (panel.hidden || !room) return;
      camera.getWorldDirection(direction);
      const now = performance.now();
      const checkVisibility = now - projectedAt > 140;
      if (checkVisibility) projectedAt = now;
      for (const item of room.items) {
        projector.copy(item.point).project(camera);
        const fromCamera = item.point.clone().sub(camera.position);
        const inView = direction.dot(fromCamera) > 0 &&
          Math.abs(projector.x) < .93 && Math.abs(projector.y) < .86;
        if (inView && checkVisibility) {
          obstruction.far = Math.max(.001, fromCamera.length() - (item.id === 'fan' ? .20 : .09));
          obstruction.set(camera.position, fromCamera.normalize());
          item.occluded = obstruction.intersectObjects(room.blockers, false).length > 0;
        }
        const visible = inView && !item.occluded && !selected;
        item.marker.hidden = !visible;
        if (visible) {
          item.marker.style.left = ((projector.x + 1) * 50) + '%';
          item.marker.style.top = ((1 - projector.y) * 50) + '%';
        }
      }
    },
    update(dt, camera) {
      if (!room) return {changed: false, redraw: false};
      const {box} = room;
      const lidTarget = playbackRequested ? -1.48 : 0;
      const lid = T.MathUtils.damp(box.lid.rotation.x, lidTarget, 8, dt);
      const key = T.MathUtils.damp(box.key.rotation.x, -progress * .19, 15, dt);
      let changed = Math.abs(lid - box.lid.rotation.x) > .0005 || Math.abs(key - box.key.rotation.x) > .0005;
      box.lid.rotation.x = lid;
      box.key.rotation.x = key;
      box.drum.rotation.x = key * .12;
      speed = T.MathUtils.damp(speed, fanOn ? (reducedMotion ? 8 : 24) : 0, 2.9, dt);
      if (speed > .014) {
        angle = (angle + speed * dt) % (2 * Math.PI);
        room.spin?.(angle);
        changed = true;
      }
      flow.begin(dt);
      updateFlight(dt);
      updateNotes(dt, camera);
      flow.end(dt);
      if (memoryCue?.remaining === 0 && !audio.paused && !notes.length && !flow.active) {
        memoryCue = null;
        syncControls();
        openMemory();
      }
      if (objectCue) {
        objectCue.wait -= dt;
        if (objectCue.wait <= 0 && (objectCue.id !== 'crane' || !flight)) {
          const {id} = objectCue;
          objectCue = null;
          openObjectMemory(id, selected?.label);
        }
      }
      const effects = !!(flight || notes.length || flow.active);
      const redraw = effects || effectsWereActive;
      effectsWereActive = effects;
      return {changed, redraw};
    },
  };
}
