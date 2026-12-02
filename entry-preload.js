import {cacheName} from './entry-preload-cache.js';
import {createExperienceShell} from './experience-shell.js?v=2';

const openingAssets = [
  './theatre.js?v=experience-1',
  './sculpture.js?v=dream-chapters-1',
  './vendor/three.module.min.js',
  './vendor/OrbitControls.js',
  './scene-assets/rural.jpg',
  './scene-assets/room-field.png',
  './plates/office.jpg',
  './plates/office-field.png',
  './plates/bird.webp',
  './plates/box.webp',
  './plates/office-clean.png',
  './scene-assets/ppt-looking-back.jpg',
  './scene-assets/kraft-grain.webp',
  './plates/venice-sunset.hdr',
  './plates/crt-test-signal.png',
  './scene-assets/solar-loading-ui.webp',
  './vendor/water-ring/WaterRingGame3.glb',
  './vendor/water-ring/NormalMap.png',
  './vendor/water-ring/RoughnessMap.png',
];

async function openCache() {
  if (!navigator.serviceWorker || !window.caches) throw new Error('Preload cache unavailable');
  await navigator.serviceWorker.register('./entry-preload-worker.js', {type:'module'});
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve, reject) => {
      const onChange = () => {
        if (navigator.serviceWorker.controller) {
          clearTimeout(timer);
          navigator.serviceWorker.removeEventListener('controllerchange', onChange);
          resolve();
        }
      };
      const timer = setTimeout(() => {
        navigator.serviceWorker.removeEventListener('controllerchange', onChange);
        reject(new Error('Preload cache activation timed out'));
      }, 8000);
      navigator.serviceWorker.addEventListener('controllerchange', onChange);
      onChange();
    });
  }
  return caches.open(cacheName);
}

async function preload(report) {
  const cache = await openCache();
  const {modelPreloadAssets} = await import('./preview-glb.js?v=production-preload-1');
  const models = await modelPreloadAssets();
  const assets = [...openingAssets.map(path => ({path})), ...models];
  const size = Math.round(models.reduce((sum, asset) => sum + asset.bytes, 0) / 1048576);
  let next = 0, completed = 0;
  const cancel = new AbortController();
  report(completed, assets.length, size);
  const workers = Array.from({length:3}, async () => {
    while (next < assets.length && !cancel.signal.aborted) {
      const {path, bytes} = assets[next++];
      const saved = await cache.match(path);
      if (!saved) {
        const response = await fetch(path, {
          signal:AbortSignal.any([cancel.signal, AbortSignal.timeout(120000)]),
        });
        const length = response.headers.get('content-length');
        const type = response.headers.get('content-type') || '';
        if (!response.ok || type.includes('text/html') ||
            (bytes && length && !response.headers.has('content-encoding') && Number(length) !== bytes)) {
          throw new Error('Asset could not be prepared: '+path);
        }
        await cache.put(path, response);
      }
      report(++completed, assets.length, size);
    }
  });
  try {
    await Promise.all(workers);
  } catch (error) {
    cancel.abort();
    await Promise.allSettled(workers);
    throw error;
  }
}

const gate = document.querySelector('#entry-preload');
const start = gate.querySelector('#prepare-entry');
const direct = gate.querySelector('#enter-without-preload');
const status = gate.querySelector('#entry-preload-status');
const progress = gate.querySelector('progress');
const experience = createExperienceShell(gate);
gate.hidden = false;

function enter() {
  progress.hidden = true;
  status.textContent = '正在准备开场画面…';
  start.disabled = true;
  direct.hidden = true;
  experience.start();
}

start.addEventListener('click', async () => {
  void experience.enterFullscreen();
  start.disabled = true;
  direct.hidden = true;
  status.textContent = '正在准备资源…';
  progress.hidden = false;
  progress.removeAttribute('value');
  try {
    await preload((done, total, size) => {
      progress.max = total;
      progress.value = done;
      status.textContent = `已准备 ${done} / ${total} 项资源 · 房间模型约 ${size} MiB`;
    });
  } catch {
    progress.hidden = true;
    status.textContent = '预加载未完成。可以重试，也可以直接进入作品。';
    start.textContent = '重新加载';
    start.disabled = false;
    direct.hidden = false;
    start.focus({preventScroll:true});
    return;
  }
  enter();
});
direct.addEventListener('click', () => {
  void experience.enterFullscreen();
  enter();
});
