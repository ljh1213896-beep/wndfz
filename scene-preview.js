import {keepsakes} from './room-keepsakes.js?v=forest-visuals-1';
import {addRuralWall} from './rural-wall.js?v=rural-wall-hdri-1';
import * as T from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {loadPreview} from './preview-glb.js?v=production-preload-1';
import {createContactShading, createPreviewLighting} from './preview-lighting.js?v=rural-wall-hdri-1';
import {alignRoomPlants, createRoomScreens} from './room-screens.js?v=route-audit-1';
import {createRoomParticles} from './room-particles.js?v=rural-wall-hdri-1';
import {createChildhoodGames} from './childhood-games.js?v=chapter-fixes-1';
import {loadToy} from './pocket-toy.js?v=meadow-2';
import {createMemoryFlow} from './memory-flow.js';
import {createRoomInteractions} from './room-interactions.js?v=experience-1';
import {createRoomGuide} from './room-guide.js?v=walking-dev-1';
import {createRoomRain} from './room-rain.js?v=rain-track-1';
import {loadCredits, startCredits} from './film-credits.js?v=experience-1';
import {experienceCommand} from './experience-settings.js';
import {installRoomHandInput} from './room-hand-input.js?v=subtitle-1';

const query = new URLSearchParams(location.search);
const kind = query.get('scene');
const town = kind === 'town';
const storyVisit = query.get('story') === 'room';
const canvas = document.querySelector('#preview-canvas');
const status = document.querySelector('#preview-status');
const message = document.querySelector('#preview-message');
const retry = document.querySelector('#retry-preview');
const toolbar = document.querySelector('#viewer-controls');
const expand = document.querySelector('#expand');
const viewer = document.querySelector('#viewer');
const routes = {
  rural: [['music','tea','crane','board','paper','comics','toy','tv','boots','chair','lamp','nightlight','flowers']],
  town: [
    ['music','board','lamp','fan','snake','marble'],
    ['computer','car','toy','tv'],
  ],
};


async function loadSettings(file) {
  const response = await fetch(`./scene-assets/${file}.json`, {cache: 'no-cache'});
  if (!response.ok) throw new Error(`${file} request failed: ${response.status}`);
  return response.json();
}

async function open() {
  message.textContent = '正在初始化三维渲染…';
  const renderer = new T.WebGLRenderer({canvas, antialias: true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;

  const scene = new T.Scene();
  message.textContent = town ? '正在加载城镇模型（约 197 MB）…' : '正在加载农村模型…';
  const setup = loadSettings('night-rig');
  const [model, lightRoom, rig, bindings] = await Promise.all([
    setup.then(profile => loadPreview(
      `./scene-assets/${kind}.glb`, Math.min(8, renderer.capabilities.getMaxAnisotropy()), profile.surfaces[kind], (loaded,total)=>{
        message.textContent = '正在加载房间模型 ' + Math.min(100, Math.floor(loaded / total * 100)) + '%';
      }
    )),
    createPreviewLighting(renderer, scene),
    setup,
    loadSettings('room-interactions'),
  ]);
  const views = rig[kind];
  const shading = createContactShading(renderer);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const overlay = new T.Scene();
  const particles = createRoomParticles(overlay, shading, reducedMotion, matchMedia('(max-width: 720px)').matches);
  const drawingSize = new T.Vector2();
  const guide = createRoomGuide(overlay,drawingSize,shading.depth,invalidate,reducedMotion);
  const flow = createMemoryFlow(overlay, shading.depth, drawingSize, reducedMotion);
  // D5 rectangle light cards are authoring guides, drawn as opaque faces in the GLB.
  model.root.traverse(object => {
    if (object.name.startsWith('D5RenderLight.')) object.visible = false;
  });
  if (!town) addRuralWall(model.root);
  scene.add(model.root);
  if (town) alignRoomPlants(model);
  const roomScreens = createRoomScreens({kind, model, scene, invalidate, reducedMotion});
  const bounds = new T.Box3();
  const center = new T.Vector3();
  const sides = new Map();
  if (town) {
    // The town SKP places its two furnished rooms next to each other along X.
    for (const child of model.root.children) {
      if (!child.visible) continue;
      bounds.setFromObject(child).getCenter(center);
      sides.set(child, center.x < 47 ? -1 : 1);
    }
  }

  const renderedView = document.querySelector('#night-render');
  const memoryCounter = document.querySelector('#memory-progress');
  const memoryTarget = document.querySelector('#memory-target');
  const transition = document.querySelector('#story-transition');
  const collection = bindings[kind].map(() => new Set());
  const required = routes[kind];
  const rain = storyVisit ? createRoomRain() : null;
  let camera, controls, selected, loadNumber = 0;
  let developerMode = false, storyRoom;
  let storyTimer;
  let dirty = true, request = 0, lastTime = 0, motion;
  const keys = new Set();
  const lookDelta = new T.Vector2();
  const look = new T.Spherical();
  const lookDirection = new T.Vector3();
  const reticle = document.querySelector('#look-reticle');
  const actionHint = document.querySelector('#room-action-hint');
  const previewHelp = document.querySelector('#preview-help');
  const coarsePointer = matchMedia('(pointer: coarse)').matches;
  const supportsLook = typeof canvas.requestPointerLock === 'function';
  const locked = () => document.pointerLockElement === canvas;
  const translation = new T.Vector3(), walkVelocity = new T.Vector3();
  const forward = new T.Vector3(), right = new T.Vector3();
  let wheelRemaining = 0, orbitUntil = 0;
  const chapters=createChildhoodGames(document.querySelector('#childhood-game'));
  const toyModel=storyVisit ? await loadToy() : null;
  function openChapter(id,onClose){
    guide.clear();
    exitLook();clearNavigation();clearOrbit();particles.leave();lastTime=0;
    let returnView;
    chapters.show(id,done=>{
      if(returnView){
        viewer.classList.remove('ceiling-reveal');
        moveTo(returnView.position,returnView.target,returnView.shift,returnView.zoom);
      }
      else onClose(done);
      invalidate();
    },id==='nightlight' ? ()=>{
      returnView={position:camera.position.clone(),target:controls.target.clone(),shift:camera.filmOffset,zoom:camera.zoom};
      viewer.classList.add('ceiling-reveal');
      // Look up from the middle of the room as the meadow sky becomes the ceiling.
      camera.position.set(-2.08,1.22,-2.15);
      controls.target.set(-2.27,2.08,-2.55);
      camera.filmOffset=0;
      camera.zoom=1;
      camera.updateProjectionMatrix();
      controls.update();
      onClose(true);
      particles.sync(camera);
      shading.render(scene,camera,true,null,0);
    } : undefined);
  }
  const actions = createRoomInteractions({toyModel,openChapter,
    model, scene, overlay, depth:shading.depth, viewport:drawingSize, particles, flow, reducedMotion, invalidate, openMemory, storyVisit,
    followCrane(point,dt) {
      const distance=camera.position.distanceTo(controls.target);
      lookDirection.subVectors(point,camera.position).normalize().multiplyScalar(distance).add(camera.position);
      controls.target.lerp(lookDirection,1-Math.exp(-5*dt));
      camera.lookAt(controls.target);
      invalidate();
    },
    screens:roomScreens, complete:id=>collect(id,1800),
    developerMode:()=>developerMode,
    permitted(id) {
      if (developerMode || !storyVisit || collection[selected].has(id)) return true;
      const step=plannedStep();
      return step?.id===id && step.index===selected;
    },
  });
  let cloudMode = true;
  let cloudAvailable = true;
  let currentLighting, daytime=false;

  function plannedStep() {
    for (let index=0;index<required.length;index++) {
      const id=required[index].find(key=>!collection[index].has(key));
      if (id) return {id,index};
    }
  }

  function guideTarget() {
    if (developerMode || !storyVisit || !transition.hidden) return;
    const step=plannedStep();
    if (step?.index===selected) return actions.interactionItems.find(item=>item.id===step.id);
  }

  function updateCollection() {
    if (!storyVisit) return;
    const total = required.flat().length;
    const count = collection.reduce((sum, items, index) => {
      return sum + required[index].filter(id => items.has(id)).length;
    }, 0);
    memoryCounter.hidden = false;
    memoryCounter.textContent = `回忆 ${count} / ${total}`;
    const complete = count === total;
    const next=plannedStep();
    const currentTarget=next?.index===selected && actions.interactionItems.find(item=>item.id===next.id);
    const nextName=currentTarget?.label ?? keepsakes[next?.id]?.label;
    memoryTarget.hidden=complete && !developerMode;
    memoryTarget.textContent=developerMode ? '自由交互' : nextName ? '寻找'+nextName : '';
    memoryCounter.dataset.complete = String(complete);
  }

  function advanceStory(linger = 0) {
    const next=plannedStep();
    if (next?.index===selected) return;
    const advance=()=>{
      storyTimer=undefined;
      if (next) select(next.index).catch(failed);
      else beginEnding();
    };
    if (linger) storyTimer=window.setTimeout(advance,linger);
    else advance();
  }

  function collect(id, linger = 0) {
    if (developerMode || !storyVisit) return;
    const step=plannedStep();
    if (step?.id!==id || step.index!==selected) return;
    collection[selected].add(id);
    guide.clear();
    actions.refreshCollection();
    updateCollection();
    advanceStory(linger);
  }

  function openMemory() {
    const song=actions.endingAudio;
    const roomVolume=song.volume;
    song.volume=Math.min(roomVolume,.13);
    openChapter('music',completed=>{
      song.volume=roomVolume;
      actions.returnFromMemory();
      if(completed)collect('music');
    });
  }

  let settingsOpen = false;
  function schedule() {
    if (!request && viewer.dataset.ready === 'true' && !document.hidden && !settingsOpen && !renderedView.open && !chapters.open) {
      request = requestAnimationFrame(frame);
    }
  }

  function invalidate() {
    dirty = true;
    schedule();
  }

  function frame(ms) {
    request = 0;
    if (viewer.dataset.ready !== 'true' || document.hidden || settingsOpen || renderedView.open || chapters.open) {
      lastTime = 0;
      return;
    }
    if (lastTime && ms - lastTime < (lookDelta.lengthSq() > 1e-8 ? 15 : 31)) { schedule(); return; }
    const elapsed = lastTime ? (ms - lastTime) / 1000 : .033;
    const dt = Math.min(.12, elapsed);
    lastTime = ms;
    if (motion) {
      motion.time += dt;
      const t = T.MathUtils.smoothstep(motion.time, 0, reducedMotion ? .18 : .72);
      camera.position.lerpVectors(motion.start, motion.position, t);
      controls.target.lerpVectors(motion.look, motion.target, t);
      camera.zoom = T.MathUtils.lerp(motion.fromZoom, motion.zoom, t);
      if (camera.isPerspectiveCamera) {
        camera.filmOffset = T.MathUtils.lerp(motion.fromShift, motion.shift, t);
      }
      camera.updateProjectionMatrix();
      if (t === 1) motion = null;
      dirty = true;
    } else {
      updateLook(dt);
      updateNavigation(dt);
    }
    controls.update();
    keepInside(views[selected]);
    const signalChanged = roomScreens.update(ms,currentLighting.regularNight);
    const {changed: moving, redraw} = actions.update(Math.min(.33, elapsed), camera, elapsed);
    if (ms >= nextAimUpdate) {
      nextAimUpdate = ms + 90;
      const aimed = aimAt(locked() || !pointerInside ? centerAim : pointer);
      const available = actions.permits(aimed);
      const target = guideTarget();
      const hint = !aimed ? '' : available ? actions.hint(aimed)+(coarsePointer ? ' · 轻触' : ' · 点击或 F')
        : target ? '下一件 · '+target.label : '正在准备下一间房';
      if (actionHint.textContent !== hint) actionHint.textContent = hint;
      actionHint.hidden = !hint || !transition.hidden;
    }
    const previousPresentation = particles.presentation;
    const guiding = guide.update(ms,camera,guideTarget());
    particles.update(dt,currentLighting);
    const refresh = dirty || moving;
    const present = particles.presentation;
    if (refresh || signalChanged || redraw || guiding || particles.active || present !== previousPresentation) {
      if (refresh) particles.sync(camera);
      shading.render(scene, camera, refresh || signalChanged, overlay, present,
        currentLighting.daylight, currentLighting.regularNight);
      dirty = false;
    }
    if (motion || moving || guide.active || particles.active || actions.active || roomScreens.active || keys.size || lookDelta.lengthSq() > 1e-8 ||
        walkVelocity.lengthSq() > .000004 || Math.abs(wheelRemaining) > .0002 || ms < orbitUntil) schedule();
    else lastTime = 0;
  }

  function moveTo(position, target, shift = 0, zoom = 1) {
    exitLook();
    clearNavigation();
    clearOrbit();
    motion = {
      start: camera.position.clone(), look: controls.target.clone(), fromShift: camera.filmOffset ?? 0,
      position, target, shift, zoom, fromZoom: camera.zoom, time: 0,
    };
    invalidate();
  }

  function resize() {
    const width = viewer.clientWidth;
    const height = viewer.clientHeight;
    if (!camera || !width || !height) return;
    const aspect = width / height;
    const pixelRatio = Math.min(devicePixelRatio, 1.5, Math.sqrt(2300000 / (width*height)));
    if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    particles.resize(renderer.getDrawingBufferSize(drawingSize));
    shading.resize();
    if (camera.isOrthographicCamera) {
      camera.left = camera.bottom * aspect;
      camera.right = camera.top * aspect;
    } else {
      camera.aspect = aspect;
    }
    camera.updateProjectionMatrix();
    invalidate();
  }

  function keepInside(view) {
    const [min,max]=view.walkBounds;
    const {x,y,z}=camera.position;
    const boundedX=T.MathUtils.clamp(x,min[0],max[0]);
    const boundedY=developerMode ? T.MathUtils.clamp(y,min[1],max[1]) : view.eyeHeight;
    const boundedZ=T.MathUtils.clamp(z,min[2],max[2]);
    if (boundedX===x && boundedY===y && boundedZ===z) return;
    camera.position.set(boundedX,boundedY,boundedZ);
    controls.target.add(translation.set(boundedX-x,boundedY-y,boundedZ-z));
    camera.updateMatrixWorld();
    dirty=true;
  }

  function defaultPose(view) {
    const position = new T.Vector3(...view.eye), target = new T.Vector3(...view.target);
    if (!developerMode) {
      position.y=view.eyeHeight;
      target.y=Math.min(target.y,view.eyeHeight-.12);
    }
    const distance = position.distanceTo(target);
    if (!town && !view.height && distance > 3.6) target.lerp(position, 1 - 3.6 / distance);
    return {position, target};
  }

  function clearNavigation() {
    lookDelta.set(0, 0);
    keys.clear();
    walkVelocity.set(0, 0, 0);
    wheelRemaining = 0;
  }

  function clearOrbit() {
    // Flushing OrbitControls clears its accumulated rotation and pan.
    const position = camera.position.clone(), target = controls.target.clone();
    controls.enableDamping = false;
    controls.update();
    camera.position.copy(position);
    controls.target.copy(target);
    controls.enableDamping = !reducedMotion;
    controls.update();
    orbitUntil = 0;
  }

  function exitLook() {
    if (locked()) document.exitPointerLock();
  }

  function updateLookHint(lockFailed = false) {
    const navigation = locked() ? '移动鼠标环顾 · Esc 释放鼠标'
      : supportsLook && !lockFailed ? '拖动环顾，也可点击空处后移动鼠标' : '拖动环顾';
    const sceneHint = cloudAvailable ? '' : '点云暂不可用，已打开写实视图 · ';
    previewHelp.textContent = sceneHint + (coarsePointer && !locked() ? '拖动环顾 · 双指平移 · 靠近物件后轻触'
      : navigation + ' · WASD 移动' + (developerMode?' · Q/E 升降':'') + ' · 靠近后点击或按 F');
  }

  function enterLook() {
    if (!supportsLook || locked() || viewer.dataset.ready !== 'true') return;
    try {
      canvas.requestPointerLock()?.catch(() => updateLookHint(true));
    } catch {
      updateLookHint(true);
    }
  }

  function updateLook(dt) {
    if (lookDelta.lengthSq() <= 1e-8) return;
    lookDirection.subVectors(controls.target, camera.position);
    look.setFromVector3(lookDirection);
    const response = 1 - Math.exp(-dt*(reducedMotion ? 55 : 37));
    const yaw = lookDelta.x * response, pitch = lookDelta.y * response;
    lookDelta.multiplyScalar(1-response);
    look.theta -= yaw;
    look.phi = T.MathUtils.clamp(look.phi + pitch, .10, Math.PI-.10);
    controls.target.copy(camera.position).add(lookDirection.setFromSpherical(look));
    dirty = true;
  }

  function updateNavigation(dt) {
    forward.subVectors(controls.target, camera.position).setY(0);
    if (forward.lengthSq() < 1e-8) forward.set(0, 0, -1);
    forward.normalize();
    right.set(-forward.z, 0, forward.x);
    translation.copy(forward).multiplyScalar(Number(keys.has('KeyW')) - Number(keys.has('KeyS')));
    translation.addScaledVector(right, Number(keys.has('KeyD')) - Number(keys.has('KeyA')));
    translation.y = developerMode ? Number(keys.has('KeyQ')) - Number(keys.has('KeyE')) : 0;
    translation.clampLength(0, 1).multiplyScalar(1.25);
    translation.y *= .70;
    walkVelocity.lerp(translation, 1-Math.exp(-dt*(reducedMotion ? 25 : 10)));
    if (walkVelocity.lengthSq() > .000004) {
      camera.position.addScaledVector(walkVelocity, dt);
      controls.target.addScaledVector(walkVelocity, dt);
      dirty = true;
    }
    if (Math.abs(wheelRemaining) > .0002) {
      const step = wheelRemaining*(1-Math.exp(-dt*(reducedMotion ? 28 : 12)));
      wheelRemaining -= step;
      if(!developerMode){
        translation.copy(forward).multiplyScalar(-step*1.5);
        camera.position.add(translation);
        controls.target.add(translation);
      }else if (camera.isOrthographicCamera) {
        camera.zoom = T.MathUtils.clamp(camera.zoom*Math.exp(-step), .2, 12);
        camera.updateProjectionMatrix();
      } else {
        translation.subVectors(camera.position, controls.target);
        const distance = T.MathUtils.clamp(translation.length()*Math.exp(step), controls.minDistance, controls.maxDistance);
        camera.position.copy(controls.target).add(translation.setLength(distance));
      }
      dirty = true;
    }
  }

  function positionCamera(view) {
    controls?.dispose();
    clearNavigation();
    orbitUntil = 0;
    motion = null;
    camera = view.height
      ? new T.OrthographicCamera(-view.height / 2, view.height / 2, view.height / 2, -view.height / 2, .025, 250)
      : new T.PerspectiveCamera(view.fov, 1, .025, 250);
    const {position, target} = defaultPose(view);
    camera.position.copy(position);
    if (view.height && view.up) camera.up.fromArray(view.up);
    controls = new OrbitControls(camera, canvas);
    controls.target.copy(target);
    controls.enableRotate = false;
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = .21;
    controls.addEventListener('start', () => { motion = null; wheelRemaining = 0; });
    controls.addEventListener('end', () => { orbitUntil = performance.now() + 850; schedule(); });
    controls.minDistance = .06;
    controls.maxDistance = Math.max(45, camera.position.distanceTo(controls.target) * 3);
    controls.update();
    controls.addEventListener('change', invalidate);
    resize();
  }

  async function select(index) {
    guide.clear();
    exitLook();
    const load = ++loadNumber;
    selected = index;
    const view = views[index];
    viewer.dataset.ready = 'false';
    actionHint.hidden = true;
    lastTime = 0;
    clearNavigation();
    actions.reset();
    status.hidden = false;
    retry.hidden = true;
    message.textContent = '正在准备当前机位的贴图…';
    if (town) {
      for (const [child, side] of sides) child.visible = side === view.side;
    }
    if (controls) controls.enabled = false;
    try {
      await model.loadVisibleTextures();
    } catch (error) {
      if (load === loadNumber) throw error;
      return;
    }
    if (load !== loadNumber) return;
    message.textContent = '正在布置房间灯光和物件…';
    const lighting = currentLighting = lightRoom(view,model.nodes);
    lighting.setDaytime(daytime);
    const room = bindings[kind][index];
    actions.setRoom(room, view, lighting, collection[index],required[index]);
    updateCollection();
    updateDeveloperRoomButton();
    const displayRoots = roomScreens.select(index,room.extras?.tv?.source);
    message.textContent = '正在生成场景点云…';
    try {
      particles.setRoom(model.root,view,room.tea,[...actions.particleRoots,...lighting.surfaces,...displayRoots],actions.interactionItems);
      if (!cloudAvailable) setCloudMode(true);
      cloudAvailable = true;
    } catch (error) {
      console.warn('Scene point cloud setup failed', error);
      cloudAvailable = false;
      particles.disableCloud();
      setCloudMode(false);
    }
    particleToggle.disabled = disturbRoom.disabled = !cloudAvailable;
    updateLookHint();
    message.textContent = '正在设置镜头和画布…';
    positionCamera(view);
    viewer.dataset.ready = 'true';
    invalidate();
    status.hidden = true;
    toolbar.hidden = false;
    if (transition.hidden) rain?.start();
  }

  document.querySelector('#reset-view').addEventListener('click', () => {
    if (viewer.dataset.ready === 'true') {
      const {position, target} = defaultPose(views[selected]);
      moveTo(position, target);
    }
  });
  window.addEventListener('pageshow', event => {
    if (!event.persisted || viewer.hidden) return;
    storyTimer=undefined;
    updateCollection();
    transition.hidden = true;
    rain?.start();
    invalidate();
  });
  function beginEnding() {
    if (!transition.hidden) return;
    guide.clear();
    exitLook();
    clearNavigation();
    motion = null;
    actionHint.hidden = true;
    transition.hidden = false;
    rain?.stop();
    roomScreens.pause();
    if (cloudAvailable && !reducedMotion) {
      setCloudMode(true);
      particles.scatterAll();
    }
    schedule();
    const next = new URL('./credits.html', location.href);
    next.searchParams.set('room', kind);
    const settle = new Promise(resolve => window.setTimeout(resolve,cloudAvailable && !reducedMotion ? 2500 : 950));
    const credits = loadCredits(next).catch(() => loadCredits(next));
    Promise.all([settle,credits]).then(([,ending]) => {
      viewer.dataset.ready = 'false';
      viewer.hidden = true;
      document.body.classList.add('ending-page');
      document.body.append(ending);
      document.title = '尾声 · 温暖的房子';
      history.replaceState(null,'',next);
      startCredits(ending,{room:kind,audio:actions.endingAudio});
    }, () => location.assign(next));
  }
  const developerToggle=document.querySelector('#toggle-developer-mode');
  const developerRoomButton=document.querySelector('#switch-developer-room');
  function updateDeveloperRoomButton() {
    developerRoomButton.hidden=!developerMode || !town;
    developerRoomButton.textContent=selected===0 ? '切到城镇场景二' : '切到城镇场景一';
  }
  developerRoomButton.addEventListener('click',()=>{
    if (developerMode && town && viewer.dataset.ready==='true') select(1-selected).catch(failed);
  });
  developerToggle.addEventListener('click',()=>{
    if (viewer.dataset.ready!=='true' || !transition.hidden) return;
    developerMode=!developerMode;
    developerToggle.setAttribute('aria-pressed',String(developerMode));
    developerToggle.textContent=developerMode ? '退出开发模式' : '开启开发模式';
    motion=null;
    clearNavigation();
    clearOrbit();
    guide.clear();
    if (developerMode) {
      storyRoom=selected;
      window.clearTimeout(storyTimer);
      storyTimer=undefined;
    } else {
      keepInside(views[selected]);
    }
    actions.refreshCollection();
    updateCollection();
    updateDeveloperRoomButton();
    updateLookHint();
    invalidate();
    if (developerMode) return;

    const nextRoom=(storyVisit ? plannedStep()?.index : undefined) ?? storyRoom;
    if (nextRoom!==selected) {
      select(nextRoom).catch(failed);
      return;
    }
    actions.reset();
    const room=bindings[kind][selected];
    actions.setRoom(room,views[selected],currentLighting,collection[selected],required[selected]);
    roomScreens.select(selected,room.extras?.tv?.source);
    if (storyVisit && !plannedStep()) advanceStory();
  });
  const dayToggle=document.querySelector('#toggle-daylight');
  dayToggle.addEventListener('click',()=>{
    daytime=!daytime;
    currentLighting.setDaytime(daytime);
    dayToggle.textContent=daytime?'切换到夜晚':'切换到白天';
    dayToggle.setAttribute('aria-pressed',String(daytime));
    invalidate();
  });
  const particleToggle = document.querySelector('#toggle-particles');
  const disturbRoom = document.querySelector('#disturb-room');
  function setCloudMode(value) {
    cloudMode = value;
    particles.setMode(value);
    particleToggle.setAttribute('aria-pressed', String(value));
    particleToggle.textContent = value ? '点云视图' : '写实视图';
    invalidate();
  }
  setCloudMode(cloudMode);
  particleToggle.addEventListener('click', () => setCloudMode(!cloudMode));
  disturbRoom.addEventListener('click', () => {
    if (viewer.dataset.ready !== 'true') return;
    if (!cloudMode) setCloudMode(true);
    particles.scatterAll();
    schedule();
  });
  document.querySelector('#open-objects').addEventListener('click', invalidate);

  const raycaster = new T.Raycaster();
  const pointer = new T.Vector2(), centerAim = new T.Vector2();
  let press, pointerInside = false, nextAimUpdate = 0;
  function aimAt(point) {
    camera.updateMatrixWorld();
    raycaster.setFromCamera(point, camera);
    const item = actions.targetAt(raycaster.ray, camera.position);
    canvas.dataset.cursorObject = actions.permits(item) ? item.id : '';
    return item;
  }
  const handPoint = new T.Vector2();
  const handRay = new T.Raycaster();
  let handLook;
  const objectPanel = document.querySelector('#room-tools');
  window.warmHouseHandAim = (state, overCanvas) => {
    if (!state || viewer.dataset.ready !== 'true' || locked() || settingsOpen || !transition.hidden ||
        renderedView.open || chapters.open || !objectPanel.hidden || press) {
      handLook = null;
      return null;
    }
    const {x, y, phase, openPalm} = state;
    if (openPalm && (overCanvas || handLook)) {
      const palm = state.palm || {x,y};
      if (!handLook) {
        motion = null;
        handLook = palm;
      } else {
        const dx = (palm.x-handLook.x)*canvas.clientWidth;
        const dy = (palm.y-handLook.y)*canvas.clientHeight;
        if (Math.hypot(dx,dy) > 2.5) {
          queueLook(dx,dy,.0028);
          handLook = palm;
        }
      }
      return {hint:'张掌移动来环顾，收掌停止。'};
    }
    handLook = null;
    if (!overCanvas) return null;
    handPoint.set(x * 2 - 1, 1 - y * 2);
    camera.updateMatrixWorld();
    handRay.setFromCamera(handPoint, camera);
    const item = actions.targetAt(handRay.ray, camera.position);
    const target = actions.permits(item);
    const triggered = target && phase === 'down' && actions.interact(item, handRay.ray, true);
    if (triggered) {
      particles.pulse(item.point);
      invalidate();
    }
    return {target, triggered, cursorTheme: target ? item.id : undefined, hint:target
      ? '捏合操作「'+item.label+'」。'
      : '张掌环顾，靠近物件后用食指指向并捏合。'};
  };
  if (window === parent || !parent.warmHouseGestureShell) installRoomHandInput({toolbar});
  document.addEventListener('pointerlockerror', () => updateLookHint(true));
  document.addEventListener('pointerlockchange', () => {
    const engaged = locked();
    if (engaged) {
      motion = null;
      clearOrbit();
    }
    if (controls) controls.enabled = !engaged && viewer.dataset.ready === 'true';
    clearNavigation();
    particles.leave();
    press = null;
    reticle.hidden = !engaged;
    pointerInside = false;
    nextAimUpdate = 0;
    updateLookHint();
    invalidate();
  });
  function queueLook(dx, dy, sensitivity) {
    lookDelta.x = T.MathUtils.clamp(lookDelta.x + dx*sensitivity, -1.2, 1.2);
    lookDelta.y = T.MathUtils.clamp(lookDelta.y + dy*sensitivity, -1.2, 1.2);
    schedule();
  }
  document.addEventListener('mousemove', event => {
    if (locked()) queueLook(event.movementX, event.movementY, .00126);
  }, {passive: true});
  function pointFrom(event) {
    const rect = canvas.getBoundingClientRect();
    pointerInside = true;
    nextAimUpdate = 0;
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    return pointer;
  }
  canvas.addEventListener('pointerdown', event => {
    if (locked() || viewer.dataset.ready !== 'true' || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!event.isPrimary) {
      press = null;
      return;
    }
    motion = null;
    const point = pointFrom(event);
    press = {id: event.pointerId, x: event.clientX, y: event.clientY, dragged: false};
    particles.move(point);
    schedule();
  });
  canvas.addEventListener('pointermove', event => {
    if (locked() || viewer.dataset.ready !== 'true') return;
    const point=pointFrom(event);
    particles.move(point);
    if (press?.id === event.pointerId) {
      const dx = event.clientX - press.x, dy = event.clientY - press.y;
      if (press.dragged || Math.hypot(dx, dy) > 5) {
        press.dragged = true;
        press.x = event.clientX;
        press.y = event.clientY;
        queueLook(dx, dy, event.pointerType === 'touch' ? .0035 : .0028);
      }
    }
    schedule();
  }, {passive: true});
  canvas.addEventListener('pointerup', event => {
    if (event.button === 0 && viewer.dataset.ready === 'true') {
      if (locked() || (press?.id === event.pointerId && !press.dragged)) {
        const item = aimAt(locked() ? centerAim : pointFrom(event));
        if (item) actions.interact(item,raycaster.ray,true);
        else if (event.pointerType === 'mouse') enterLook();
      }
    }
    if (event.pointerType !== 'mouse') particles.leave();
    press = null;
  });
  canvas.addEventListener('pointercancel', () => {
    press = null;
    particles.leave();
  });
  canvas.addEventListener('pointerleave', () => {
    pointerInside = false;
    nextAimUpdate = 0;
    particles.leave();
    schedule();
  });
  canvas.addEventListener('wheel', event => {
    if (viewer.dataset.ready !== 'true' || event.ctrlKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    motion = null;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    wheelRemaining = T.MathUtils.clamp(wheelRemaining + event.deltaY*unit*.0012, -.9, .9);
    schedule();
  }, {capture: true, passive: false});
  const movementCodes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);
  window.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('input, textarea, select, [contenteditable]') ||
        viewer.dataset.ready !== 'true' || !transition.hidden || renderedView.open || chapters.open) return;
    if ((event.code==='KeyZ' || event.code==='KeyX') &&
        actions.stepJoint(aimAt(locked() || !pointerInside ? centerAim : pointer),event.code==='KeyZ'?-1:1)) {
      event.preventDefault();
      nextAimUpdate=0;
      return;
    }
    if (event.code === 'KeyF' && !event.repeat) {
      const target = aimAt(locked() || !pointerInside ? centerAim : pointer);
      if (actions.interact(target,raycaster.ray)) {
        event.preventDefault();
        nextAimUpdate = 0;
      }
      return;
    }
    if (!movementCodes.has(event.code) || !developerMode && ['KeyQ','KeyE'].includes(event.code)) return;
    event.preventDefault();
    motion = null;
    keys.add(event.code);
    schedule();
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => { exitLook(); clearNavigation(); });
  window.addEventListener('warm-house-pause', event => {
    settingsOpen = event.detail;
    lastTime = 0;
    if (settingsOpen) {
      exitLook();
      clearNavigation();
    } else invalidate();
  });

  const renderedImage = document.querySelector('#render-image');
  document.querySelector('#open-render').addEventListener('click', () => {
    if (viewer.dataset.ready !== 'true') return;
    renderedImage.src = `./scene-assets/${kind}${selected === 1 ? '-2' : ''}.jpg`;
    renderedImage.alt = `${views[selected].title}夜景渲染图`;
    clearNavigation();
    exitLook();
    guide.clear();
    renderedView.showModal();
  });
  renderedView.addEventListener('close', invalidate);
  document.addEventListener('visibilitychange', () => {
    lastTime = 0;
    if (document.hidden) { clearNavigation(); guide.clear(); }
    else invalidate();
  });
  window.addEventListener('resize', resize);
  if (document.fullscreenEnabled) {
    expand.hidden = false;
    expand.addEventListener('click', async () => {
      if (experienceCommand('fullscreen')) return;
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    });
    document.addEventListener('fullscreenchange', () => {
      expand.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
      resize();
    });
  }
  await select(0);
}

function failed(error) {
  viewer.dataset.ready = 'false';
  status.hidden = false;
  const stage = message.textContent.replace(/^(正在)|…$/g, '');
  message.textContent = stage + '失败。';
  const detail = error instanceof Error ? error.message : String(error);
  if (detail) {
    const note = document.createElement('small');
    note.textContent = detail;
    note.className = 'preview-error-detail';
    message.append(note);
  }
  retry.hidden = false;
  console.error(error);
}

open().catch(failed);
