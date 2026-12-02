import * as T from 'three';

export function addRuralWall(root) {
  const materials = new Map();
  root.traverse(object => {
    if (object.isMesh) materials.set(object.material.name, object.material);
  });

  // Measured in room metres. The ends extend just inside the two adjoining walls.
  const south = -4.025, north = -.126;
  const wall = new T.Group();
  wall.name = '农村东墙';
  wall.position.set(2.499, 0, (south + north) / 2);
  wall.rotation.y = -Math.PI / 2;

  // Continue the opposite wall's wainscot height, texture scale and vertical UV origin.
  for (const [material, bottom, top, repeat] of [
    ['diaoqimuwen', -.005, .8, 5],
    ['wall', .8, 2.805, 10],
  ]) {
    const geometry = new T.PlaneGeometry(north - south, top - bottom);
    const centerY = (bottom + top) / 2;
    const {position, uv} = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      const z = wall.position.z + position.getX(i);
      const y = centerY + position.getY(i);
      uv.setXY(i, z / repeat, 1 - y / repeat);
    }
    const section = new T.Mesh(geometry, materials.get(material));
    section.position.y = centerY;
    section.castShadow = section.receiveShadow = true;
    wall.add(section);
  }

  // The SketchUp root uses inches and Z-up. Attach preserves the wall's world-space pose.
  root.attach(wall);
}
