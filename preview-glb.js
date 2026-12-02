import * as T from 'three';

let manifestRequest;
const modelIdleTimeout = 30_000;

async function downloadPart(url, target, packedSize, onProgress, signal) {
  for (let attempt = 0; attempt < 2; attempt++) {
    signal.throwIfAborted();
    const request = new AbortController();
    const requestSignal = AbortSignal.any([signal, request.signal]);
    let timer;
    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => request.abort(), modelIdleTimeout);
    };
    try {
      resetTimer();
      const response = await fetch(url, {
        signal: requestSignal,
        cache: attempt === 0 ? 'default' : 'reload',
      });
      if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
      let body = response.body;
      let transferred = 0;
      if (packedSize) {
        body = body.pipeThrough(new TransformStream({
          transform(chunk, stream) {
            resetTimer();
            transferred += chunk.length;
            if (transferred > packedSize) throw new Error('压缩分片超过预期大小');
            onProgress(transferred);
            stream.enqueue(chunk);
          },
        })).pipeThrough(new DecompressionStream('gzip'));
      }
      const reader = body.getReader();
      let received = 0;
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        resetTimer();
        if (received + value.length > target.length) throw new Error('分片超过预期大小');
        target.set(value, received);
        received += value.length;
        if (!packedSize) onProgress(received);
      }
      if (received !== target.length || (packedSize && transferred !== packedSize)) {
        throw new Error('分片下载不完整');
      }
      return;
    } catch (error) {
      signal.throwIfAborted();
      if (attempt === 1) {
        const reason = request.signal.aborted ? '30 秒未收到新数据' : error.message;
        throw new Error(`${url.pathname.split('/').at(-1)}：${reason}`, {cause: error});
      }
      onProgress(0);
    } finally {
      clearTimeout(timer);
      request.abort();
    }
  }
}

function readModelManifest(directory) {
  manifestRequest ??= fetch(new URL('model-parts-gzip.json', directory), {
    signal: AbortSignal.timeout(modelIdleTimeout),
  }).then(response => {
    if (!response.ok) throw new Error(`Model manifest request failed: ${response.status}`);
    return response.json();
  }).catch(error => {
    manifestRequest = undefined;
    throw error;
  });
  return manifestRequest;
}

export async function modelPreloadAssets() {
  const directory = new URL('./scene-assets/', location.href);
  const manifest = await readModelManifest(directory);
  const useGzip = typeof DecompressionStream === 'function';
  return Object.values(manifest).flatMap(model => model.parts.map(([name, bytes, packedName, packedBytes]) => {
    const packed = useGzip && packedName && packedBytes;
    return {path:'./scene-assets/' + (packed ? packedName : name), bytes:packed ? packedBytes : bytes};
  }));
}

async function loadModelParts(url, onProgress) {
  const modelUrl = new URL(url, location.href);
  const directory = new URL('./', modelUrl);
  const manifest = await readModelManifest(directory);
  const model = manifest[modelUrl.pathname.split('/').at(-1)];
  if (!model) throw new Error('No model parts listed for this room');
  const output = new Uint8Array(model.bytes);
  const useGzip = typeof DecompressionStream === 'function';
  const downloadBytes = useGzip
    ? model.parts.reduce((total, [, size, , packedSize]) => total + (packedSize || size), 0)
    : model.bytes;
  const transfer = new AbortController();
  const received = model.parts.map(() => 0);
  // Write each part straight into its slice of the assembled model.
  let offset = 0;
  onProgress?.(0, downloadBytes);
  try {
    for (let i = 0; i < model.parts.length; i += 3) {
      await Promise.all(model.parts.slice(i, i + 3).map(([name, size, packedName, packedSize], index) => {
        const target = new Uint8Array(output.buffer, offset, size);
        offset += size;
        const packed = useGzip && packedName && packedSize;
        return downloadPart(new URL(packed ? packedName : name, directory), target, packed ? packedSize : 0, bytes => {
          received[i + index] = bytes;
          onProgress?.(received.reduce((total, value) => total + value, 0), downloadBytes);
        }, transfer.signal);
      }));
    }
  } finally {
    transfer.abort();
  }
  if (offset !== output.length) throw new Error('Incomplete assembled model');
  return output.buffer;
}

// Reads the self-contained glTF 2.0 subset written by tools/export-preview.py.
export async function loadPreview(url, anisotropy = 1, surfaces = {}, onProgress) {
  const bytes = await loadModelParts(url, onProgress);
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
      material.clearcoat = finish==='parquet' ? .18 : .40;
      material.clearcoatRoughness = finish==='parquet' ? .48 : .26;
    }
    if (textile) {
      material.sheen = .35;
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
