import * as THREE from 'three';

/** Material- und Geometrie-Helfer für die Platzhalter-Modelle. */
const matCache = new Map<string, THREE.MeshStandardMaterial>();

export interface MatOptions {
  roughness?: number;
  metalness?: number;
  map?: THREE.Texture;
  emissive?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  flatShading?: boolean;
}

export function mat(color: number | string, opts: MatOptions = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${opts.roughness ?? 0.8}|${opts.metalness ?? 0}|${opts.map?.uuid ?? ''}|${opts.emissive ?? ''}|${opts.opacity ?? 1}|${opts.side ?? 0}|${opts.flatShading ?? false}`;
  let m = matCache.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.8,
      metalness: opts.metalness ?? 0,
      map: opts.map ?? null,
      emissive: opts.emissive ?? 0x000000,
      transparent: opts.transparent ?? (opts.opacity !== undefined && opts.opacity < 1),
      opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide,
      flatShading: opts.flatShading ?? false,
    });
    matCache.set(key, m);
  }
  return m;
}

export function disposeMaterialCache(): void {
  for (const m of matCache.values()) m.dispose();
  matCache.clear();
}

/** Box mit UVs in Weltmetern (uvScale Meter pro Texturkachel). */
export function boxGeo(w: number, h: number, d: number, uvScale = 0): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (uvScale > 0) {
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    const faceSize: [number, number][] = [
      [d, h],
      [d, h],
      [w, d],
      [w, d],
      [w, h],
      [w, h],
    ];
    for (let f = 0; f < 6; f++) {
      const [su, sv] = faceSize[f];
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, (uv.getX(i) * su) / uvScale, (uv.getY(i) * sv) / uvScale);
      }
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/** Ebene in der XZ-Ebene mit Welt-UVs. */
export function planeXZ(w: number, d: number, uvScale = 1, segX = 1, segZ = 1): THREE.PlaneGeometry {
  const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / uvScale, -pos.getZ(i) / uvScale);
  uv.needsUpdate = true;
  return geo;
}

export function mesh(geo: THREE.BufferGeometry, material: THREE.Material, cast = true, receive = true): THREE.Mesh {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/** Rekursiv alle Geometrien eines Objekts freigeben (Materialien liegen im Cache). */
export function disposeObject(obj: THREE.Object3D): void {
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    // Geometrien aus geladenen GLTF-Modellen gehören dem Modell-Cache (render/models.ts)
    if (m.isMesh && !m.userData.sharedAsset && !m.geometry.userData.sharedAsset) m.geometry.dispose();
  });
}
