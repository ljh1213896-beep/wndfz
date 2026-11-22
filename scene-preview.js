import * as T from 'three';
import {OrbitControls} from './vendor/OrbitControls.js';
import {loadPreview} from './preview-glb.js?v=performance-1';
import {createContactShading, createPreviewLighting} from './preview-lighting.js';
import {alignRoomPlants, createRoomScreens} from './room-screens.js?v=crt-signal-2';
import {createRoomParticles} from './room-particles.js?v=performance-1';
import {createMusicMemory} from './music-memory.js?v=film-1';
import {createMemoryFlow} from './memory-flow.js';
import {createRoomInteractions} from './room-interactions.js?v=film-2';

const query = new URLSearchParams(location.search);
const kind = query.get('scene');
const town = kind === 'town';
const storyVisit = query.get('story') === 'room';
const canvas = document.querySelector('#preview-canvas');
const title = document.querySelector('#scene-title');
const status = document.querySelector('#preview-status');
const message = document.querySelector('#preview-message');
const retry = document.querySelector('#retry-preview');
const viewButtons = document.querySelector('#scene-views');
const toolbar = document.querySelector('#viewer-controls');
const expand = document.querySelector('#expand');
const viewer = document.querySelector('#viewer');
const label = town ? 'Urban' : 'Rural';

title.textContent = `${label} · 夜景`;
document.title = `${label}夜景 · 温暖的房子`;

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
  const room = town ? '城镇' : '农村';
  message.textContent = `正在连接${room}模型…`;
  let lastPercent = -1;
  function showDownloadProgress(bytes, total) {
    const percent = Math.floor(bytes / total * 100);
    if (percent === lastPercent) return;
    lastPercent = percent;
    message.textContent = percent === 100 ? '正在准备三维场景…'
      : `正在下载${room}模型 ${percent}%（约 ${Math.round(total / 1_000_000)} MB）…`;
  }
  const setup = loadSettings('night-rig');
  const [model, lightRoom, rig, bindings] = await Promise.all([
    setup.then(profile => loadPreview(
      `./scene-assets/${kind}.glb`, Math.min(8, renderer.capabilities.getMaxAnisotropy()),
      profile.surfaces[kind], showDownloadProgress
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
  const flow = createMemoryFlow(overlay, shading.depth, drawingSize, reducedMotion);
  // D5 rectangle light cards are authoring guides, drawn as opaque faces in the GLB.
  model.root.traverse(object => {
    if (object.name.startsWith('D5RenderLight.')) object.visible = false;
  });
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
  const vignette = document.querySelector('#object-memory');
  const memoryCounter = document.querySelector('#memory-progress');
  const endOfVisit = document.querySelector('#continue-story');
  const collection = bindings[kind].map(() => new Set());
  const required = bindings[kind].map(spec => ['music', 'crane', 'lamp', ...(spec.fan ? ['fan'] : []), ...(spec.tea ? ['tea'] : [])]);
  const memoryLines = {
    crane: ['纸做的远方', '那时候，一张纸就够了。对折两次，就有什么替我们飞过了窗。'],
    tea: ['杯沿的温度', '有人把杯子推到我面前，说，慢一点，别烫着。后来我才知道，那句话可以暖很久。'],
    fan: ['夏天有自己的声音', '旧风扇一格一格地转。窗外的蝉叫得很久，而我们有一整个下午。'],
    lamp: ['为你留的一盏灯', '小时候回家，总有一扇窗认得我。后来夜路很长，我也学着为自己留一盏灯。'],
  };
  const memory = createMusicMemory({reducedMotion, onClose: viewed => {
    if (viewed && storyVisit) collect('music');
    invalidate();
  }});
  let camera, controls, selected, loadNumber = 0;
  let dirty = true, request = 0, lastTime = 0, motion, previousView;
  const keys = new Set();
  const lookDelta = new T.Vector2();
  const look = new T.Spherical();
  const lookDirection = new T.Vector3();
  const freeLook = document.querySelector('#free-look');
  const reticle = document.querySelector('#look-reticle');
  const previewHelp = document.querySelector('#preview-help');
  const supportsLook = typeof canvas.requestPointerLock === 'function';
  const locked = () => document.pointerLockElement === canvas;
  const translation = new T.Vector3(), walkVelocity = new T.Vector3();
  const forward = new T.Vector3(), right = new T.Vector3();
  let wheelRemaining = 0, orbitUntil = 0;
  const actions = createRoomInteractions({
    model, scene, particles, flow, reducedMotion, focus, returnView, invalidate, openMemory,
    openObjectMemory: storyVisit ? openObjectMemory : null,
  });
  let cloudMode = !reducedMotion;
  let cloudAvailable = true;

  function updateCollection() {
    if (!storyVisit) return;
    const total = required.flat().length;
    const count = collection.reduce((sum, items) => sum + items.size, 0);
    memoryCounter.hidden = false;
    memoryCounter.textContent = `回忆 ${count} / ${total}`;
    memoryCounter.dataset.complete = String(count === total);
    endOfVisit.disabled = count !== total;
    endOfVisit.title = count === total ? '进入结尾' : '收集完这条路线上的回忆后解锁';
  }

  function collect(id) {
    if (!required[selected].includes(id)) return;
    collection[selected].add(id);
    actions.refreshCollection();
    updateCollection();
  }

  function openObjectMemory(id, label) {
    exitLook();
    clearNavigation();
    const [heading, line] = memoryLines[id];
    vignette.dataset.object = id;
    vignette.querySelector('.object-memory-name').textContent = label;
    vignette.querySelector('h2').textContent = heading;
    vignette.querySelector('.object-memory-line').textContent = line;
    vignette.showModal();
  }

  vignette.addEventListener('close', () => {
    if (vignette.returnValue === 'collect') collect(vignette.dataset.object);
    vignette.returnValue = '';
    invalidate();
  });

  function openMemory() {
    exitLook();
    clearNavigation();
    clearOrbit();
    particles.leave();
    lastTime = 0;
    memory.show();
  }

  function schedule() {
    if (!request && viewer.dataset.ready === 'true' && !document.hidden && !renderedView.open && !memory.open && !vignette.open) {
      request = requestAnimationFrame(frame);
    }
  }

  function invalidate() {
    dirty = true;
    schedule();
  }

  function frame(ms) {
    request = 0;
    if (viewer.dataset.ready !== 'true' || document.hidden || renderedView.open || memory.open || vignette.open) {
      lastTime = 0;
      return;
    }
    if (lastTime && ms - lastTime < (locked() && lookDelta.lengthSq() > 1e-8 ? 15 : 31)) { schedule(); return; }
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
      updateFreeLook(dt);
      updateNavigation(dt);
    }
    controls.update();
    const signalChanged = roomScreens.update(ms);
    const {changed: moving, redraw} = actions.update(Math.min(.33, elapsed), camera);
    const previousPresentation = particles.presentation;
    particles.update(dt);
    const refresh = dirty || moving;
    const present = particles.presentation;
    if (refresh || signalChanged || redraw || particles.active || present !== previousPresentation) {
      if (refresh) particles.sync(camera);
      shading.render(scene, camera, refresh || signalChanged, overlay, present);
      if (refresh) actions.positionHotspots(camera);
      dirty = false;
    }
    if (motion || moving || particles.active || actions.active || roomScreens.active || keys.size || lookDelta.lengthSq() > 1e-8 ||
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

  function focus(eye, target) {
    previousView ??= {position: camera.position.clone(), target: controls.target.clone(), shift: camera.filmOffset, zoom: camera.zoom};
    moveTo(new T.Vector3(...eye), target, viewer.clientWidth > 720 ? 5 : 0);
  }

  function returnView() {
    if (previousView) {
      moveTo(previousView.position, previousView.target, previousView.shift, previousView.zoom);
      previousView = null;
    }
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

  function defaultPose(view) {
    const position = new T.Vector3(...view.eye), target = new T.Vector3(...view.target);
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
      : supportsLook && !lockFailed ? '鼠标漫游：点击画面空处进入' : '拖动旋转';
    const sceneHint = cloudAvailable ? '' : '点云暂不可用，已打开写实视图 · ';
    previewHelp.textContent = sceneHint + navigation + ' · WASD 移动 · Q 上升 / E 下降';
  }

  function enterLook() {
    if (!supportsLook || locked() || viewer.dataset.ready !== 'true') return;
    try {
      canvas.requestPointerLock()?.catch(() => updateLookHint(true));
    } catch {
      updateLookHint(true);
    }
  }

  function updateFreeLook(dt) {
    if (!locked() || lookDelta.lengthSq() <= 1e-8) return;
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
    translation.y = Number(keys.has('KeyQ')) - Number(keys.has('KeyE'));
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
      if (camera.isOrthographicCamera) {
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
    motion = previousView = null;
    camera = view.height
      ? new T.OrthographicCamera(-view.height / 2, view.height / 2, view.height / 2, -view.height / 2, .025, 250)
      : new T.PerspectiveCamera(view.fov, 1, .025, 250);
    const {position, target} = defaultPose(view);
    camera.position.copy(position);
    if (view.height && view.up) camera.up.fromArray(view.up);
    controls = new OrbitControls(camera, canvas);
    controls.target.copy(target);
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

  async function select(index, updateUrl = false) {
    exitLook();
    const load = ++loadNumber;
    selected = index;
    const view = views[index];
    viewer.dataset.ready = 'false';
    lastTime = 0;
    clearNavigation();
    actions.reset();
    status.hidden = false;
    retry.hidden = true;
    message.textContent = '正在准备当前机位的贴图…';
    if (town) {
      title.textContent = `Urban · 场景${index === 0 ? '一' : '二'} · 夜景`;
      [...viewButtons.children].forEach((button, i) => button.setAttribute('aria-pressed', i === index));
      for (const [child, side] of sides) child.visible = side === view.side;
      if (updateUrl) {
        query.set('view', index + 1);
        history.replaceState(null, '', `?${query}`);
      }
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
    const {switches, surfaces} = lightRoom(view);
    const room = bindings[kind][index];
    actions.setRoom(room, view, switches, collection[index]);
    updateCollection();
    const displayRoots = roomScreens.select(index);
    message.textContent = '正在生成场景点云…';
    try {
      particles.setRoom(model.root, view, room.tea, [...actions.particleRoots, ...surfaces, ...displayRoots]);
      if (!cloudAvailable) setCloudMode(!reducedMotion);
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
  }

  if (town) {
    views.forEach((_, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'preview-button';
      button.textContent = index === 0 ? '场景一' : '场景二';
      button.addEventListener('click', () => select(index, true).catch(failed));
      viewButtons.append(button);
    });
  }
  document.querySelector('#reset-view').addEventListener('click', () => {
    if (viewer.dataset.ready === 'true') {
      const {position, target} = defaultPose(views[selected]);
      previousView = null;
      moveTo(position, target);
    }
  });
  endOfVisit.hidden = !storyVisit;
  const transition = document.querySelector('#story-transition');
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return;
    updateCollection();
    transition.hidden = true;
    invalidate();
  });
  endOfVisit.addEventListener('click', () => {
    if (viewer.dataset.ready !== 'true' || endOfVisit.disabled) return;
    endOfVisit.disabled = true;
    exitLook();
    clearNavigation();
    motion = null;
    transition.hidden = false;
    if (cloudAvailable && !reducedMotion) {
      setCloudMode(true);
      particles.scatterAll();
    }
    schedule();
    window.setTimeout(() => {
      const next = new URL('./credits.html', location.href);
      next.searchParams.set('room', kind);
      location.assign(next);
    }, cloudAvailable && !reducedMotion ? 2500 : 950);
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
  const pointer = new T.Vector2();
  let press;
  freeLook.hidden = !supportsLook;
  freeLook.addEventListener('click', enterLook);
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
    freeLook.setAttribute('aria-pressed', String(engaged));
    updateLookHint();
    invalidate();
  });
  document.addEventListener('mousemove', event => {
    if (!locked()) return;
    const sensitivity = .00126;
    lookDelta.x = T.MathUtils.clamp(lookDelta.x + event.movementX*sensitivity, -1.2, 1.2);
    lookDelta.y = T.MathUtils.clamp(lookDelta.y + event.movementY*sensitivity, -1.2, 1.2);
    schedule();
  }, {passive: true});
  function pointFrom(event) {
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    return pointer;
  }
  canvas.addEventListener('pointerdown', event => {
    if (locked() || viewer.dataset.ready !== 'true' || event.button !== 0) return;
    motion = null;
    press = {id: event.pointerId, x: event.clientX, y: event.clientY};
    particles.move(pointFrom(event));
    schedule();
  });
  canvas.addEventListener('pointermove', event => {
    if (locked() || viewer.dataset.ready !== 'true') return;
    particles.move(pointFrom(event));
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) press = null;
    schedule();
  }, {passive: true});
  canvas.addEventListener('pointerup', event => {
    if (event.button === 0 && viewer.dataset.ready === 'true') {
      if (locked() || press?.id === event.pointerId) {
        camera.updateMatrixWorld();
        raycaster.setFromCamera(locked() ? pointer.set(0, 0) : pointFrom(event), camera);
        if (!actions.pick(raycaster.ray) && event.pointerType === 'mouse') enterLook();
      }
    }
    if (event.pointerType !== 'mouse') particles.leave();
    press = null;
  });
  canvas.addEventListener('pointercancel', () => { press = null; particles.leave(); });
  canvas.addEventListener('pointerleave', () => { particles.leave(); schedule(); });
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
    if (!movementCodes.has(event.code) || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.('input, textarea, select, [contenteditable]') ||
        viewer.dataset.ready !== 'true' || renderedView.open || memory.open || vignette.open) return;
    event.preventDefault();
    motion = null;
    keys.add(event.code);
    schedule();
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => { exitLook(); clearNavigation(); });

  const renderedImage = document.querySelector('#render-image');
  document.querySelector('#open-render').addEventListener('click', () => {
    if (viewer.dataset.ready !== 'true') return;
    renderedImage.src = `./scene-assets/${kind}${selected === 1 ? '-2' : ''}.jpg`;
    renderedImage.alt = `${views[selected].title}夜景渲染图`;
    clearNavigation();
    exitLook();
    renderedView.showModal();
  });
  renderedView.addEventListener('close', invalidate);
  document.addEventListener('visibilitychange', () => {
    lastTime = 0;
    if (document.hidden) clearNavigation();
    else invalidate();
  });
  window.addEventListener('resize', resize);
  if (document.fullscreenEnabled) {
    expand.hidden = false;
    expand.addEventListener('click', async () => {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await viewer.requestFullscreen();
    });
    document.addEventListener('fullscreenchange', () => {
      expand.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
      resize();
    });
  }
  await select(town && query.get('view') === '2' ? 1 : 0);
}

function failed(error) {
  viewer.dataset.ready = 'false';
  status.hidden = false;
  message.textContent = '暂时无法加载场景。';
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
