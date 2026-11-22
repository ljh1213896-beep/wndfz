import * as T from 'three';

let manifestRequest;
async function loadModelParts(url) {
  const modelUrl = new URL(url, location.href);
  const directory = new URL('./', modelUrl);
  manifestRequest ??= fetch(new URL('model-parts.json', directory)).then(response => {
    if (!response.ok) throw new Error(`Model manifest request failed: ${response.status}`);
    return response.json();
  }).catch(error => {
    manifestRequest = undefined;
    throw error;
  });
  const manifest = await manifestRequest;
  const model = manifest[modelUrl.pathname.split('/').at(-1)];
  if (!model) throw new Error('No model parts listed for this room');
  const output = new Uint8Array(model.bytes);
  // Bounded concurrency avoids retaining the entire download twice in memory.
  let offset = 0;
  for (let i = 0; i < model.parts.length; i += 3) {
    const batch = await Promise.all(model.parts.slice(i, i + 3).map(async ([name, size]) => {
      const response = await fetch(new URL(name, directory));
      if (!response.ok) throw new Error(`Model part ${name}: HTTP ${response.status}`);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length !== size) throw new Error(`Incomplete model part: ${name}`);
      return bytes;
    }));
    for (const bytes of batch) {
      output.set(bytes, offset);
      offset += bytes.length;
    }
  }
  if (offset !== output.length) throw new Error('Incomplete assembled model');
  return output.buffer;
}

// Reads the self-contained glTF 2.0 subset written by tools/export-preview.py.
export async function loadPreview(url, anisotropy = 1, surfaces = {}) {
  const bytes = await loadModelParts(url);
  const header = new DataView(bytes);
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2) {
    throw new Error('Invalid glTF preview');
  }
  const jsonLength = header.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)));
  const binary = 28 + jsonLength;
  const textures = new Map();
  function textureBinding(binding, colorSpace = T.NoColorSpace) {
    if (!binding) return null;
    const key = `${binding.index}:${colorSpace}:${binding.texCoord ?? 0}`;
    if (textures.has(key)) return textures.get(key);
    const {source} = doc.textures[binding.index];
    const texture = new T.Texture();
    texture.colorSpace = colorSpace;
    texture.channel = binding.texCoord ?? 0;
    texture.flipY = false;
    texture.wrapS = texture.wrapT = T.RepeatWrapping;
    texture.anisotropy = anisotropy;
    const {bufferView, mimeType} = doc.images[source];
    const {byteOffset = 0, byteLength} = doc.bufferViews[bufferView];
    const pixels = new Uint8Array(bytes, binary + byteOffset, byteLength);
    let pending;
    const map = {
      texture,
      load() {
        pending ??= createImageBitmap(new Blob([pixels], {type: mimeType}), {colorSpaceConversion: 'none'}).then(bitmap => {
          texture.image = bitmap;
          texture.needsUpdate = true;
        });
        return pending;
      },
    };
    textures.set(key, map);
    return map;
  }

  const materials = doc.materials.map(spec => {
    const pbr = spec.pbrMetallicRoughness;
    const [r, g, b, sourceOpacity] = pbr.baseColorFactor ?? [1, 1, 1, 1];
    const surfaceStyle = surfaces[spec.name] ?? {};
    const base = surfaceStyle.color ? null : textureBinding(pbr.baseColorTexture, T.SRGBColorSpace);
    const surface = textureBinding(pbr.metallicRoughnessTexture);
    const normal = textureBinding(spec.normalTexture);
    const occlusion = textureBinding(spec.occlusionTexture);
    const windowGlass = spec.name === 'Arch_Glass' || spec.name === '[Translucent Glass Gray]';
    const transparent = spec.alphaMode === 'BLEND' && !surfaceStyle.transmission;
    const opacity = surfaceStyle.transmission ? 1 : windowGlass ? T.MathUtils.clamp(sourceOpacity, .06, .22) : sourceOpacity;
    const normalScale = spec.normalTexture?.scale ?? 1;
    const finish = spec.extras?.finish;
    const coated = finish === 'parquet' || finish === 'enamel';
    const textile = finish === 'textile';
    const Material = coated || textile || surfaceStyle.transmission ? T.MeshPhysicalMaterial : T.MeshStandardMaterial;
    const material = new Material({
      color: surfaceStyle.color ? new T.Color(surfaceStyle.color) : new T.Color(r, g, b),
      opacity,
      map: base?.texture ?? null,
      roughness: surfaceStyle.roughness ?? pbr.roughnessFactor,
      roughnessMap: surface?.texture ?? null,
      metalness: surfaceStyle.metalness ?? pbr.metallicFactor,
      metalnessMap: pbr.metallicFactor ? surface?.texture ?? null : null,
      normalMap: normal?.texture ?? null,
      normalScale: new T.Vector2(normalScale, normalScale),
      aoMap: occlusion?.texture ?? null,
      aoMapIntensity: spec.occlusionTexture?.strength ?? 1,
      envMapIntensity: .82,
      side: spec.doubleSided ? T.DoubleSide : T.FrontSide,
      transparent,
      depthWrite: !transparent,
      alphaTest: spec.alphaMode === 'MASK' ? spec.alphaCutoff : 0,
    });
    if (coated) {
      material.clearcoat = .32;
      material.clearcoatRoughness = .27;
    }
    if (textile) {
      material.sheen = .24;
      material.sheenRoughness = .65;
      material.sheenColor.set('#c6bba8');
    }
    if (surfaceStyle.transmission) {
      material.transmission = surfaceStyle.transmission;
      material.ior = surfaceStyle.ior;
      material.thickness = surfaceStyle.thickness;
    }
    material.name = spec.name ?? '';
    material.userData.maps = [base, surface, normal, occlusion].filter(Boolean);
    return material;
  });

  const streams = new Map();
  const meshes = doc.meshes.map(({primitives}) => primitives.map(primitive => {
    const geometry = new T.BufferGeometry();
    for (const [semantic, name, width] of [['POSITION', 'position', 3], ['NORMAL', 'normal', 3], ['TEXCOORD_0', 'uv', 2]]) {
      const {bufferView, min, max, byteOffset = 0} = doc.accessors[primitive.attributes[semantic]];
      if (!streams.has(bufferView)) {
        const view = doc.bufferViews[bufferView];
        const data = new Float32Array(bytes, binary + view.byteOffset, view.byteLength / 4);
        streams.set(bufferView, new T.InterleavedBuffer(data, view.byteStride / 4));
      }
      geometry.setAttribute(name, new T.InterleavedBufferAttribute(streams.get(bufferView), width, byteOffset / 4));
      if (min && max) {
        geometry.boundingBox = new T.Box3(new T.Vector3(...min), new T.Vector3(...max));
        geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new T.Sphere());
      }
    }
    const index = doc.accessors[primitive.indices];
    const Type = index.componentType === 5123 ? Uint16Array : Uint32Array;
    const view = doc.bufferViews[index.bufferView];
    geometry.setIndex(new T.BufferAttribute(new Type(bytes, binary + view.byteOffset, index.count), 1));
    return {geometry, material: materials[primitive.material]};
  }));

  const nodes = new Map();
  function buildNode(index) {
    const {name, matrix, mesh, children = []} = doc.nodes[index];
    const group = new T.Group();
    nodes.set(index, group);
    group.name = name ?? '';
    group.matrixAutoUpdate = false;
    group.matrix.fromArray(matrix);
    for (const primitive of meshes[mesh] ?? []) {
      const object = new T.Mesh(primitive.geometry, primitive.material);
      object.castShadow = !primitive.material.transparent && !primitive.material.transmission;
      object.receiveShadow = true;
      group.add(object);
    }
    for (const child of children) group.add(buildNode(child));
    return group;
  }

  const root = buildNode(doc.scenes[doc.scene].nodes[0]);
  root.updateMatrixWorld(true);
  return {
    root,
    nodes,
    views: doc.extras,
    async loadVisibleTextures() {
      const visible = new Set();
      root.traverseVisible(object => {
        for (const map of object.material?.userData.maps ?? []) visible.add(map);
      });
      const maps = [...visible];
      for (let offset = 0; offset < maps.length; offset += 12) {
        await Promise.all(maps.slice(offset, offset + 12).map(map => map.load()));
      }
    },
  };
}
