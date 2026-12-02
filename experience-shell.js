import {musicMuted, setMusicMuted} from './experience-settings.js';
import {installRoomHandInput} from './room-hand-input.js?v=subtitle-1';

export function createExperienceShell(gate) {
  const settings = document.querySelector('#experience-settings');
  const ended = document.querySelector('#experience-ended');
  const music = settings.querySelector('[data-setting="music"]');
  const fullscreen = settings.querySelector('[data-setting="fullscreen"]');
  const notice = settings.querySelector('[role="status"]');
  const connected = new WeakSet();
  let frame, active = false, wasFullscreen = false, lastFocus;
  window.warmHouseGestureShell = true;
  const hands = installRoomHandInput({
    route: () => ({
      document: settings.open ? document : frame?.contentDocument || document,
      subtitlesDocument: settings.open ? frame?.contentDocument : null,
      paused: settings.open,
    }),
  });

  function sync() {
    music.textContent = musicMuted() ? '开启音乐' : '关闭音乐';
    fullscreen.textContent = document.fullscreenElement ? '退出全屏' : '进入全屏';
  }

  function setPaused(paused) {
    function notify(child) {
      if (!child?.defaultView) return;
      child.defaultView.dispatchEvent(new CustomEvent('warm-house-pause', {detail:paused}));
      child.querySelectorAll('iframe').forEach(nested => notify(nested.contentDocument));
    }
    notify(frame?.contentDocument);
  }

  function focusedDocument() {
    let current = document;
    while (current.activeElement?.contentDocument) current = current.activeElement.contentDocument;
    return current;
  }

  function open() {
    if (!active || settings.open) return;
    const current = focusedDocument();
    lastFocus = current.activeElement;
    current.exitPointerLock?.();
    sync();
    notice.textContent = '';
    settings.showModal();
    setPaused(true);
  }

  function resume() {
    if (!settings.open) return;
    settings.close();
    setPaused(false);
    frame?.focus();
    if (lastFocus?.isConnected) lastFocus.focus({preventScroll:true});
    lastFocus = null;
  }

  async function enterFullscreen() {
    if (document.fullscreenElement) return true;
    try {
      if (!document.fullscreenEnabled) return false;
      await document.documentElement.requestFullscreen();
      return true;
    } catch {
      return false;
    }
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (!await enterFullscreen()) {
      open();
      notice.textContent = '当前浏览器无法进入全屏。';
    }
  }

  function escape(event) {
    if (!active || event.key !== 'Escape' || event.repeat) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (settings.open) resume();
    else open();
  }

  function connect(child) {
    if (!child?.defaultView || connected.has(child)) return;
    connected.add(child);
    child.defaultView.addEventListener('keydown', escape, true);
    child.addEventListener('load', event => {
      if (event.target.tagName === 'IFRAME') connect(event.target.contentDocument);
    }, true);
    child.querySelectorAll('iframe').forEach(nested => connect(nested.contentDocument));

    // The browser may consume Escape when releasing pointer lock.
    // Track explicit releases so they do not open the settings menu.
    if (!child.exitPointerLock) return;
    const release = child.exitPointerLock.bind(child);
    let locked = Boolean(child.pointerLockElement);
    let explicitRelease = false;
    child.exitPointerLock = () => {
      explicitRelease = Boolean(child.pointerLockElement);
      return release();
    };
    child.addEventListener('pointerlockchange', () => {
      const next = Boolean(child.pointerLockElement);
      if (locked && !next && !explicitRelease && child.defaultView) open();
      locked = next;
      explicitRelease = false;
    });
  }

  function goHome() {
    active = false;
    location.assign('./prototype.html?story=opening');
  }

  function exitGame() {
    active = false;
    hands?.stop();
    settings.close();
    frame?.remove();
    lastFocus = null;
    if (document.fullscreenElement) void document.exitFullscreen();
    ended.hidden = false;
    ended.querySelector('button').focus();
    if (window.opener) window.close();
  }

  window.addEventListener('warm-house-opening-ready', event => {
    if (active || event.detail !== frame?.contentWindow) return;
    connect(frame.contentDocument);
    active = true;
    gate.hidden = true;
    frame.focus();
    frame.contentDocument.querySelector('#skip-opening')?.focus({preventScroll:true});
  });
  window.addEventListener('warm-house-opening-error', event => {
    if (event.detail !== frame?.contentWindow) return;
    active = false;
    gate.hidden = false;
    frame.remove();
    frame = null;
    gate.querySelector('#entry-preload-status').textContent = '开场画面加载失败，请重试。';
    const retry = gate.querySelector('#prepare-entry');
    retry.disabled = false;
    retry.textContent = '重新加载';
    retry.focus();
  });

  window.addEventListener('keydown', escape, true);
  window.addEventListener('warm-house-command', event => {
    if (!active) return;
    if (event.detail === 'settings') open();
    else if (event.detail === 'fullscreen') void toggleFullscreen();
    else if (event.detail === 'music') { setMusicMuted(!musicMuted()); sync(); }
    else return;
    event.preventDefault();
  });
  document.addEventListener('fullscreenchange', () => {
    const nowFullscreen = Boolean(document.fullscreenElement);
    if (wasFullscreen && !nowFullscreen) open();
    wasFullscreen = nowFullscreen;
    sync();
  });
  settings.addEventListener('cancel', event => {
    event.preventDefault();
    resume();
  });
  settings.addEventListener('click', event => {
    switch (event.target.closest('[data-setting]')?.dataset.setting) {
      case 'resume': resume(); break;
      case 'music': setMusicMuted(!musicMuted()); sync(); break;
      case 'fullscreen': void toggleFullscreen(); break;
      case 'home': goHome(); break;
      case 'exit': exitGame(); break;
    }
  });
  ended.querySelector('button').addEventListener('click', goHome);

  function start() {
    if (frame) return;
    frame = document.createElement('iframe');
    frame.id = 'experience-frame';
    frame.title = '温暖的房子';
    frame.src = location.href;
    frame.addEventListener('load', () => {
      connect(frame.contentDocument);
      if (active && settings.open) setPaused(true);
    });
    document.body.append(frame);
  }

  function isPrefetchWindow() {
    if (!active || settings.open || document.hidden) return false;
    const child = frame?.contentDocument;
    if (!child) return false;
    return new URLSearchParams(child.location.search).get('story') === 'rooms' ||
      Boolean(child.querySelector('#film-opening:not([hidden]), #childhood-game[open] .chapter-intro'));
  }

  return {enterFullscreen, start, isPrefetchWindow, hasExited:() => !ended.hidden};
}
