import * as THREE from 'three';
import { U, setEnv } from './core/env.js';
import { Pipeline } from './core/pipeline.js';
import { Sky, skyUniforms } from './world/sky.js';
import { buildWorld } from './world/world.js';
import { Film } from './film/timeline.js';

THREE.ColorManagement.enabled = false;

const params = new URLSearchParams(location.search);
const CAPTURE = params.has('capture');
const QUALITY = {
  film: { name: 'film', msaa: 4, shadowSize: 4096, kuwahara: 5.0, skyLayers: 4, pad: 32, reflScale: 0.5, density: 1 },
  high: { name: 'high', msaa: 4, shadowSize: 4096, kuwahara: 4.0, skyLayers: 4, pad: 0, reflScale: 0.5, density: 0.6 },
  live: { name: 'live', msaa: 2, shadowSize: 2048, kuwahara: 0, skyLayers: 3, pad: 0, reflScale: 0.35, density: 0.3 },
};
const quality = QUALITY[params.get('q') || (CAPTURE ? 'film' : 'live')] || QUALITY.live;

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(1);
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.3, 4000);
const pipeline = new Pipeline(renderer, quality);
const sky = new Sky(renderer);
const only = params.get('parts') ? params.get('parts').split(',') : null;
const world = await buildWorld({ scene, pipeline, quality, renderer, only, ferrisWheel: false });
const film = new Film(world);

const gl = renderer.getContext();
const dbg = gl.getExtension('WEBGL_debug_renderer_info');
const gpuName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';

// Sets the whole world to film time t (pure function of t), optionally with a free "view" override.
function setTime(t, view) {
  const s = film.apply(t, camera, view);
  setEnv(s.tod, t);
  skyUniforms.uSkyDebug.value = view?.skyDebug ? 1 : 0;
  if (view?.seed !== undefined) skyUniforms.uCloudSeed.value = view.seed;
  world.update(t, camera, s);
  sky.update(t);
  pipeline.fade = s.fade ?? 1;
  return s;
}

async function renderFrame(t, { width, height, tilesX = 1, tilesY = 1, toScreen = false, view, frame = 0 } = {}) {
  const s = setTime(t, view);
  return pipeline.render({
    scene, camera, width, height, tilesX, tilesY, toScreen, frameSeed: frame * 7.13,
    focus: s.focus, shadowSize: s.shadowSize, reflect: s.reflect,
    onTile: () => new Promise((r) => setTimeout(r, 0)),
  });
}

// The original terrain, grass, sky and paint pipeline share one stationary viewpoint.
import {heightAt} from './world/layout.js';
const origin=[89,heightAt(89,62)+1.55,62];
let yaw=-2.23, pitch=.065,drag=false,t=0,last=performance.now();
canvas.onpointerdown=e=>{drag=true;if(e.pointerType!=='gesture')canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{if(drag){yaw-=e.movementX*.003;pitch=Math.max(-.5,Math.min(.55,pitch-e.movementY*.003));}};
canvas.onlostpointercapture=()=>drag=false;
addEventListener('keydown',e=>{if(e.key==='ArrowLeft')yaw-=.055;if(e.key==='ArrowRight')yaw+=.055;});
const resize=()=>{const ratio=Math.min(1,1152/innerWidth);renderer.setSize(Math.round(innerWidth*ratio),Math.round(innerHeight*ratio),false);};
resize();addEventListener('resize',resize);
async function breeze(now){
 const dt=Math.min(.1,(now-last)/1000);last=now;t+=dt;
 const target=[origin[0]+Math.sin(yaw)*32,origin[1]+Math.sin(pitch)*32,origin[2]+Math.cos(yaw)*32];
 camera.aspect=innerWidth/innerHeight;
 await renderFrame(t,{width:canvas.width,height:canvas.height,toScreen:true,view:{pos:origin,look:target,tod:.13,fov:56,shadowSize:125}});
 if(!window.meadowReady){window.meadowReady=true;parent.postMessage({chapter:'flowers',type:'ready'},location.origin);}
 requestAnimationFrame(breeze);
}
requestAnimationFrame(breeze);
