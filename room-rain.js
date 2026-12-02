export function createRoomRain() {
  const control = document.querySelector('#toggle-rain');
  const music = document.querySelector('#music-player');
  const audio = new Audio('./plates/room-rain.mp3');
  audio.loop = true;
  audio.preload = 'none';
  audio.volume = .42;
  let enabled = true;
  let ready = false;
  let pending = false;

  function sync() {
    if (!ready || !enabled || document.hidden) {
      audio.pause();
    } else if (audio.paused && !pending) {
      pending = true;
      audio.play().catch(() => {}).finally(() => { pending = false; });
    }
  }

  control.hidden = false;
  control.addEventListener('click', () => {
    enabled = !enabled;
    control.setAttribute('aria-pressed', String(enabled));
    sync();
  });
  new MutationObserver(() => {
    audio.volume = music.dataset.playing === 'true' ? .15 : .42;
  }).observe(music, {attributes:true, attributeFilter:['data-playing']});
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => audio.pause());
  window.addEventListener('pageshow', sync);
  document.addEventListener('pointerdown', event => {
    if (!control.contains(event.target)) sync();
  }, {capture:true});
  document.addEventListener('keydown', event => {
    if (event.target !== control) sync();
  }, {capture:true});
  return {
    start() {
      ready = true;
      sync();
    },
    stop() {
      ready = false;
      sync();
    },
  };
}
