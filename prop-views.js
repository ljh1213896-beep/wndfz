import * as T from 'three';
import {buildReferenceProp, whenPropTexturesReady} from './reference-props.js';
import {propStudioProbe} from './reference-materials.js';

export const propViews = {
  angle: {label:'斜视', direction:[.75,.66,1]},
  front: {label:'正视', direction:[0,0,1]},
  side: {label:'右视', direction:[1,0,0]},
  top: {label:'俯视', direction:[0,1,0], up:[0,0,-1]},
};

export function createPropRenderer(canvas) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  const scene=new T.Scene();
  scene.background=new T.Color('#25222c');
  scene.environment=propStudioProbe();
  scene.environmentIntensity=1.18;
  const camera=new T.OrthographicCamera(-1,1,1,-1,.001,15);
  const key=new T.DirectionalLight('#fff0d8',2.10);
  key.position.set(-2,4,3);
  const fill=new T.DirectionalLight('#cedaff',.72);
  fill.position.set(4,2,-1);
  scene.add(new T.HemisphereLight('#f1eaff','#9c7c6e',.76),key,fill);
  const size=new T.Vector3(), center=new T.Vector3(), bounds=new T.Box3();
  let object=null;

  function clear() {
    if (!object) return;
    scene.remove(object);
    const geometries=new Set(), materials=new Set();
    object.traverse(part=>{
      if(!part.isMesh)return;
      geometries.add(part.geometry);
      materials.add(part.material);
    });
    for(const geometry of geometries)geometry.dispose();
    for(const material of materials)material.dispose();
    object=null;
  }

  return {
    clear,
    show(id) {
      clear();
      object=buildReferenceProp(id);
      scene.add(object);
      bounds.setFromObject(object).getCenter(center);
      bounds.getSize(size);
      return {size:size.clone(), ready:whenPropTexturesReady()};
    },
    render(view,width,height) {
      if (!object || !width || !height) return;
      const {direction,up=[0,1,0]}=propViews[view];
      const span=Math.max(size.x,size.y,size.z)*.69;
      const aspect=width/height;
      camera.left=-span*Math.max(1,aspect);
      camera.right=-camera.left;
      camera.bottom=-span*Math.max(1,1/aspect);
      camera.top=-camera.bottom;
      camera.up.set(...up);
      camera.position.set(...direction).normalize().multiplyScalar(span*4).add(center);
      camera.lookAt(center);
      camera.updateProjectionMatrix();
      if(canvas.width!==width || canvas.height!==height)renderer.setSize(width,height,false);
      renderer.render(scene,camera);
    },
    action() { object?.userData.action?.(); },
    dispose() { clear(); renderer.dispose(); },
  };
}

