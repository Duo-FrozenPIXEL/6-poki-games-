import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { assetUrl } from '../core/assetUrl';

/**
 * Registry für die GLTF-Modelle aus public/models (aufbereitet mit tools/optimize_assets.py).
 * Alle Modelle werden beim Start einmal geladen; die Factories (props.ts, MowerModel.ts) holen sich
 * danach synchron Klone. Fehlt ein Modell (Ladefehler), fallen die Factories auf ihre
 * prozeduralen Platzhalter zurück.
 */
export const MODEL_FILES = {
  mower: 'mower.glb',
  trailer: 'trailer.glb',
  fence: 'fence.glb',
  bin: 'bin.glb',
  tree: 'tree.glb',
  trampoline: 'trampoline.glb',
  shed: 'shed.glb',
  house_american: 'house_american.glb',
  house_farm: 'house_farm.glb',
  house_family: 'house_family.glb',
  manhole: 'manhole_cover_game.glb',
  /** Gartenzwerg (schmoldt.art, CC-BY-4.0), 55 cm hoch, Ursprung = Mitte Fußsohle, Blick nach +Z. */
  gnome: 'gnome.glb',
  /** Blumenbeet-Baukasten aus tools/build_flowerbed.py (Kantensteine, Ecke, 8 Pflanzen + LOD1). */
  flowerbed: 'flowerbed_parts.glb',
  /** Transporter (Sketchfab), Länge entlang X, Fahrerkabine vermutlich +X. */
  van: 'van.glb',
  /** Gartenbank (Jarrah-Ironwood, 3D-Scan), auf <1000 Dreiecke und 360p-Textur reduziert. */
  bench: 'bench.glb',
} as const;

export type ModelId = keyof typeof MODEL_FILES;

const loaded = new Map<ModelId, GLTF>();
const bakedCache = new Map<string, BakedPart[]>();

export interface BakedPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

export async function preloadModels(onProgress?: (done: number, total: number) => void): Promise<void> {
  const loader = new GLTFLoader();
  const ids = Object.keys(MODEL_FILES) as ModelId[];
  let done = 0;
  await Promise.all(
    ids.map(async (id) => {
      try {
        const gltf = await loader.loadAsync(assetUrl(`models/${MODEL_FILES[id]}`));
        gltf.scene.updateMatrixWorld(true);
        gltf.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh) {
            // Geometrien/Materialien gehören dem Cache und werden beim Level-Abbau nicht freigegeben
            m.userData.sharedAsset = true;
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        downscaleTextures(gltf.scene);
        if (id === 'tree') tameFoliage(gltf.scene);
        loaded.set(id, gltf);
      } catch (err) {
        console.warn(`[models] ${id} konnte nicht geladen werden – Platzhalter wird verwendet`, err);
      }
      onProgress?.(++done, ids.length);
    }),
  );
}

/** Maximale Kantenlänge der Objekt-Texturen (360p). */
const MAX_TEXTURE_SIZE = 360;
const TEXTURE_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'specularIntensityMap', 'specularColorMap'];

/** Verkleinert alle Material-Texturen eines Modells auf höchstens 360 px Kantenlänge. */
function downscaleTextures(scene: THREE.Object3D): void {
  const done = new Set<THREE.Texture>();
  scene.traverse((o) => {
    const mat = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      for (const slot of TEXTURE_SLOTS) {
        const tex = (m as unknown as Record<string, THREE.Texture | null>)[slot];
        if (!tex || done.has(tex)) continue;
        done.add(tex);
        const img = tex.image as (CanvasImageSource & { width: number; height: number }) | null;
        if (!img || !img.width || !img.height) continue;
        const k = MAX_TEXTURE_SIZE / Math.max(img.width, img.height);
        if (k >= 1) continue;
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k));
        c.height = Math.max(1, Math.round(img.height * k));
        const ctx = c.getContext('2d')!;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, c.width, c.height);
        tex.image = c;
        tex.needsUpdate = true;
      }
    }
  });
}

/** Blätter aus dem Spec/Gloss-Workflow glänzen nach der Konvertierung zu stark. */
function tameFoliage(scene: THREE.Object3D): void {
  scene.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshPhysicalMaterial | undefined;
    if (m?.isMeshPhysicalMaterial) {
      m.specularIntensity = 0.15;
      m.roughness = Math.max(m.roughness, 0.85);
    }
  });
}

export function hasModel(id: ModelId): boolean {
  return loaded.has(id);
}

export function getGltf(id: ModelId): GLTF | undefined {
  return loaded.get(id);
}

/** Klon des Modells oder eines benannten Teilbaums (teilt Geometrie und Materialien). */
export function cloneModel(id: ModelId, nodeName?: string): THREE.Object3D | null {
  const gltf = loaded.get(id);
  if (!gltf) return null;
  const src = nodeName ? gltf.scene.getObjectByName(nodeName) : gltf.scene;
  if (!src) return null;
  const c = src.clone(true);
  c.position.set(0, 0, 0);
  c.quaternion.identity();
  c.scale.set(1, 1, 1);
  return c;
}

/**
 * Alle Meshes eines Knotens mit eingebackener Welt-Transformation der Modelldatei – für InstancedMesh.
 * (Die Teile sind in tools/optimize_assets.py bereits um den Ursprung zentriert.)
 * Ergebnis wird gecacht.
 */
export function bakedParts(id: ModelId, nodeName: string): BakedPart[] {
  const key = `${id}/${nodeName}`;
  const hit = bakedCache.get(key);
  if (hit) return hit;
  const gltf = loaded.get(id);
  const node = gltf?.scene.getObjectByName(nodeName);
  if (!node) return [];
  const parts: BakedPart[] = [];
  node.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    geo.userData.sharedAsset = true;
    parts.push({ geometry: geo, material: mesh.material as THREE.Material });
  });
  bakedCache.set(key, parts);
  return parts;
}

/**
 * Exakte Bounding-Box von `target` im Koordinatensystem von `space` (Standard: target selbst).
 * Läuft über alle Vertices – eine transformierte Geometrie-Box wäre bei gedrehten Modellen zu groß.
 */
export function localBounds(target: THREE.Object3D, space: THREE.Object3D = target): THREE.Box3 {
  space.updateMatrixWorld(true);
  target.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(space.matrixWorld).invert();
  const box = new THREE.Box3();
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  target.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    m.multiplyMatrices(inv, mesh.matrixWorld);
    const pos = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) box.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(m));
  });
  return box;
}

/**
 * Wickelt ein Modell so in eine Gruppe, dass es auf y=0 steht, in XZ zentriert ist und
 * (optional) eine Zielgröße bekommt. Gibt die äußere Gruppe zurück.
 */
export function normalized(
  obj: THREE.Object3D,
  opts: { height?: number; scale?: number; rotY?: number; center?: boolean } = {},
): THREE.Group {
  const inner = new THREE.Group();
  inner.rotation.y = opts.rotY ?? 0;
  inner.add(obj);
  const outer = new THREE.Group();
  outer.add(inner);
  const box = localBounds(outer);
  const size = box.getSize(new THREE.Vector3());
  const s = opts.scale ?? (opts.height ? opts.height / size.y : 1);
  inner.scale.setScalar(s);
  const center = box.getCenter(new THREE.Vector3());
  if (opts.center ?? true) inner.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  else inner.position.y = -box.min.y * s;
  return outer;
}
