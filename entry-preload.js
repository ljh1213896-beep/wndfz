import {cacheName} from './entry-preload-cache.js';
import {createExperienceShell} from './experience-shell.js?v=subtitle-1';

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

// Run one transfer at a time while the current screen has little rendering work.
async function warmModels(experience) {
  const cache = await openCache();
  const {modelPreloadAssets} = await import('./preview-glb.js?v=production-preload-1');
  const models = await modelPreloadAssets();
  const pending = [...models].sort((a,b) => {
    const part = path => Number(path.match(/\.(\d+)\.bin/)?.[1] ?? 0);
    return part(a.path) - part(b.path);
  });
  pending.push({path:'./plates/venice-sunset.hdr'});
  while (pending.length && !experience.hasExited()) {
    if (!experience.isPrefetchWindow()) {
      await new Promise(resolve => setTimeout(resolve,450));
      continue;
    }
    const asset = pending.shift();
    if (await cache.match(asset.path)) continue;
    const cancel = new AbortController();
    const monitor = setInterval(() => {
      if (!experience.isPrefetchWindow()) cancel.abort();
    },300);
    try {
      const response = await fetch(asset.path,{
        signal:AbortSignal.any([cancel.signal,AbortSignal.timeout(120000)]),
        priority:'low',
      });
      const length = response.headers.get('content-length');
      if (response.ok && !response.headers.get('content-type')?.includes('text/html') &&
          (!asset.bytes || !length || response.headers.has('content-encoding') ||
           Number(length) === asset.bytes)) await cache.put(asset.path,response);
    } catch {
      if (cancel.signal.aborted) pending.unshift(asset);
    } finally {
      clearInterval(monitor);
    }
  }
}

const gate = document.querySelector('#entry-preload');
const start = gate.querySelector('#prepare-entry');
const status = gate.querySelector('#entry-preload-status');
const experience = createExperienceShell(gate);
gate.hidden = false;
let warming = false;

start.addEventListener('click', () => {
  void experience.enterFullscreen();
  status.textContent = '正在准备开场画面…';
  start.disabled = true;
  experience.start();
  if (!warming) {
    warming = true;
    void warmModels(experience).catch(() => {});
  }
});
