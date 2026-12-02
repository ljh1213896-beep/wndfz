import * as T from 'three';
import {softenFurniture} from './bevel.js';

const cube = new T.BoxGeometry();
const brass = new T.MeshStandardMaterial({color: '#c19b57', metalness: .69, roughness: .32});
const steel = new T.MeshStandardMaterial({color: '#ac9d83', metalness: .72, roughness: .36});
const velvet = new T.MeshStandardMaterial({color: '#593023', roughness: .91});

function mesh(group, geometry, material, x, y, z) {
  const object = new T.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = object.receiveShadow = true;
  group.add(object);
  return object;
}

function box(group, material, position, size) {
  const object = mesh(group, cube, material, ...position);
  object.scale.set(...size);
  return object;
}

export function musicBox(woodMap) {
  const group = new T.Group();
  group.name = 'MusicBox';
  const wood = new T.MeshStandardMaterial({color: '#c59467', map: woodMap, roughness: .46});
  box(group, wood, [0, .037, 0], [.194, .073, .132]);
  box(group, velvet, [0, .073, 0], [.170, .006, .111]);
  for (const x of [-.088, .088]) {
    box(group, wood, [x, .082, 0], [.012, .019, .131]);
    for (const z of [-.048, .048]) box(group, brass, [x, .008, z], [.013, .015, .014]);
  }
  for (const z of [-.06, .06]) box(group, wood, [0, .082, z], [.192, .019, .012]);

  const drum = mesh(group, new T.CylinderGeometry(.013, .013, .077, 24), brass, 0, .089, -.016);
  drum.rotation.z = Math.PI / 2;
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * .006;
    box(group, steel, [x, .087, .019], [.003, .0025, .044 - i * .0018]);
    mesh(group, new T.SphereGeometry(.0022, 6, 4), brass, x, .102, -.016 + .005 * Math.sin(i * 3.1));
  }

  const lid = new T.Group();
  lid.name = 'Lid';
  lid.position.set(0, .092, -.065);
  group.add(lid);
  box(lid, wood, [0, .005, .065], [.196, .012, .132]);
  box(lid, velvet, [0, -.002, .065], [.161, .002, .099]);
  for (const x of [-.061, .061]) box(lid, brass, [x, .001, .005], [.022, .006, .015]);
  box(lid, brass, [0, .001, .132], [.019, .016, .007]);

  const key = new T.Group();
  key.name = 'WindingKey';
  key.position.set(.096, .051, .003);
  group.add(key);
  const pin = mesh(key, new T.CylinderGeometry(.0036, .0036, .034, 10), steel, .016, 0, 0);
  pin.rotation.z = Math.PI / 2;
  for (const y of [-.009, .009]) {
    const loop = mesh(key, new T.TorusGeometry(.0084, .002, 8, 17), brass, .031, y, 0);
    loop.rotation.y = Math.PI / 2;
  }
  softenFurniture([{g: group}]);
  return {group, lid, key, drum};
}

// The paper's two wings pivot independently along the central fold.
export function createPaperCrane(color, emissiveIntensity = .055) {
  const group = new T.Group();
  const front = new T.MeshStandardMaterial({
    color, roughness: .76, side: T.DoubleSide, emissive: color, emissiveIntensity,
  });
  const crease = front.clone();
  crease.color.multiplyScalar(.72);
  function fold(parent, positions, material = front) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions.flat(), 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(positions.flatMap(([x,y,z])=>[x*1.15+.5,z*.92+y*.40+.43]),2));
    geometry.computeVertexNormals();
    return mesh(parent, geometry, material, 0, 0, 0);
  }
  const breast=[0,.065,.16], spine=[0,.155,.015], vent=[0,-.04,.02], tailBase=[0,.065,-.21];
  const cream=front, shadow=crease;
  for (const side of [-1,1]) {
    const shoulder=[side*.074,.015,.035], hip=[side*.052,.016,-.11];
    fold(group,[breast,shoulder,spine,spine,shoulder,hip,spine,hip,tailBase],cream);
    fold(group,[breast,vent,shoulder,vent,hip,shoulder,tailBase,hip,vent],shadow);
  }
  group.userData.wings=[-1,1].map(side=>{
    const pivot=new T.Group();
    group.add(pivot);
    const root=[0,.11,.075], back=[0,.065,-.16], tip=[side*.52,.04,-.075];
    const creaseTip=[side*.37,-.015,-.205], leading=[side*.31,.057,.11];
    fold(pivot,[root,leading,tip,root,tip,back],cream);
    fold(pivot,[back,tip,creaseTip,back,creaseTip,[side*.135,-.008,-.16]],shadow);
    return pivot;
  });
  const rise=[-.015,.292,.262], brow=[.016,.331,.328], point=[.027,.232,.502], jaw=[.017,.260,.349];
  for (const side of [-1,1]) {
    const cheek=[side*.031,.263,.271], base=[side*.057,.013,.113];
    const temple=[.010+side*.029,.306,.310];
    fold(group,[breast,base,rise,base,cheek,rise,rise,cheek,brow,brow,cheek,jaw],side<0?shadow:cream);
    fold(group,[brow,temple,point,temple,jaw,point],side<0?shadow:cream);
  }
  const tail=[0,.235,-.435];
  fold(group,[tailBase,[-.052,.028,-.134],tail,tailBase,tail,[.052,.028,-.134]],cream);
  return group;
}

function rotateAt(origin, rotation) {
  return new T.Matrix4().makeTranslation(...origin.toArray())
    .multiply(rotation)
    .multiply(new T.Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z));
}

export function fanRotor(rotor) {
  // The hub's cylinder and three blade groups share the rotor's local Y axis.
  const hub = rotor.children.find(child => child.isMesh);
  hub.geometry.computeBoundingBox();
  const pivot = hub.geometry.boundingBox.getCenter(new T.Vector3());
  const original = rotor.matrix.clone();
  const rotation = new T.Matrix4();
  return angle => {
    rotor.matrix.copy(original).multiply(rotateAt(pivot, rotation.makeRotationY(angle)));
    rotor.matrixWorldNeedsUpdate = true;
  };
}

export function openingWindow(group, source, spec) {
  const pane = source.children.find(child => child.isMesh && child.material.transparent);
  if (!pane) return null;
  const bounds = new T.Box3().setFromObject(pane);
  const [left, right, bottom, top] = spec.opening;
  const z = (bounds.min.z + bounds.max.z) / 2;
  const edge = new T.Group();
  edge.position.set(left, bottom, z);
  const opening = new T.Group();
  opening.visible = false;
  group.add(opening);
  opening.add(edge);
  function rectangle(parent, x0, x1, y0, y1, depth) {
    if (x1 - x0 < .007 || y1 - y0 < .007) return;
    const tile = mesh(parent, new T.PlaneGeometry(x1 - x0, y1 - y0), pane.material,
      (x0 + x1) / 2, (y0 + y1) / 2, depth);
    tile.castShadow = false;
  }
  rectangle(opening, bounds.min.x, left, bounds.min.y, bounds.max.y, z);
  rectangle(opening, right, bounds.max.x, bounds.min.y, bounds.max.y, z);
  rectangle(opening, left, right, bounds.min.y, bottom, z);
  rectangle(opening, left, right, top, bounds.max.y, z);
  rectangle(edge, 0, right - left, 0, top - bottom, 0);
  const trim = new T.MeshStandardMaterial({color: '#30241b', roughness: .54});
  for (const x of [0, right - left]) box(edge, trim, [x, (top - bottom) / 2, 0], [.010, top - bottom, .009]);
  for (const y of [0, top - bottom]) box(edge, trim, [(right - left) / 2, y, 0], [right - left, .010, .009]);
  return value => {
    opening.visible = value > .001;
    source.visible = !opening.visible;
    edge.rotation.y = spec.swing * value * 1.32;
  };
}
