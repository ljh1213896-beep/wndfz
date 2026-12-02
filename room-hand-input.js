import {createGestureScenes} from './gesture-scenes.js?v=themed-hands-1';
import {createWaterRingHands} from './water-ring-hand-input.js?v=dual-hand-1';
import {handPose, createHandPoseState} from './hand-poses.js?v=themed-hands-1';
import {createPinchTracker} from './pinch-tracking.js';

const assets = new URL('./hand-tracking/', import.meta.url);
const preference = 'warm-house-gesture-enabled';
const sides = ['left', 'right'];
const pumpHelp = '左手捏合压左泵，右手压右泵。捏得越紧、越久，水流越强。';
const roomHelp = '用右手食指指向。张掌环顾，握拳暂锁手势。';
const subtitleScreens = [
  '#film-opening:not([hidden])',
  '#viewer:not([hidden]) #story-transition:not([hidden])',
  '#childhood-game[open] .chapter-intro',
  '#childhood-game[open] .sleep-caption.visible',
  '#film-ending:not([hidden])',
].join(', ');

function hasSubtitleScreen(doc) {
  return Boolean(doc?.querySelector(subtitleScreens));
}

function detectedHands(result) {
  const found = {};
  result.landmarks.forEach((landmarks, index) => {
    const label = (result.handedness || result.handednesses)?.[index]?.[0];
    const side = label?.categoryName?.toLowerCase();
    if (!sides.includes(side) || label.score < .65 || label.score <= (found[side]?.score ?? 0)) return;
    const measurement = measureHand(landmarks);
    if (measurement) found[side] = {landmarks, measurement, score:label.score};
  });
  return found;
}

function measureHand(landmarks) {
  if (!landmarks) return null;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const scale = distance(landmarks[0], landmarks[9]);
  if (scale < .025) return null;
  const clamp = value => Math.max(0, Math.min(1, value));
  const ratio = distance(landmarks[8], landmarks[4]) / scale;
  return {
    x: clamp(1 - landmarks[8].x),
    y: clamp(landmarks[8].y),
    ratio,
    pose: handPose(landmarks,scale,ratio),
    palm: {
      x:clamp(1-(landmarks[0].x+landmarks[9].x)*.5),
      y:clamp((landmarks[0].y+landmarks[9].y)*.5),
    },
  };
}

export function installRoomHandInput({toolbar, route = () => ({document})} = {}) {
  if (!window.isSecureContext) return;
  const scenes = createGestureScenes(document);
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = new URL('./gesture-camera.css?v=subtitle-1', import.meta.url);
  document.head.append(style);

  const button = document.createElement('button');
  button.className = 'preview-button hand-mode-button';
  button.type = 'button';
  button.textContent = '开启手势';
  button.setAttribute('aria-pressed', 'false');
  (toolbar?.querySelector('.control-buttons') || document.body).append(button);
  if (!toolbar) button.classList.add('hand-mode-floating');

  const status = document.createElement('p');
  status.className = 'hand-input-status';
  status.setAttribute('role', 'status');
  status.hidden = true;
  (toolbar || document.body).append(status);
  if (!toolbar) status.classList.add('hand-status-floating');

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;

  const panel = document.createElement('aside');
  panel.className = 'hand-camera-panel';
  panel.setAttribute('aria-label', '摄像头手势引导');
  panel.hidden = true;
  const heading = document.createElement('h2');
  heading.textContent = '手势引导';
  const close = document.createElement('button');
  close.type = 'button';
  close.textContent = '关闭手势';
  close.className = 'hand-camera-close';
  close.addEventListener('click', () => stop('手势已关闭。'));
  const header = document.createElement('div');
  header.className = 'hand-camera-heading';
  header.append(heading, close);
  const cameraFrame = document.createElement('div');
  cameraFrame.className = 'hand-camera-frame';
  cameraFrame.setAttribute('aria-hidden', 'true');
  const fingertips = Object.fromEntries(sides.map(side => [side, ['index', 'thumb'].map(finger => {
    const marker = document.createElement('span');
    marker.className = 'hand-camera-fingertip';
    marker.dataset.finger = finger;
    marker.dataset.hand = side;
    marker.hidden = true;
    return marker;
  })]));
  const pumpLevels = document.createElement('div');
  pumpLevels.className = 'hand-camera-pumps';
  pumpLevels.hidden = true;
  const meters = Object.fromEntries(sides.map((side, index) => {
    const label = document.createElement('label');
    label.textContent = index === 0 ? '左手' : '右手';
    label.dataset.hand = side;
    const meter = document.createElement('meter');
    meter.min = 0;
    meter.max = 1.75;
    meter.value = 0;
    label.append(meter);
    pumpLevels.append(label);
    return [side, meter];
  }));
  const water = createWaterRingHands(meters);
  const guide = document.createElement('p');
  guide.setAttribute('role', 'status');
  cameraFrame.append(video, ...fingertips.left, ...fingertips.right);
  panel.append(header, cameraFrame, pumpLevels, guide);
  document.body.append(panel);
  let trackerLoad, session, cursorDocument;

  function showCursor(point, theme, active) {
    const next = point?.target?.ownerDocument;
    if (cursorDocument !== next) {
      cursorDocument?.defaultView?.dispatchEvent(new CustomEvent('warm-house-gesture-cursor'));
    }
    cursorDocument = next;
    cursorDocument?.defaultView?.dispatchEvent(new CustomEvent('warm-house-gesture-cursor', {
      detail:{...point,theme,active},
    }));
  }

  function place(host, current) {
    const parent = host?.isConnected ? host : document.body;
    if (panel.parentElement !== parent) parent.append(panel);
    panel.toggleAttribute('data-over-scene', Boolean(host || current.document?.querySelector('#childhood-game[open], #film-ending')));
    panel.toggleAttribute('data-subtitle-screen', hasSubtitleScreen(current.document) ||
      hasSubtitleScreen(current.subtitlesDocument));
  }

  function activeRoute() {
    const current = route();
    const dialog = current.document === document
      ? [...document.querySelectorAll('dialog[open]')].find(element => element.matches(':modal')) : null;
    place(dialog, current);
    return current;
  }

  function report(message) {
    const output = panel.hidden ? status : guide;
    output.hidden = false;
    if (output.textContent !== message) output.textContent = message;
  }

  function showFingertips(side, landmarks) {
    fingertips[side].forEach((marker, index) => {
      const point = landmarks?.[index === 0 ? 8 : 4];
      marker.hidden = !point;
      if (!point) return;
      marker.style.left = (1 - point.x) * 100 + '%';
      marker.style.top = point.y * 100 + '%';
    });
  }

  function waterActive(currentRoute) {
    const playing = water.select(currentRoute);
    if (pumpLevels.hidden === playing) {
      pumpLevels.hidden = !playing;
      report(playing ? pumpHelp : roomHelp);
    }
    return playing;
  }

  function resetHands(current) {
    scenes.cancel();
    water.clear();
    showCursor();
    current.confirmedPinch = false;
    current.lastFrameAt = undefined;
    for (const side of sides) {
      const hand = current.hands[side];
      hand.tracking.reset();
      hand.pose?.reset();
      panel.removeAttribute('data-pinching-' + side);
      showFingertips(side);
    }
  }

  function stop(message, leaving = false) {
    const previous = session;
    session = null;
    if (!leaving) sessionStorage.removeItem(preference);
    if (previous) {
      resetHands(previous);
      cancelAnimationFrame(previous.frame);
      previous.stream?.getTracks().forEach(track => track.stop());
    }
    video.srcObject = null;
    panel.hidden = true;
    pumpLevels.hidden = true;
    button.textContent = '开启手势';
    button.hidden = false;
    button.setAttribute('aria-pressed', 'false');
    if (message) report(message);
  }

  function updateHand(current, side, detection, now, currentRoute, playing) {
    const hand = current.hands[side];
    const measurement = detection?.measurement;
    const state = hand.tracking.update(measurement);
    hand.pose?.sample(measurement,now);
    showFingertips(side,detection?.landmarks);
    if (!state) return;
    if (!state.tracked) {
      water.input(side, null);
      panel.removeAttribute('data-pinching-' + side);
      if (side === 'right') {
        scenes.cancel();
        showCursor();
        hand.pose.reset();
        current.confirmedPinch = false;
        report(playing ? pumpHelp : roomHelp);
      }
      return;
    }

    panel.toggleAttribute('data-pinching-' + side, Boolean(state.held));
    if (side === 'left') {
      water.input(side, state, measurement.ratio);
      return;
    }
    const gesture = hand.pose.input(state,now,playing);
    const result = scenes.input(gesture, currentRoute);
    water.input(side, state, measurement.ratio, result.target);
    showCursor(result.cursor,result.cursorTheme,result.target || gesture.held || gesture.openPalm);
    if (!gesture.held || gesture.fist || gesture.victory) current.confirmedPinch = false;
    if (result.triggered) {
      current.confirmedPinch = true;
    }
    report(current.confirmedPinch ? '已确认，松开拇指和食指。' : result.hint);
  }

  function loadTracker() {
    trackerLoad ??= (async () => {
      const {FilesetResolver, HandLandmarker} = await import(new URL('vision_bundle.mjs', assets));
      const files = await FilesetResolver.forVisionTasks(new URL('wasm', assets).href);
      return HandLandmarker.createFromOptions(files, {
        baseOptions: {modelAssetPath: new URL('hand_landmarker.task', assets).href},
        runningMode: 'VIDEO',
        numHands: 2,
      });
    })().catch(error => {
      trackerLoad = null;
      throw error;
    });
    return trackerLoad;
  }

  async function startCamera(current) {
    try {
      const tracker = await loadTracker();
      if (session !== current) return;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 30, max: 30}},
        audio: false,
      });
      if (session !== current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      current.stream = stream;
      for (const track of stream.getVideoTracks()) track.addEventListener('ended', () => {
        if (session === current) stop('摄像头已断开。');
      });
      video.srcObject = stream;
      await video.play();
      if (session !== current) return;
      cameraFrame.style.aspectRatio = video.videoWidth + ' / ' + video.videoHeight;
      status.hidden = true;
      activeRoute();
      panel.hidden = false;
      button.hidden = true;
      button.setAttribute('aria-pressed', 'true');
      sessionStorage.setItem(preference, 'true');
      report(roomHelp);

      function sample(now) {
        if (session !== current) return;
        try {
          const currentRoute = activeRoute();
          if (current.lastFrameAt !== undefined && now-current.lastFrameAt > 450) {
            resetHands(current);
            report('摄像头画面暂时中断。');
          }
          if (!document.hidden && video.readyState >= 2 && video.currentTime !== current.videoTime) {
            const playing = waterActive(currentRoute);
            if (current.lastFrameAt === undefined) report(playing ? pumpHelp : roomHelp);
            current.videoTime = video.currentTime;
            current.lastFrameAt = now;
            const found = detectedHands(tracker.detectForVideo(video, now));
            for (const side of sides) {
              const detection = side === 'right' || playing ? found[side] : null;
              updateHand(current,side,detection,now,currentRoute,playing);
            }
          }
        } catch (error) {
          stop('手部识别已停止。' + error.message);
          return;
        }
        current.frame = requestAnimationFrame(sample);
      }
      current.frame = requestAnimationFrame(sample);
    } catch (error) {
      if (session !== current) return;
      if (error.name === 'NotReadableError') {
        stop('摄像头无法取帧。关闭占用摄像头的页面或应用后，再试一次。');
      } else if (error.name === 'NotAllowedError') {
        stop('浏览器未允许摄像头。请在站点权限中允许后重试。');
      } else {
        stop('无法启动摄像头或手部模型。' + error.message);
      }
    }
  }

  function start() {
    if (!navigator.mediaDevices?.getUserMedia) {
      report('当前浏览器无法访问摄像头。');
      return;
    }
    report('正在加载本地手势模型并开启摄像头。');
    button.textContent = '取消手势';
    const hands = Object.fromEntries(sides.map(side => [
      side, {tracking:createPinchTracker(), pose:side === 'right' ? createHandPoseState() : null},
    ]));
    const current = {hands};
    session = current;
    void startCamera(current);
  }

  button.addEventListener('click', () => {
    if (session) stop('手势已关闭。');
    else start();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && session) {
      resetHands(session);
    }
  });
  window.addEventListener('pagehide', () => stop(undefined, true));
  window.addEventListener('pageshow', event => {
    if (event.persisted && !session && sessionStorage.getItem(preference)) start();
  });
  if (sessionStorage.getItem(preference)) start();
  return {stop};
}
