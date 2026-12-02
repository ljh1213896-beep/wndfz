import {syncExperienceMusic} from './experience-settings.js';

const fadeDuration = 2400;
const interludeDuration = 10000;
const creditsDuration = 24000;

export async function loadCredits(url) {
  const response = await fetch(url, {cache:'no-cache'});
  if (!response.ok) throw new Error('Credits request failed: '+response.status);
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const root = page.querySelector('#film-ending');
  if (!root) throw new Error('Credits markup missing');
  return document.importNode(root,true);
}

export function startCredits(root, {room, audio = new Audio('./房子.mp3')} = {}) {
  syncExperienceMusic(audio);
  const reel = root.querySelector('#credits-roll');
  const windowFrame = root.querySelector('#credits-window');
  const skip = root.querySelector('#skip-credits');
  const end = root.querySelector('#credits-end');
  const interlude = root.querySelector('#credits-interlude');
  const replay = root.querySelector('#replay-route');
  const resume = root.querySelector('#resume-ending-audio');
  if (['rural','town'].includes(room)) replay.href = './prototype.html?story=opening&room='+room;
  const baseVolume = audio.volume;
  let phase = 'credits';
  let scroll, timer;

  function setPhase(next) {
    root.dataset.phase = phase = next;
    resume.hidden = true;
  }

  function playSong() {
    if (!audio.paused) return;
    const startedIn = phase;
    audio.play().then(() => {
      if (phase === startedIn) resume.hidden = true;
    }, () => {
      if (phase !== startedIn) return;
      resume.textContent = phase === 'window' ? '播放《房子》尾段' : '播放《房子》';
      resume.hidden = false;
    });
  }

  function showWindow() {
    if (phase !== 'interlude') return;
    setPhase('window');
    interlude.hidden = true;
    end.hidden = false;
    audio.loop = false;
    audio.src = root.dataset.songTail;
    audio.volume = baseVolume;
    window.scrollTo(0, 0);
    replay.focus({preventScroll:true});
    playSong();
  }

  function finishCredits() {
    if (phase !== 'credits') return;
    setPhase('fading');
    window.clearTimeout(timer);
    scroll?.pause();
    skip.hidden = true;
    const start = performance.now();
    const volume = audio.volume;
    function fade(now) {
      const progress = Math.max(0, Math.min(1, (now-start)/fadeDuration));
      const level = 1-progress;
      windowFrame.style.opacity = level;
      audio.volume = volume*level;
      if (progress < 1) {
        requestAnimationFrame(fade);
      } else {
        audio.pause();
        windowFrame.hidden = true;
        scroll?.cancel();
        setPhase('interlude');
        interlude.hidden = false;
        window.scrollTo(0, 0);
        window.setTimeout(showWindow, interludeDuration);
      }
    }
    requestAnimationFrame(fade);
  }

  skip.addEventListener('click',finishCredits);
  resume.addEventListener('click',playSong);
  setPhase('credits');
  audio.loop = true;
  playSong();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    skip.textContent = '结束字幕';
    timer = window.setTimeout(finishCredits, creditsDuration);
  } else {
    scroll = reel.animate([
      {transform:'translateY(100dvh)'},
      {transform:'translateY(-100%)'},
    ], {duration:creditsDuration, easing:'linear', fill:'both'});
    scroll.onfinish = finishCredits;
  }
}
