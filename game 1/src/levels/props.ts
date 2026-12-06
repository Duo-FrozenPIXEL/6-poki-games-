import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { PhysicsWorld } from '../core/Physics';
import { type Shape, createRng, valueNoise2D } from '../grass/shapes';
import { boxGeo, mat, mesh, planeXZ } from '../render/materials';
import { type BakedPart, bakedParts, cloneModel, getGltf, hasModel, localBounds, normalized } from '../render/models';
import {
  barkTexture,
  gravelTexture,
  leafTexture,
  mulchTexture,
  pavingTexture,
  plasterTexture,
  roofTexture,
  soilTexture,
  woodTexture,
} from '../render/textures';

/**
 * Requisiten. Jede Funktion baut Mesh(es), Kollider und Rasen-Aussparungen.
 * Baum, Zaun, Tonne, Trampolin, Gartenschuppen und Werkstatt-Anhänger nutzen GLTF-Modelle (render/models.ts),
 * die übrigen sind prozedurale Platzhalter. Fehlt ein Modell, wird ebenfalls prozedural gebaut.
 */
export type Vec2 = [number, number];

export type PropDef =
  | { type: 'house'; x: number; z: number; w: number; d: number; rot?: number; wall?: string; roof?: string; floors?: number; doorSide?: 1 | -1; decor?: boolean; model?: 'house_american' | 'house_farm' | 'house_family' }
  | { type: 'shed'; x: number; z: number; w: number; d: number; rot?: number }
  | { type: 'tree'; x: number; z: number; h?: number; kind?: 'round' | 'conifer' | 'birch'; seed?: number }
  | { type: 'bush'; x: number; z: number; r: number; seed?: number }
  | { type: 'bed'; x: number; z: number; w: number; d: number; rot?: number; colors?: number[] }
  | { type: 'path'; x: number; z: number; w: number; d: number; rot?: number; surface?: 'paving' | 'gravel' }
  | { type: 'stone'; x: number; z: number; r: number }
  | { type: 'fence'; from: Vec2; to: Vec2; color?: number }
  | { type: 'hedge'; from: Vec2; to: Vec2; h?: number; t?: number }
  | { type: 'trampoline'; x: number; z: number; r: number }
  | { type: 'gnome'; x: number; z: number; rot?: number }
  | { type: 'bench'; x: number; z: number; rot?: number }
  | { type: 'pond'; x: number; z: number; r: number }
  | { type: 'bin'; x: number; z: number; rot?: number }
  | { type: 'birdbath'; x: number; z: number }
  | { type: 'van'; x: number; z: number; rot?: number }
  | { type: 'table'; x: number; z: number; rot?: number }
  | { type: 'workshop'; x: number; z: number; rot?: number }
  /** Gullideckel (tools/build_manhole.py, flache Spielvariante). Gehört in den Rasen, nicht auf Wege. */
  | { type: 'manhole'; x: number; z: number; rot?: number };

export interface Exclusion {
  shape: Shape;
  margin: number;
}

export interface BinSpot {
  x: number;
  z: number;
  ring: THREE.Mesh;
}

export interface BuildContext {
  group: THREE.Group;
  physics: PhysicsWorld;
  exclusions: Exclusion[];
  bins: BinSpot[];
  workshops: BinSpot[];
  /** Animierte Modelle (z. B. Bäume im Wind), werden pro Frame aktualisiert. */
  mixers: THREE.AnimationMixer[];
  /** Prozedurale Animationen (Teichwasser, Schilf …), bekommen die Level-Zeit in Sekunden. */
  tickers: ((t: number) => void)[];
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cachedGeo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

function place(obj: THREE.Object3D, x: number, z: number, rot = 0, y = 0): THREE.Object3D {
  obj.position.set(x, y, z);
  obj.rotation.y = rot;
  return obj;
}

/** Verbeulte Kugel (Baumkrone, Busch, Stein). */
export function blobGeometry(radius: number, seed: number, amount = 0.22, detail = 2): THREE.BufferGeometry {
  let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(radius, detail);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo);
  const noise = valueNoise2D(seed);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = noise(v.x * 2.1 + v.y * 1.3, v.z * 2.1 - v.y * 0.7) - 0.5;
    v.multiplyScalar(1 + n * amount * 2);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  // sphärische UVs für Blatttextur
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).normalize();
    uv[i * 2] = (Math.atan2(v.z, v.x) / (Math.PI * 2) + 0.5) * 3;
    uv[i * 2 + 1] = v.y * 1.5 + 0.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function addRing(ctx: BuildContext, x: number, z: number, r: number, color = 0xffd34d): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(r - 0.12, r, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  ring.position.set(x, 0.05, z);
  ring.renderOrder = 2;
  ctx.group.add(ring);
  return ring;
}

function groundDisk(ctx: BuildContext, x: number, z: number, r: number, texture: THREE.Texture, y = 0.012): void {
  const geo = new THREE.CircleGeometry(r, 32).rotateX(-Math.PI / 2);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 1.2, pos.getZ(i) / 1.2);
  const m = mesh(geo, mat(0xffffff, { map: texture, roughness: 1 }), false, true);
  m.position.set(x, y, z);
  ctx.group.add(m);
}

function textLabel(text: string, w: number, h: number, bg: string, fg: string): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let size = c.height * 0.55;
  g.font = `bold ${size}px system-ui, sans-serif`;
  while (g.measureText(text).width > c.width * 0.9 && size > 8) {
    size -= 2;
    g.font = `bold ${size}px system-ui, sans-serif`;
  }
  g.fillText(text, c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
}

// ---------------------------------------------------------------------------

/**
 * Haus aus einem GLTF-Modell (Haustür zeigt in +Z). Das Modell wird proportional so skaliert,
 * dass es in die Box def.w × def.d passt; bei doorSide -1 wird es um 180° gedreht.
 */
function buildHouseModel(def: Extract<PropDef, { type: 'house' }>, ctx: BuildContext): boolean {
  if (!def.model) return false;
  const src = cloneModel(def.model);
  if (!src) return false;
  const door = def.doorSide ?? 1;
  // Deko-Häuser mit rot=π stehen auf der anderen Straßenseite und sollen mit der Tür zur Straße zeigen
  const rotY = door === 1 || (def.decor && def.rot === Math.PI) ? 0 : Math.PI;
  const raw = localBounds(src);
  const s = Math.min(def.w / (raw.max.x - raw.min.x), def.d / (raw.max.z - raw.min.z));
  const g = normalized(src, { scale: s, rotY });
  const size = localBounds(g).getSize(new THREE.Vector3());
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  if (def.decor) return true;
  const strip = mesh(boxGeo(size.x + 0.8, 0.03, size.z + 0.8, 1.2), mat(0xffffff, { map: gravelTexture(), roughness: 1 }), false, true);
  place(strip, def.x, def.z, def.rot ?? 0, 0.015);
  ctx.group.add(strip);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: size.x + 0.8, d: size.z + 0.8, rot: def.rot }, margin: 0.02 });
  return true;
}

function buildHouse(def: Extract<PropDef, { type: 'house' }>, ctx: BuildContext): void {
  if (buildHouseModel(def, ctx)) return;
  const g = new THREE.Group();
  const floors = def.floors ?? 2;
  const wallH = floors * 2.8;
  const wallMat = mat(0xffffff, { map: plasterTexture(def.wall ?? '#e9e1d0'), roughness: 0.95 });
  const walls = mesh(boxGeo(def.w, wallH, def.d, 2), wallMat);
  walls.position.y = wallH / 2;
  g.add(walls);
  const plinth = mesh(boxGeo(def.w + 0.06, 0.4, def.d + 0.06), mat(0x6d6a66, { roughness: 0.9 }));
  plinth.position.y = 0.2;
  g.add(plinth);

  // Satteldach
  const roofH = Math.min(def.d * 0.45, 3.6);
  const over = 0.45;
  const tri = new THREE.Shape();
  tri.moveTo(-def.d / 2 - over, 0);
  tri.lineTo(def.d / 2 + over, 0);
  tri.lineTo(0, roofH + 0.25);
  tri.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(tri, { depth: def.w + over * 2, bevelEnabled: false });
  roofGeo.translate(0, 0, -(def.w + over * 2) / 2);
  roofGeo.rotateY(Math.PI / 2);
  // UVs für Ziegel
  const pos = roofGeo.getAttribute('position') as THREE.BufferAttribute;
  const uv = roofGeo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 2, (pos.getY(i) + Math.abs(pos.getZ(i))) / 2);
  const roof = mesh(roofGeo, mat(0xffffff, { map: roofTexture(def.roof ?? '#8a3b2a'), roughness: 0.85 }));
  roof.position.y = wallH;
  g.add(roof);
  const gable = new THREE.Shape();
  gable.moveTo(-def.d / 2, 0);
  gable.lineTo(def.d / 2, 0);
  gable.lineTo(0, roofH);
  gable.closePath();
  for (const s of [-1, 1]) {
    const gm = mesh(new THREE.ShapeGeometry(gable), wallMat);
    gm.rotation.y = (s * Math.PI) / 2;
    gm.position.set((s * def.w) / 2, wallH, 0);
    g.add(gm);
  }
  const chimney = mesh(boxGeo(0.6, 1.6, 0.6), mat(0x7b4a3a, { roughness: 0.9 }));
  chimney.position.set(def.w * 0.25, wallH + roofH * 0.7, -def.d * 0.15);
  g.add(chimney);

  // Fenster und Tür
  const glass = mat(0x1f2c36, { roughness: 0.08, metalness: 0.6 });
  const frame = mat(0xf4f4f0, { roughness: 0.6 });
  const winGeo = cachedGeo('win', () => boxGeo(1.0, 1.15, 0.06));
  const frameGeo = cachedGeo('winframe', () => boxGeo(1.16, 1.31, 0.04));
  const addWin = (x: number, y: number, z: number, rot: number) => {
    const f = mesh(frameGeo, frame, false);
    const w = mesh(winGeo, glass, false);
    place(f, x, z, rot, y);
    place(w, x, z, rot, y);
    g.add(f, w);
  };
  const door = def.doorSide ?? 1;
  for (const side of [-1, 1]) {
    const n = Math.max(1, Math.floor(def.w / 2.6));
    for (let fl = 0; fl < floors; fl++) {
      for (let i = 0; i < n; i++) {
        const x = -def.w / 2 + (def.w / n) * (i + 0.5);
        if (fl === 0 && side === door && i === Math.floor(n / 2)) continue;
        addWin(x, 1.55 + fl * 2.8, side * (def.d / 2 + 0.02), 0);
      }
    }
    const m = Math.max(1, Math.floor(def.d / 3));
    for (let fl = 0; fl < floors; fl++) {
      for (let i = 0; i < m; i++) {
        addWin(side * (def.w / 2 + 0.02), 1.55 + fl * 2.8, -def.d / 2 + (def.d / m) * (i + 0.5), Math.PI / 2);
      }
    }
  }
  const nDoor = Math.max(1, Math.floor(def.w / 2.6));
  const doorX = -def.w / 2 + (def.w / nDoor) * (Math.floor(nDoor / 2) + 0.5);
  const doorMesh = mesh(boxGeo(1.05, 2.15, 0.08), mat(0x5b3a24, { roughness: 0.6, map: woodTexture('#6b4428') }));
  doorMesh.position.set(doorX, 1.08, door * (def.d / 2 + 0.03));
  g.add(doorMesh);
  const step = mesh(boxGeo(1.6, 0.18, 0.7), mat(0x8d8a84, { roughness: 0.9 }));
  step.position.set(doorX, 0.09, door * (def.d / 2 + 0.35));
  g.add(step);

  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);

  if (!def.decor) {
    // Kiesstreifen ums Haus
    const strip = mesh(boxGeo(def.w + 0.8, 0.03, def.d + 0.8, 1.2), mat(0xffffff, { map: gravelTexture(), roughness: 1 }), false, true);
    place(strip, def.x, def.z, def.rot ?? 0, 0.015);
    ctx.group.add(strip);
    ctx.physics.addMeshCollider(g);
    ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: def.w + 0.8, d: def.d + 0.8, rot: def.rot }, margin: 0.02 });
  }
}

/**
 * Schuppen aus shed.glb (Tür zeigt in +Z, vgl. tools/optimize_assets.py). `def.w` ist die Breite des Modells
 * (Dachüberstand eingeschlossen) in Metern, die Tiefe ergibt sich aus den Proportionen des Modells.
 */
function buildShedModel(def: Extract<PropDef, { type: 'shed' }>, ctx: BuildContext): boolean {
  const src = cloneModel('shed');
  if (!src) return false;
  const rot = def.rot ?? 0;
  const raw = localBounds(src);
  const s = def.w / (raw.max.x - raw.min.x);
  const g = normalized(src, { scale: s });
  const size = localBounds(g).getSize(new THREE.Vector3());
  place(g, def.x, def.z, rot);
  ctx.group.add(g);
  const strip = mesh(boxGeo(size.x + 0.5, 0.03, size.z + 0.5, 1.2), mat(0xffffff, { map: gravelTexture(), roughness: 1 }), false, true);
  place(strip, def.x, def.z, rot, 0.015);
  ctx.group.add(strip);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: size.x + 0.5, d: size.z + 0.5, rot }, margin: 0.02 });
  return true;
}

function buildShed(def: Extract<PropDef, { type: 'shed' }>, ctx: BuildContext): void {
  if (buildShedModel(def, ctx)) return;
  const g = new THREE.Group();
  const wood = mat(0xffffff, { map: woodTexture('#7d5a3a'), roughness: 0.85 });
  const h = 2.1;
  const body = mesh(boxGeo(def.w, h, def.d, 1.5), wood);
  body.position.y = h / 2;
  g.add(body);
  const roof = mesh(boxGeo(def.w + 0.4, 0.08, def.d + 0.5), mat(0x2f3133, { roughness: 0.8 }));
  roof.position.y = h + 0.22;
  roof.rotation.x = 0.16;
  g.add(roof);
  const door = mesh(boxGeo(0.9, 1.8, 0.05), mat(0xffffff, { map: woodTexture('#5f4128') }));
  door.position.set(0, 0.92, def.d / 2 + 0.03);
  g.add(door);
  const handle = mesh(boxGeo(0.04, 0.12, 0.04), mat(0x222222, { metalness: 0.8, roughness: 0.3 }));
  handle.position.set(0.32, 0.95, def.d / 2 + 0.07);
  g.add(handle);
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  const strip = mesh(boxGeo(def.w + 0.5, 0.03, def.d + 0.5, 1.2), mat(0xffffff, { map: gravelTexture(), roughness: 1 }), false, true);
  place(strip, def.x, def.z, def.rot ?? 0, 0.015);
  ctx.group.add(strip);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: def.w + 0.5, d: def.d + 0.5, rot: def.rot }, margin: 0.02 });
}

export function buildTreeMesh(kind: 'round' | 'conifer' | 'birch', h: number, seed: number): THREE.Group {
  const g = new THREE.Group();
  const rng = createRng(seed);
  if (kind === 'conifer') {
    const trunk = mesh(new THREE.CylinderGeometry(0.12, 0.2, h * 0.3, 10), mat(0xffffff, { map: barkTexture() }));
    trunk.position.y = h * 0.15;
    g.add(trunk);
    const leaf = mat(0x1f3d1c, { roughness: 0.9, map: leafTexture() });
    for (let i = 0; i < 4; i++) {
      const r = (1 - i / 4) * h * 0.24 + 0.3;
      const cone = mesh(new THREE.ConeGeometry(r, h * 0.36, 10), leaf);
      cone.position.y = h * 0.25 + i * h * 0.17 + h * 0.15;
      g.add(cone);
    }
    return g;
  }
  const birch = kind === 'birch';
  const trunkH = h * (birch ? 0.6 : 0.48);
  const trunkR = birch ? 0.11 : 0.18 + h * 0.012;
  const trunk = mesh(
    new THREE.CylinderGeometry(trunkR * 0.65, trunkR, trunkH, 10),
    birch ? mat(0xe6e2d8, { roughness: 0.7 }) : mat(0xffffff, { map: barkTexture(), roughness: 0.95 }),
  );
  trunk.position.y = trunkH / 2;
  g.add(trunk);
  const leafColor = birch ? 0x7fae45 : [0xffffff, 0xd8f0c0, 0xc9e0a8][Math.floor(rng() * 3)];
  const leaf = mat(leafColor, { roughness: 0.9, map: leafTexture() });
  const crownR = h * (birch ? 0.2 : 0.27);
  const blobs = birch ? 3 : 5;
  for (let i = 0; i < blobs; i++) {
    const r = crownR * (0.65 + rng() * 0.45);
    const geo = blobGeometry(r, seed * 13 + i, 0.2, 2);
    const b = mesh(geo, leaf);
    const a = rng() * Math.PI * 2;
    const off = i === 0 ? 0 : crownR * 0.55;
    b.position.set(Math.cos(a) * off, trunkH + crownR * 0.55 + (i === 0 ? crownR * 0.35 : rng() * crownR * 0.4), Math.sin(a) * off);
    g.add(b);
  }
  return g;
}

const TREE_VARIANTS = ['tree0', 'tree1', 'tree2'];

/** Laubbaum aus tree.glb (3 Varianten, Wind-Animation per Morph Targets). */
export function buildTreeModel(h: number, seed: number, ctx: BuildContext | null): THREE.Object3D | null {
  const gltf = getGltf('tree');
  const src = cloneModel('tree', TREE_VARIANTS[Math.floor(createRng(seed * 13 + 3)() * TREE_VARIANTS.length)]);
  if (!gltf || !src) return null;
  const rng = createRng(seed * 7 + 1);
  // Ursprung der Varianten liegt bereits am Stammfuß
  const g = normalized(src, { height: h, rotY: rng() * Math.PI * 2, center: false });
  const clips = gltf.animations.filter((c) => c.tracks.some((t) => src.getObjectByName(t.name.split('.')[0])));
  if (ctx && clips.length) {
    const mixer = new THREE.AnimationMixer(src);
    const offset = rng();
    const speed = 0.8 + rng() * 0.4;
    for (const clip of clips) {
      const action = mixer.clipAction(clip);
      action.time = offset * clip.duration;
      action.timeScale = speed;
      action.play();
    }
    ctx.mixers.push(mixer);
  }
  return g;
}

function buildTree(def: Extract<PropDef, { type: 'tree' }>, ctx: BuildContext): void {
  const kind = def.kind ?? 'round';
  const h = def.h ?? 6;
  const seed = def.seed ?? Math.round(def.x * 31 + def.z * 17);
  // Alle Baumarten nutzen den Mix aus den drei Modellvarianten (Prozedural nur als Fallback)
  const t = buildTreeModel(h, seed, ctx) ?? buildTreeMesh(kind, h, seed);
  place(t, def.x, def.z);
  ctx.group.add(t);
  const trunkR = kind === 'birch' ? 0.11 : kind === 'conifer' ? 0.2 : 0.18 + h * 0.012;
  ctx.physics.addMeshCollider(t);
  groundDisk(ctx, def.x, def.z, trunkR + 0.45, mulchTexture());
  ctx.exclusions.push({ shape: { kind: 'circle', x: def.x, z: def.z, r: trunkR + 0.45 }, margin: 0 });
}

function buildBush(def: Extract<PropDef, { type: 'bush' }>, ctx: BuildContext): void {
  const g = new THREE.Group();
  const rng = createRng(def.seed ?? Math.round(def.x * 7 + def.z * 3));
  const leaf = mat(0xb5d49a, { roughness: 0.95, map: leafTexture() });
  for (let i = 0; i < 3; i++) {
    const r = def.r * (0.6 + rng() * 0.3);
    const b = mesh(blobGeometry(r, i + Math.round(def.x * 10), 0.25, 2), leaf);
    const a = rng() * Math.PI * 2;
    b.position.set(Math.cos(a) * def.r * 0.35, r * 0.85, Math.sin(a) * def.r * 0.35);
    g.add(b);
  }
  place(g, def.x, def.z);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  groundDisk(ctx, def.x, def.z, def.r + 0.2, mulchTexture());
  ctx.exclusions.push({ shape: { kind: 'circle', x: def.x, z: def.z, r: def.r + 0.2 }, margin: 0 });
}

// ---------------------------------------------------------------- Blumenbeet aus flowerbed_parts.glb
// Baukasten aus tools/build_flowerbed.py. Pflanzplan-Regeln wie dort (make_layout), damit Spiel und
// Schablone gleich aussehen: hohe Arten in der Mitte, mittlere/niedrige außen, Schleifenblume füllt Lücken.

const FLOWERBED = { curbLen: 0.5, curbT: 0.06, soilEdge: 0.105, soilMound: 0.025, lod1Distance: 12 } as const;

type FlowerName = 'allium' | 'lavender' | 'tulip_red' | 'tulip_yellow' | 'daisy' | 'hosta' | 'marigold' | 'iberis';

const FLOWERS: Record<FlowerName, { node: string; r: number; color: number; tall?: boolean }> = {
  allium: { node: 'Plant_Allium', r: 0.13, color: 0xa465dc, tall: true },
  lavender: { node: 'Plant_Lavender', r: 0.19, color: 0x8468d6, tall: true },
  tulip_red: { node: 'Plant_TulipRed', r: 0.14, color: 0xd81e2c },
  tulip_yellow: { node: 'Plant_TulipYellow', r: 0.14, color: 0xf7c200 },
  daisy: { node: 'Plant_Daisy', r: 0.15, color: 0xf6f3ea },
  hosta: { node: 'Plant_Hosta', r: 0.19, color: 0x3f7f45 },
  marigold: { node: 'Plant_Marigold', r: 0.13, color: 0xf98512 },
  iberis: { node: 'Plant_Iberis', r: 0.09, color: 0xffffff },
};
const EDGE_FLOWERS: FlowerName[] = ['tulip_red', 'tulip_yellow', 'daisy', 'marigold', 'hosta'];

interface FlowerSpot {
  name: FlowerName;
  x: number;
  z: number;
  r: number;
  rot: number;
  s: number;
}

/** Randbepflanzung aus den Beetfarben der Grundstücks-Definition (nächste Blütenfarbe); Funkie immer dabei. */
function flowerbedEdgeSpecies(colors?: number[]): FlowerName[] {
  if (!colors?.length) return EDGE_FLOWERS;
  const picked = new Set<FlowerName>(['hosta']);
  const a = new THREE.Color();
  const b = new THREE.Color();
  for (const hex of colors) {
    a.setHex(hex);
    let best: FlowerName = 'daisy';
    let bestD = Infinity;
    for (const n of Object.keys(FLOWERS) as FlowerName[]) {
      if (n === 'iberis') continue;
      b.setHex(FLOWERS[n].color);
      const dist = (a.r - b.r) ** 2 + (a.g - b.g) ** 2 + (a.b - b.b) ** 2;
      if (dist < bestD) {
        bestD = dist;
        best = n;
      }
    }
    if (!FLOWERS[best].tall) picked.add(best); // hohe Arten stehen ohnehin in der Mitte
  }
  return [...picked];
}

function flowerbedLayout(w: number, d: number, rng: () => number, edge: FlowerName[]): FlowerSpot[] {
  const placed: FlowerSpot[] = [];
  const count = new Map<FlowerName, number>();
  const groups: Record<'tall' | 'edge' | 'fill', FlowerName[]> = { tall: ['lavender', 'allium'], edge, fill: ['iberis'] };
  const bands: ['tall' | 'edge' | 'fill', number, number][] = [['tall', 0, 0.14], ['edge', 0.14, 0.5], ['edge', 0, 0.5], ['fill', 0, 0.5]];
  const fits = (x: number, z: number, r: number) =>
    Math.abs(x) <= w / 2 - r * 0.6 &&
    Math.abs(z) <= d / 2 - r * 0.6 &&
    placed.every((p) => Math.hypot(x - p.x, z - p.z) >= (r + p.r) * 0.8);
  for (const [cls, lo, hi] of bands) {
    const tries = Math.round(w * d * 400);
    for (let i = 0; i < tries; i++) {
      // ausgeglichen: die bisher seltenste Art der Zone bevorzugen
      let name = groups[cls][0];
      let best = Infinity;
      for (const n of groups[cls]) {
        const k = (count.get(n) ?? 0) + rng() * 1.5;
        if (k < best) {
          best = k;
          name = n;
        }
      }
      const r = FLOWERS[name].r;
      const x = (rng() - 0.5) * w;
      const z = (lo + rng() * (hi - lo)) * d * (rng() < 0.5 ? 1 : -1);
      if (fits(x, z, r)) {
        placed.push({ name, x, z, r, rot: rng() * Math.PI * 2, s: 0.88 + rng() * 0.24 });
        count.set(name, (count.get(name) ?? 0) + 1);
      }
    }
  }
  return placed;
}

function flowerbedSoilHeight(x: number, z: number, w: number, d: number): number {
  const ex = (2 * x) / w;
  const ez = (2 * z) / d;
  return FLOWERBED.soilEdge + FLOWERBED.soilMound * (1 - ex * ex) * (1 - ez * ez);
}

/**
 * Einheitliches Format für mergeGeometries: position/normal/color als Float32 (color RGB, linear), Index gesetzt.
 * Die GLB-Farben kommen als normalisierte Uint16-VEC4, die prozedurale Erde als Float32.
 */
function flowerbedGeo(src: THREE.BufferGeometry, m: THREE.Matrix4): THREE.BufferGeometry {
  const pos = src.getAttribute('position');
  const nrm = src.getAttribute('normal');
  const col = src.getAttribute('color');
  const n = pos.count;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const C = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    P[i * 3] = pos.getX(i);
    P[i * 3 + 1] = pos.getY(i);
    P[i * 3 + 2] = pos.getZ(i);
    N[i * 3] = nrm.getX(i);
    N[i * 3 + 1] = nrm.getY(i);
    N[i * 3 + 2] = nrm.getZ(i);
    C[i * 3] = col ? col.getX(i) : 1;
    C[i * 3 + 1] = col ? col.getY(i) : 1;
    C[i * 3 + 2] = col ? col.getZ(i) : 1;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(src.index ? Array.from(src.index.array as ArrayLike<number>) : [...Array(n).keys()]);
  return g.applyMatrix4(m);
}

/** Gewölbte Erde mit Farbrauschen + ein paar Kiesel (wie build_soil im Skript, aber für jede Beetgröße unverzerrt). */
function flowerbedSoil(w: number, d: number, seed: number, rng: () => number): THREE.BufferGeometry[] {
  const nx = Math.max(4, Math.round(w / 0.08));
  const nz = Math.max(4, Math.round(d / 0.08));
  const bump = valueNoise2D(seed);
  const grain = valueNoise2D(seed + 7);
  const dark = new THREE.Color(0x3b281c);
  const light = new THREE.Color(0x5c412c);
  const c = new THREE.Color();
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = -w / 2 + (w * i) / nx;
      const z = -d / 2 + (d * j) / nz;
      const edge = i === 0 || i === nx || j === 0 || j === nz;
      pos.push(x, flowerbedSoilHeight(x, z, w, d) + (edge ? 0 : 0.006 * (bump(x * 9, z * 9) * 2 - 1)), z);
      c.lerpColors(dark, light, Math.min(1, Math.max(0, 0.35 + 0.5 * (grain(x * 25, z * 25) * 2 - 1))));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const cc = a + nx + 1;
      idx.push(a, cc, b, b, cc, cc + 1);
    }
  }
  const soil = new THREE.BufferGeometry();
  soil.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  soil.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  soil.setIndex(idx);
  soil.computeVertexNormals();
  const out = [flowerbedGeo(soil, new THREE.Matrix4())];
  soil.dispose();

  const pebble = mergeVertices(new THREE.IcosahedronGeometry(1, 0).deleteAttribute('normal').deleteAttribute('uv'));
  pebble.computeVertexNormals();
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const pc = new THREE.Color();
  for (let i = 0, n = Math.round(w * d * 9); i < n; i++) {
    const x = (rng() - 0.5) * (w - 0.04);
    const z = (rng() - 0.5) * (d - 0.04);
    const r = 0.007 + rng() * 0.009;
    m.compose(p.set(x, flowerbedSoilHeight(x, z, w, d), z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rng() * 6), s.set(r, r * 0.6, r));
    const g = flowerbedGeo(pebble, m);
    pc.setHex(0x6e675e).lerp(light, rng() * 0.7);
    const ca = g.getAttribute('color') as THREE.BufferAttribute;
    for (let k = 0; k < ca.count; k++) ca.setXYZ(k, pc.r, pc.g, pc.b);
    out.push(g);
  }
  pebble.dispose();
  return out;
}

/** Baut das Beet aus dem Modell-Baukasten. false = Modell fehlt -> prozeduraler Platzhalter. */
function buildFlowerbedModel(def: Extract<PropDef, { type: 'bed' }>, ctx: BuildContext): boolean {
  if (!hasModel('flowerbed')) return false;
  const part = (node: string) => bakedParts('flowerbed', node)[0];
  const curbs = ['Curb_A', 'Curb_B', 'Curb_C'].map(part).filter((c): c is BakedPart => !!c);
  const corner = part('Corner');
  const plantMat = part('Plant_Daisy')?.material;
  if (curbs.length < 3 || !corner || !plantMat) return false;

  const { w, d } = def;
  const seed = Math.round(def.x * 100 + def.z * 37);
  const rng = createRng(seed);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const up = THREE.Object3D.DEFAULT_UP;

  // Erde + Kantensteine (+ Eckpfosten) -> ein Mesh
  const hard = flowerbedSoil(w, d, seed, rng);
  const off = FLOWERBED.curbT / 2;
  for (const side of [-1, 1]) {
    for (const [len, along] of [[w, 'x'], [d, 'z']] as const) {
      const n = Math.max(1, Math.round(len / FLOWERBED.curbLen));
      for (let i = 0; i < n; i++) {
        const t = -len / 2 + (len * (i + 0.5)) / n;
        const yaw = (along === 'x' ? 0 : Math.PI / 2) + (side < 0 ? Math.PI : 0) + THREE.MathUtils.degToRad((rng() - 0.5) * 1.6);
        if (along === 'x') p.set(t, (rng() - 0.5) * 0.006, side * (d / 2 + off));
        else p.set(side * (w / 2 + off), (rng() - 0.5) * 0.006, t);
        m.compose(p, q.setFromAxisAngle(up, yaw), s.set(len / n / FLOWERBED.curbLen, 1, 1));
        hard.push(flowerbedGeo(curbs[Math.floor(rng() * 3)].geometry, m));
      }
    }
  }
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      m.makeTranslation(sx * (w / 2 + off), 0, sz * (d / 2 + off));
      hard.push(flowerbedGeo(corner.geometry, m));
    }
  }

  // Pflanzen: LOD0 und LOD1 aus demselben Pflanzplan
  const spots = flowerbedLayout(w, d, rng, flowerbedEdgeSpecies(def.colors));
  const levels: THREE.BufferGeometry[][] = [[], []];
  for (const spot of spots) {
    m.compose(p.set(spot.x, flowerbedSoilHeight(spot.x, spot.z, w, d) - 0.005, spot.z), q.setFromAxisAngle(up, spot.rot), s.setScalar(spot.s));
    levels.forEach((list, lod) => {
      const src = part(FLOWERS[spot.name].node + (lod ? '_LOD1' : ''));
      if (src) list.push(flowerbedGeo(src.geometry, m));
    });
  }

  const hardGeo = mergeGeometries(hard);
  hard.forEach((g) => g.dispose());
  if (!hardGeo) return false;
  const g = new THREE.Group();
  const hardMesh = new THREE.Mesh(hardGeo, curbs[0].material);
  hardMesh.castShadow = true;
  hardMesh.receiveShadow = true;
  g.add(hardMesh);
  const lod = new THREE.LOD();
  levels.forEach((list, i) => {
    const merged = list.length ? mergeGeometries(list) : null;
    list.forEach((geo) => geo.dispose());
    if (!merged) return;
    const pm = new THREE.Mesh(merged, plantMat);
    pm.castShadow = true;
    pm.receiveShadow = true;
    lod.addLevel(pm, i === 0 ? 0 : FLOWERBED.lod1Distance);
  });
  g.add(lod);
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  return true;
}

function buildBed(def: Extract<PropDef, { type: 'bed' }>, ctx: BuildContext): void {
  if (buildFlowerbedModel(def, ctx)) {
    bedCollision(def, ctx);
    return;
  }
  const g = new THREE.Group();
  const soil = mesh(boxGeo(def.w, 0.12, def.d, 1), mat(0xffffff, { map: soilTexture(), roughness: 1 }), false, true);
  soil.position.y = 0.06;
  g.add(soil);
  const edge = mat(0x9b968c, { roughness: 0.9 });
  const eh = 0.16;
  for (const s of [-1, 1]) {
    const a = mesh(boxGeo(def.w + 0.12, eh, 0.06), edge);
    a.position.set(0, eh / 2, (s * (def.d + 0.06)) / 2);
    const b = mesh(boxGeo(0.06, eh, def.d), edge);
    b.position.set((s * (def.w + 0.06)) / 2, eh / 2, 0);
    g.add(a, b);
  }
  // Blumen (instanziert)
  const colors = def.colors ?? [0xe8434f, 0xf4c430, 0xb05fd6, 0xffffff, 0xff8a3d];
  const rng = createRng(Math.round(def.x * 100 + def.z * 37));
  const count = Math.max(6, Math.round(def.w * def.d * 14));
  const headGeo = cachedGeo('flowerhead', () => new THREE.IcosahedronGeometry(0.05, 0));
  const stemGeo = cachedGeo('flowerstem', () => new THREE.CylinderGeometry(0.008, 0.01, 1, 4).translate(0, 0.5, 0));
  const leafGeo = cachedGeo('flowerleaf', () => blobGeometry(0.09, 5, 0.3, 1));
  const heads = new THREE.InstancedMesh(headGeo, mat(0xffffff, { roughness: 0.6 }), count);
  const stems = new THREE.InstancedMesh(stemGeo, mat(0x3f6e24, { roughness: 0.9 }), count);
  const leaves = new THREE.InstancedMesh(leafGeo, mat(0x3c6b22, { roughness: 0.9 }), count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = (rng() - 0.5) * (def.w - 0.15);
    const z = (rng() - 0.5) * (def.d - 0.15);
    const h = 0.25 + rng() * 0.3;
    p.set(x, 0.12, z);
    sc.set(1, h, 1);
    m.compose(p, q.identity(), sc);
    stems.setMatrixAt(i, m);
    p.set(x, 0.12 + h, z);
    const s = 0.8 + rng() * 0.6;
    sc.set(s, s * 0.7, s);
    m.compose(p, q, sc);
    heads.setMatrixAt(i, m);
    heads.setColorAt(i, col.setHex(colors[Math.floor(rng() * colors.length)]));
    p.set(x, 0.16, z);
    sc.setScalar(0.8 + rng() * 0.6);
    m.compose(p, q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6), sc);
    leaves.setMatrixAt(i, m);
  }
  for (const im of [heads, stems, leaves]) {
    im.castShadow = true;
    im.receiveShadow = true;
    g.add(im);
  }
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  bedCollision(def, ctx);
}

/** Rasen-Aussparung: Innenmaß + 6 cm Kante je Seite (gilt für Modell und Platzhalter). Kollider kommt aus dem Mesh. */
function bedCollision(def: Extract<PropDef, { type: 'bed' }>, ctx: BuildContext): void {
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: def.w + 0.12, d: def.d + 0.12, rot: def.rot }, margin: 0.04 });
}

function buildPath(def: Extract<PropDef, { type: 'path' }>, ctx: BuildContext): void {
  const tex = def.surface === 'gravel' ? gravelTexture() : pavingTexture();
  const p = mesh(boxGeo(def.w, 0.04, def.d, def.surface === 'gravel' ? 1.2 : 1.6), mat(0xffffff, { map: tex, roughness: 0.9 }), false, true);
  place(p, def.x, def.z, def.rot ?? 0, 0.02);
  ctx.group.add(p);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: def.w, d: def.d, rot: def.rot }, margin: 0 });
}

const MANHOLE_R = 0.32;
const MANHOLE_H = 0.05;

/**
 * Gullideckel: flache Spielvariante (5 cm, Ursprung = Mitte Unterseite) steht auf dem Boden.
 * Die Löcher sind Sacklöcher mit schwarzem Boden – nicht versenken, sonst schneidet die Bodenebene hinein.
 * Flach genug zum Überfahren -> kein Kollider, nur Rasen-Aussparung.
 */
function buildManhole(def: Extract<PropDef, { type: 'manhole' }>, ctx: BuildContext): void {
  const src = cloneModel('manhole');
  const obj = src ?? mesh(
    cachedGeo('manhole-fallback', () => new THREE.CylinderGeometry(MANHOLE_R, MANHOLE_R, MANHOLE_H, 32).translate(0, MANHOLE_H / 2, 0)),
    mat(0x6e4426, { roughness: 0.9 }),
    false,
    true,
  );
  if (src) obj.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = false; });
  place(obj, def.x, def.z, def.rot ?? 0);
  ctx.group.add(obj);
  ctx.exclusions.push({ shape: { kind: 'circle', x: def.x, z: def.z, r: MANHOLE_R }, margin: 0.03 });
}

function buildStone(def: Extract<PropDef, { type: 'stone' }>, ctx: BuildContext): void {
  const geo = cachedGeo(`stone-${def.r}`, () => new THREE.CylinderGeometry(def.r, def.r * 1.03, 0.05, 20));
  const s = mesh(geo, mat(0xb4afa5, { roughness: 0.85, map: gravelTexture() }), false, true);
  s.position.set(def.x, 0.025, def.z);
  ctx.group.add(s);
  ctx.exclusions.push({ shape: { kind: 'circle', x: def.x, z: def.z, r: def.r }, margin: 0 });
}

function segmentInfo(from: Vec2, to: Vec2) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const rot = -Math.atan2(dz, dx);
  return { dx, dz, len, rot, cx: (from[0] + to[0]) / 2, cz: (from[1] + to[1]) / 2 };
}

/** Zaunvariante aus fence.glb passend zur gewünschten Farbe. */
function fenceVariant(color: number | undefined): 'white' | 'wood' | 'gray' {
  if (color === undefined) return 'white';
  const c = new THREE.Color(color);
  const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  if (l > 0.6) return 'white';
  if (l < 0.12) return 'gray';
  return 'wood';
}

function buildFenceModel(len: number, color: number | undefined): THREE.Group | null {
  const variant = fenceVariant(color);
  const panel = bakedParts('fence', `fence_${variant}`);
  const post = bakedParts('fence', `post_${variant}`);
  if (!panel.length || !post.length) return null;
  const pb = panel[0].geometry.boundingBox!;
  const panelLen = pb.max.x - pb.min.x;
  const n = Math.max(1, Math.round(len / panelLen));
  const step = len / n;
  const g = new THREE.Group();
  const m = new THREE.Matrix4();
  const addInstanced = (parts: typeof panel, count: number, matrixAt: (i: number) => THREE.Matrix4) => {
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, count);
      for (let i = 0; i < count; i++) im.setMatrixAt(i, matrixAt(i));
      im.castShadow = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      g.add(im);
    }
  };
  addInstanced(panel, n, (i) => m.makeScale(step / panelLen, 1, 1).setPosition(-len / 2 + step * (i + 0.5), 0, 0));
  addInstanced(post, n + 1, (i) => m.makeTranslation(-len / 2 + step * i, 0, 0));
  return g;
}

function buildFence(def: Extract<PropDef, { type: 'fence' }>, ctx: BuildContext): void {
  const { len, rot, cx, cz } = segmentInfo(def.from, def.to);
  const model = buildFenceModel(len, def.color);
  if (model) {
    place(model, cx, cz, rot);
    ctx.group.add(model);
    ctx.physics.addMeshCollider(model);
    ctx.exclusions.push({ shape: { kind: 'rect', x: cx, z: cz, w: len, d: 0.2, rot }, margin: 0.1 });
    return;
  }
  const g = new THREE.Group();
  const paint = mat(def.color ?? 0xf1efe8, { roughness: 0.7 });
  const postGeo = cachedGeo('fencepost', () => boxGeo(0.09, 1.1, 0.09));
  const posts = Math.max(2, Math.ceil(len / 2) + 1);
  for (let i = 0; i < posts; i++) {
    const p = mesh(postGeo, paint);
    p.position.set(-len / 2 + (len * i) / (posts - 1), 0.55, 0);
    g.add(p);
  }
  for (const y of [0.3, 0.8]) {
    const rail = mesh(boxGeo(len, 0.07, 0.035), paint);
    rail.position.set(0, y, 0.05);
    g.add(rail);
  }
  const n = Math.floor(len / 0.14);
  const picketGeo = cachedGeo('picket', () => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.035, 0);
    shape.lineTo(0.035, 0);
    shape.lineTo(0.035, 0.88);
    shape.lineTo(0, 0.95);
    shape.lineTo(-0.035, 0.88);
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
  });
  const pickets = new THREE.InstancedMesh(picketGeo, paint, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    m.makeTranslation(-len / 2 + 0.07 + i * 0.14, 0.04, 0.07);
    pickets.setMatrixAt(i, m);
  }
  pickets.castShadow = true;
  pickets.receiveShadow = true;
  g.add(pickets);
  place(g, cx, cz, rot);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: cx, z: cz, w: len, d: 0.2, rot }, margin: 0.1 });
}

function buildHedge(def: Extract<PropDef, { type: 'hedge' }>, ctx: BuildContext): void {
  const { len, rot, cx, cz } = segmentInfo(def.from, def.to);
  const h = def.h ?? 1.7;
  const t = def.t ?? 0.8;
  const leaf = mat(0x9cc283, { roughness: 0.95, map: leafTexture() });
  const hedge = mesh(boxGeo(len, h, t, 1.4), leaf);
  place(hedge, cx, cz, rot, h / 2);
  ctx.group.add(hedge);
  const rng = createRng(Math.round(cx * 13 + cz * 7));
  const tops = Math.max(2, Math.round(len / 0.9));
  const topGeo = cachedGeo(`hedgetop-${t}`, () => blobGeometry(t * 0.55, 3, 0.25, 1));
  for (let i = 0; i < tops; i++) {
    const b = mesh(topGeo, leaf);
    const lx = -len / 2 + (len * (i + 0.5)) / tops;
    b.position.set(lx, h / 2 - 0.05 + rng() * 0.1, 0);
    b.scale.set(1.2, 0.6, 1);
    hedge.add(b);
  }
  ctx.physics.addMeshCollider(hedge);
  ctx.exclusions.push({ shape: { kind: 'rect', x: cx, z: cz, w: len, d: t, rot }, margin: 0.12 });
}

let netMaterial: THREE.MeshStandardMaterial | null = null;

/** Halbtransparentes Sicherheitsnetz mit Maschen-Textur. */
function trampolineNetMaterial(): THREE.MeshStandardMaterial {
  if (netMaterial) return netMaterial;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  g.fillStyle = '#202020';
  g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 32, 3);
  g.fillRect(0, 0, 3, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 11); // ca. 10-cm-Maschen
  netMaterial = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.9,
    alphaMap: tex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return netMaterial;
}

function buildTrampoline(def: Extract<PropDef, { type: 'trampoline' }>, ctx: BuildContext): void {
  const src = cloneModel('trampoline');
  if (src) {
    const net = src.getObjectByName('net') as THREE.Mesh | undefined;
    if (net) {
      net.material = trampolineNetMaterial();
      net.castShadow = false;
    }
    const tb = localBounds(src);
    const radius = (tb.max.x - tb.min.x) / 2;
    const t = normalized(src, { scale: def.r / radius });
    place(t, def.x, def.z);
    ctx.group.add(t);
    ctx.physics.addMeshCollider(t);
    ctx.exclusions.push({ shape: { kind: 'circle', x: def.x, z: def.z, r: def.r }, margin: 0.1 });
    return;
  }
  const g = new THREE.Group();
  const metal = mat(0x8e969c, { metalness: 0.8, roughness: 0.35 });
  const legs = 6;
  for (let i = 0; i < legs; i++) {
    const a = (i / legs) * Math.PI * 2;
    const leg = mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 8), metal);
    leg.position.set(Math.cos(a) * def.r * 0.95, 0.42, Math.sin(a) * def.r * 0.95);
    g.add(leg);
  }
  const frame = mesh(new THREE.TorusGeometry(def.r, 0.035, 8, 48).rotateX(Math.PI / 2), metal);
  frame.position.y = 0.85;
  const pad = mesh(new THREE.TorusGeometry(def.r - 0.12, 0.12, 8, 48).rotateX(Math.PI / 2), mat(0x2f78c4, { roughness: 0.6 }));
  pad.scale.y = 0.35;
  pad.position.y = 0.88;
  const matMesh = mesh(new THREE.CircleGeometry(def.r - 0.2, 40).rotateX(-Math.PI / 2), mat(0x111111, { roughness: 0.7 }));
  matMesh.position.y = 0.86;
  g.add(frame, pad, matMesh);
  place(g, def.x, def.z);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'circle', x: def.x, z: def.z, r: def.r }, margin: 0.1 });
}

const GNOME_R = 0.15;

/** Gartenzwerg aus gnome.glb (55 cm, Ursprung = Fußsohle). Ohne Modell: einfacher Platzhalter aus Primitiven. */
function buildGnome(def: Extract<PropDef, { type: 'gnome' }>, ctx: BuildContext): void {
  const g = cloneModel('gnome') ?? proceduralGnome();
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'circle', x: def.x, z: def.z, r: GNOME_R }, margin: 0.1 });
}

function proceduralGnome(): THREE.Group {
  const g = new THREE.Group();
  const body = mesh(new THREE.ConeGeometry(0.13, 0.3, 14), mat(0x2f62b5, { roughness: 0.6 }));
  body.position.y = 0.15;
  const head = mesh(new THREE.SphereGeometry(0.075, 14, 10), mat(0xf0c3a0, { roughness: 0.6 }));
  head.position.y = 0.34;
  const beard = mesh(new THREE.ConeGeometry(0.07, 0.16, 12), mat(0xf5f5f5, { roughness: 0.9 }));
  beard.rotation.x = Math.PI;
  beard.position.set(0, 0.28, 0.045);
  const hat = mesh(new THREE.ConeGeometry(0.085, 0.24, 14), mat(0xd42a2a, { roughness: 0.6 }));
  hat.position.y = 0.48;
  hat.rotation.z = 0.15;
  const nose = mesh(new THREE.SphereGeometry(0.022, 8, 6), mat(0xe8a08a));
  nose.position.set(0, 0.34, 0.075);
  g.add(body, head, beard, hat, nose);
  return g;
}

/** Gartenbank aus bench.glb (3D-Scan, <1000 Dreiecke, 360p), ~1,8 m lang entlang X (Steinbank, symmetrisch). */
function buildBenchModel(def: Extract<PropDef, { type: 'bench' }>, ctx: BuildContext): boolean {
  const src = cloneModel('bench');
  if (!src) return false;
  const raw = localBounds(src);
  const rawSize = raw.getSize(new THREE.Vector3());
  const s = 1.8 / Math.max(rawSize.x, rawSize.z);
  const g = normalized(src, { scale: s, rotY: rawSize.z > rawSize.x ? Math.PI / 2 : 0 });
  const size = localBounds(g).getSize(new THREE.Vector3());
  const rot = def.rot ?? 0;
  place(g, def.x, def.z, rot);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: size.x + 0.1, d: size.z + 0.1, rot: def.rot }, margin: 0.1 });
  return true;
}

function buildBench(def: Extract<PropDef, { type: 'bench' }>, ctx: BuildContext): void {
  if (buildBenchModel(def, ctx)) return;
  const g = new THREE.Group();
  const wood = mat(0xffffff, { map: woodTexture('#8a6340'), roughness: 0.8 });
  const iron = mat(0x222222, { roughness: 0.5, metalness: 0.6 });
  for (let i = 0; i < 3; i++) {
    const plank = mesh(boxGeo(1.6, 0.04, 0.12), wood);
    plank.position.set(0, 0.45, -0.15 + i * 0.14);
    g.add(plank);
  }
  for (let i = 0; i < 2; i++) {
    const plank = mesh(boxGeo(1.6, 0.12, 0.04), wood);
    plank.position.set(0, 0.62 + i * 0.16, -0.24);
    plank.rotation.x = -0.15;
    g.add(plank);
  }
  for (const s of [-1, 1]) {
    const leg = mesh(boxGeo(0.06, 0.45, 0.45), iron);
    leg.position.set(s * 0.7, 0.225, -0.02);
    g.add(leg);
  }
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: 1.7, d: 0.6, rot: def.rot }, margin: 0.1 });
}

function buildTable(def: Extract<PropDef, { type: 'table' }>, ctx: BuildContext): void {
  const g = new THREE.Group();
  const wood = mat(0xffffff, { map: woodTexture('#9a7048'), roughness: 0.8 });
  const top = mesh(boxGeo(1.6, 0.05, 0.9), wood);
  top.position.y = 0.75;
  g.add(top);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = mesh(boxGeo(0.07, 0.73, 0.07), wood);
    leg.position.set(sx * 0.7, 0.365, sz * 0.36);
    g.add(leg);
  }
  const umb = mesh(new THREE.ConeGeometry(1.3, 0.5, 8, 1, true), mat(0xf2efe6, { roughness: 0.8, side: THREE.DoubleSide }));
  umb.position.y = 2.2;
  const pole = mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.2, 8), mat(0xdddddd, { metalness: 0.6, roughness: 0.3 }));
  pole.position.y = 1.1;
  g.add(umb, pole);
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
}

// ---------- Teich (Medium Poly) ----------
// Der Rasenboden ist eine flache Ebene, also kein echtes Loch: flache Mulde mit Uferwulst,
// die Tiefe entsteht über einen Farbverlauf des Bodens (Mitte dunkel) unter halbtransparentem Wasser.
const POND_WATER_Y = 0.07;
let pondVcMat: THREE.MeshStandardMaterial | null = null;
let pondWaterMat: THREE.MeshPhongMaterial | null = null;
function pondMaterials(): { vc: THREE.MeshStandardMaterial; water: THREE.MeshPhongMaterial } {
  pondVcMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, envMapIntensity: 0.35 });
  pondWaterMat ??= new THREE.MeshPhongMaterial({
    color: 0x23605a, specular: 0x5a6a6a, shininess: 70, flatShading: true,
    transparent: true, opacity: 0.68, depthWrite: false,
  });
  return { vc: pondVcMat, water: pondWaterMat };
}

const sstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const hash3 = (x: number, y: number, z: number, s: number): number => {
  const v = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + s * 19.3) * 43758.5453;
  return v - Math.floor(v);
};

function pondWaveY(x: number, z: number, t: number): number {
  return POND_WATER_Y + 0.009 * Math.sin(x * 2.6 + t * 1.3) + 0.007 * Math.sin(z * 3.4 - t * 1.05) + 0.003 * Math.sin((x + z) * 6 + t * 2.2);
}

/** Polar-Gitter in normierten Koordinaten: Ring d=1 liegt genau auf der Uferlinie. */
function pondGrid(R: (a: number) => number, dVals: number[], segs: number) {
  const pts: { x: number; z: number; d: number }[] = [{ x: 0, z: 0, d: 0 }];
  for (let i = 1; i < dVals.length; i++) {
    for (let j = 0; j < segs; j++) {
      const a = ((j + (i % 2) * 0.5) / segs) * Math.PI * 2;
      const rad = dVals[i] * R(a);
      pts.push({ x: Math.cos(a) * rad, z: Math.sin(a) * rad, d: dVals[i] });
    }
  }
  const tris: number[] = [];
  for (let j = 0; j < segs; j++) tris.push(0, 1 + ((j + 1) % segs), 1 + j);
  for (let i = 1; i < dVals.length - 1; i++) {
    const o = 1 + (i - 1) * segs, n = o + segs;
    for (let j = 0; j < segs; j++) {
      const j1 = (j + 1) % segs, a = o + j, b = o + j1, c = n + j, e = n + j1;
      if (i % 2) tris.push(a, b, e, a, e, c);
      else tris.push(a, b, c, b, e, c);
    }
  }
  return { pts, tris };
}

function colored(geo: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.deleteAttribute('uv');
  const n = g.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([color.r, color.g, color.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

function pondRockGeo(size: number, s: number, flat: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(size, 1);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    // Hash über die gerundete Position: doppelte Eckpunkte bekommen denselben Versatz, keine Risse
    const k = 1 + (hash3(Math.round(x * 1e3), Math.round(y * 1e3), Math.round(z * 1e3), s) - 0.5) * 0.42;
    p.setXYZ(i, x * k * 1.15, Math.max(y * k * flat, -size * 0.25), z * k);
  }
  return g;
}

function buildPond(def: Extract<PropDef, { type: 'pond' }>, ctx: BuildContext): void {
  const { vc, water: waterMat } = pondMaterials();
  const g = new THREE.Group();
  const seed = Math.round(def.x * 11 + def.z * 5) + 1000;
  const rng = createRng(seed);
  const r = def.r;
  const ph = [rng() * 6.3, rng() * 6.3, rng() * 6.3];
  const k = [0.14 + rng() * 0.08, 0.06 + rng() * 0.06, 0.03 + rng() * 0.03];
  const R = (a: number): number => r * (1 + k[0] * Math.sin(2 * a + ph[0]) + k[1] * Math.sin(3 * a + ph[1]) + k[2] * Math.sin(5 * a + ph[2]));
  const reedA = rng() * Math.PI * 2;
  const beachA = reedA + Math.PI * (0.9 + rng() * 0.4);
  const inGap = (a: number): boolean => {
    const rel = (x: number) => ((a - x) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    return rel(reedA - 0.05) < 0.55 || rel(beachA) < 0.35;
  };

  // Becken + Uferwulst (eine Mesh, Farbe pro Dreieck)
  {
    const { pts, tris } = pondGrid(R, [0, 0.08, 0.2, 0.34, 0.48, 0.6, 0.7, 0.79, 0.86, 0.92, 0.97, 1, 1.05, 1.12, 1.2], 56);
    const ys = pts.map((p) => {
      const n = (hash3(p.x, 2, p.z, seed) - 0.5) * 0.02 * sstep(0.3, 0.9, p.d);
      if (p.d <= 1) return 0.014 + 0.08 * sstep(0.55, 1, p.d) + n;
      return 0.094 * (1 - sstep(1.02, 1.2, p.d)) + 0.002;
    });
    const pos: number[] = [], col: number[] = [];
    const mud = new THREE.Color(0x7a6446), sand = new THREE.Color(0xa48f68), deep = new THREE.Color(0x1d3134), shal = new THREE.Color(0x56634a);
    const tmp = new THREE.Color();
    for (let i = 0; i < tris.length; i += 3) {
      const ids = [tris[i], tris[i + 1], tris[i + 2]];
      const d = (pts[ids[0]].d + pts[ids[1]].d + pts[ids[2]].d) / 3, v = rng();
      if (d < 0.93) tmp.copy(shal).lerp(deep, 1 - sstep(0.2, 0.9, d)).offsetHSL(0, 0, (v - 0.5) * 0.04 * sstep(0.2, 0.5, d));
      else tmp.copy(mud).lerp(sand, v * 0.6);
      for (const id of ids) {
        pos.push(pts[id].x, ys[id], pts[id].z);
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    g.add(mesh(geo, vc, false, true));
  }

  // Wasser: wogende Facetten (flatShading rechnet die Normalen im Shader, nur Positionen aktualisieren)
  {
    const { pts, tris } = pondGrid(R, [0, 0.07, 0.2, 0.33, 0.46, 0.58, 0.69, 0.79, 0.87, 0.94, 1.0], 40);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((p) => [p.x, POND_WATER_Y, p.z]), 3));
    geo.setIndex(tris);
    geo.computeVertexNormals();
    const water = mesh(geo, waterMat, false, true);
    water.renderOrder = 2;
    g.add(water);
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    ctx.tickers.push((t) => {
      for (let i = 0; i < p.count; i++) p.setY(i, pondWaveY(p.getX(i), p.getZ(i), t));
      p.needsUpdate = true;
    });
  }

  // Ufersteine: alle in eine Geometrie
  {
    const tones = [0x7d6f5c, 0x6c6150, 0x887b66, 0x625849, 0x8f7c60].map((c) => new THREE.Color(c));
    const parts: THREE.BufferGeometry[] = [];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
    const addRock = (size: number, s: number, flat: number, x: number, y: number, z: number, rx: number, ry: number, rz: number) => {
      const geo = colored(pondRockGeo(size, s, flat), tones[Math.floor(rng() * tones.length)]);
      geo.applyMatrix4(m4.compose(pv.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), sc));
      parts.push(geo);
    };
    const n = Math.round((2 * Math.PI * r) / 0.42);
    for (let i = 0; i < n; i++) {
      const a = ((i + rng() * 0.4) / n) * Math.PI * 2;
      if (inGap(a)) continue;
      const size = 0.16 + rng() * 0.15, d = R(a) * (1.0 + rng() * 0.08);
      addRock(size, seed + i, 0.55 + rng() * 0.25, Math.cos(a) * d, 0.09 + size * 0.05, Math.sin(a) * d, (rng() - 0.5) * 0.4, rng() * 6.3, (rng() - 0.5) * 0.4);
      if (rng() < 0.45) {
        const s2 = size * (0.4 + rng() * 0.3), inside = rng() < 0.5, d2 = d + (inside ? -1 : 1) * (size + s2) * 0.7;
        addRock(s2, seed + i * 7, 0.6, Math.cos(a + 0.05) * d2, inside ? POND_WATER_Y + 0.01 : 0.05, Math.sin(a + 0.05) * d2, 0, rng() * 6.3, 0);
      }
    }
    // Kieselstrand in der Lücke
    for (let i = 0; i < 9; i++) {
      const a = beachA + rng() * 0.35, d = R(a) * (0.97 + rng() * 0.12);
      addRock(0.04 + rng() * 0.04, seed + 500 + i, 0.5, Math.cos(a) * d, 0.08, Math.sin(a) * d, 0, rng() * 6.3, 0);
    }
    g.add(mesh(mergeGeometries(parts)!, vc, true, true));
    parts.forEach((p) => p.dispose());
  }

  // Seerosen (treiben mit den Wellen)
  {
    const padMats = [mat(0x3f8a34, { roughness: 0.6, side: THREE.DoubleSide, flatShading: true }), mat(0x5a9e3c, { roughness: 0.6, side: THREE.DoubleSide, flatShading: true })];
    const petalA = mat(0xffb3cb, { roughness: 0.5, flatShading: true }), petalB = mat(0xfff3f6, { roughness: 0.5, flatShading: true }), core = mat(0xffd23f, { roughness: 0.5, flatShading: true });
    const n = 5 + Math.floor(rng() * 4);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, d = R(a) * (0.3 + rng() * 0.45), size = 0.13 + rng() * 0.1;
      const pad = new THREE.Group();
      pad.add(mesh(new THREE.CircleGeometry(size, 11, 0.25, Math.PI * 1.86).rotateX(-Math.PI / 2), padMats[i % 2], false, true));
      if (i % 3 === 0) {
        const fl = new THREE.Group();
        for (let j = 0; j < 7; j++) {
          const p = mesh(new THREE.ConeGeometry(0.03, 0.09, 4), j % 2 ? petalA : petalB, true, false);
          const ang = (j / 7) * Math.PI * 2;
          p.position.set(Math.cos(ang) * 0.035, 0.035, Math.sin(ang) * 0.035);
          p.rotation.set(0, -ang, 0);
          p.rotateZ(-0.6);
          fl.add(p);
        }
        const c = mesh(new THREE.IcosahedronGeometry(0.022, 0), core, false, false);
        c.position.y = 0.035;
        fl.add(c);
        fl.position.set(size * 0.2, 0, -size * 0.1);
        pad.add(fl);
      }
      const x = Math.cos(a) * d, z = Math.sin(a) * d, rot = rng() * 6.3, pp = rng() * 6;
      pad.position.set(x, POND_WATER_Y + 0.004, z);
      g.add(pad);
      ctx.tickers.push((t) => {
        pad.position.y = pondWaveY(x, z, t) + 0.004;
        pad.rotation.y = rot + Math.sin(t * 0.4 + pp) * 0.08;
      });
    }
  }

  // Schilf mit Rohrkolben: pro Büschel eine Geometrie, das Büschel wiegt sich
  {
    const greens = [0x5f8f3a, 0x7aa548, 0x4f7a32].map((c) => new THREE.Color(c));
    const brown = new THREE.Color(0x6b4428);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3();
    for (let c = 0; c < 3; c++) {
      const a = reedA + ((c + 0.5) / 3) * 0.45 + (rng() - 0.5) * 0.15, d = R(a) * (0.93 + rng() * 0.14);
      const parts: THREE.BufferGeometry[] = [];
      const blades = 9 + Math.floor(rng() * 5);
      for (let i = 0; i < blades; i++) {
        const h = 0.6 + rng() * 0.7, bx = (rng() - 0.5) * 0.3, bz = (rng() - 0.5) * 0.3;
        q.setFromEuler(e.set((rng() - 0.5) * 0.25, 0, (rng() - 0.5) * 0.25));
        const base = new THREE.Matrix4().compose(pv.set(bx, 0, bz), q, sc);
        const blade = colored(new THREE.ConeGeometry(0.022, h, 4).translate(0, h / 2, 0), greens[i % 3]);
        parts.push(blade.applyMatrix4(base));
        if (rng() < 0.35) {
          const head = colored(new THREE.CylinderGeometry(0.03, 0.03, 0.16, 6).translate(0, h * 0.82, 0), brown);
          parts.push(head.applyMatrix4(m4.copy(base)));
        }
      }
      const clump = mesh(mergeGeometries(parts)!, vc, true, false);
      parts.forEach((p) => p.dispose());
      clump.position.set(Math.cos(a) * d, 0.04, Math.sin(a) * d);
      g.add(clump);
      const pp = rng() * 6;
      ctx.tickers.push((t) => {
        clump.rotation.x = Math.sin(t * 1.4 + pp) * 0.035;
        clump.rotation.z = Math.sin(t * 1.1 + pp * 1.3) * 0.045;
      });
    }
  }

  // Kois
  {
    const colors: [number, number][] = [[0xff7a2a, 0xfff4ea], [0xfff4ea, 0xe0402a], [0xffa531, 0xffa531]];
    for (let i = 0; i < 3; i++) {
      const [c1, c2] = colors[i];
      const f = new THREE.Group();
      const body = mesh(new THREE.SphereGeometry(0.06, 8, 5), mat(c1, { roughness: 0.4, flatShading: true }), false, false);
      body.scale.set(2.3, 0.55, 0.9);
      const tail = mesh(new THREE.ConeGeometry(0.045, 0.1, 4), mat(c2, { roughness: 0.4, flatShading: true }), false, false);
      tail.rotation.z = Math.PI / 2;
      tail.position.x = -0.17;
      tail.scale.z = 0.3;
      f.add(body, tail);
      g.add(f);
      const rad = 0.3 + rng() * 0.25, sp = (0.25 + rng() * 0.2) * (i % 2 ? -1 : 1), p0 = rng() * 6.3;
      ctx.tickers.push((t) => {
        const a = p0 + t * sp, ra = R(a) * rad;
        f.position.set(Math.cos(a) * ra, 0.045, Math.sin(a) * ra);
        f.rotation.y = -a - (sp > 0 ? Math.PI / 2 : -Math.PI / 2);
        tail.rotation.y = Math.sin(t * 9 + p0) * 0.5;
      });
    }
  }

  place(g, def.x, def.z);
  ctx.group.add(g);
  // Kollision: Ring aus Zylindern folgt der unregelmäßigen Uferlinie
  ctx.physics.addCylinder(def.x, def.z, r * 0.6, 1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2, ra = R(a);
    ctx.physics.addCylinder(def.x + Math.cos(a) * ra * 0.55, def.z + Math.sin(a) * ra * 0.55, ra * 0.52, 1);
  }
  const outline: Vec2[] = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, ra = R(a) + 0.35;
    outline.push([def.x + Math.cos(a) * ra, def.z + Math.sin(a) * ra]);
  }
  ctx.exclusions.push({ shape: { kind: 'poly', points: outline }, margin: 0 });
}

function buildBin(def: Extract<PropDef, { type: 'bin' }>, ctx: BuildContext): void {
  const src = cloneModel('bin');
  if (src) {
    // Mülltonne in Originalgröße (~1,1 m), Vorderseite (Recycling-Logo) nach -Z, also zum Rasen hin
    const g = new THREE.Group();
    const bin = normalized(src, { height: 1.1, rotY: -Math.PI / 2 });
    g.add(bin);
    const b = localBounds(bin, bin);
    // Schild direkt auf die (schräge) Vorderwand setzen
    const labelY = 0.6;
    bin.updateMatrixWorld(true);
    const hit = new THREE.Raycaster(new THREE.Vector3(0, labelY, b.min.z - 1), new THREE.Vector3(0, 0, 1)).intersectObject(bin, true)[0];
    const label = textLabel('GRÜNSCHNITT', 0.34, 0.085, '#f4f1e6', '#2f7a3a');
    label.position.set(0, labelY, (hit ? hit.point.z : b.min.z) - 0.006);
    label.rotation.y = Math.PI;
    g.add(label);
    place(g, def.x, def.z, def.rot ?? 0);
    ctx.group.add(g);
    ctx.physics.addMeshCollider(g);
    ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: 0.7, d: 0.7, rot: def.rot }, margin: 0.15 });
    const ring = addRing(ctx, def.x, def.z, 1.7);
    ctx.bins.push({ x: def.x, z: def.z, ring });
    return;
  }
  const g = new THREE.Group();
  const green = mat(0x2f7a3a, { roughness: 0.55 });
  const body = mesh(boxGeo(0.95, 1.05, 0.85), green);
  body.position.y = 0.6;
  const lid = mesh(boxGeo(1.0, 0.06, 0.9), mat(0x24622d, { roughness: 0.5 }));
  lid.position.set(0, 1.15, -0.02);
  lid.rotation.x = -0.05;
  g.add(body, lid);
  for (const s of [-1, 1]) {
    const w = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 14).rotateZ(Math.PI / 2), mat(0x111111));
    w.position.set(s * 0.4, 0.1, -0.35);
    g.add(w);
  }
  const label = textLabel('GRÜNSCHNITT', 0.8, 0.2, '#f4f1e6', '#2f7a3a');
  label.position.set(0, 0.8, 0.431);
  g.add(label);
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: 1.0, d: 0.9, rot: def.rot }, margin: 0.15 });
  const ring = addRing(ctx, def.x, def.z, 1.7);
  ctx.bins.push({ x: def.x, z: def.z, ring });
}

function buildBirdbath(def: Extract<PropDef, { type: 'birdbath' }>, ctx: BuildContext): void {
  const g = new THREE.Group();
  const stone = mat(0xbab4a8, { roughness: 0.85 });
  const ped = mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.8, 12), stone);
  ped.position.y = 0.4;
  const bowl = mesh(new THREE.CylinderGeometry(0.35, 0.15, 0.12, 20), stone);
  bowl.position.y = 0.86;
  const water = mesh(new THREE.CircleGeometry(0.3, 20).rotateX(-Math.PI / 2), mat(0x5f97a8, { roughness: 0.05 }), false);
  water.position.y = 0.915;
  g.add(ped, bowl, water);
  place(g, def.x, def.z);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'circle', x: def.x, z: def.z, r: 0.2 }, margin: 0.1 });
}

/** Transporter aus van.glb (Länge entlang X, Front +X), auf ~5,4 m Länge skaliert. Mit Kollider. */
function buildVanModel(def: Extract<PropDef, { type: 'van' }>, ctx: BuildContext): boolean {
  const src = cloneModel('van');
  if (!src) return false;
  const raw = localBounds(src);
  const s = 5.4 / (raw.max.x - raw.min.x);
  const g = normalized(src, { scale: s });
  const size = localBounds(g).getSize(new THREE.Vector3());
  const rot = def.rot ?? 0;
  place(g, def.x, def.z, rot);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: size.x + 0.2, d: size.z + 0.2, rot }, margin: 0.1 });
  return true;
}

function buildVan(def: Extract<PropDef, { type: 'van' }>, ctx: BuildContext): void {
  if (buildVanModel(def, ctx)) return;
  const g = new THREE.Group();
  const white = mat(0xf2f2ee, { roughness: 0.35, metalness: 0.3 });
  const body = mesh(boxGeo(4.6, 1.9, 1.95), white);
  body.position.set(-0.3, 1.35, 0);
  const cab = mesh(boxGeo(1.2, 1.3, 1.9), white);
  cab.position.set(2.5, 1.05, 0);
  const glass = mat(0x1d2a33, { roughness: 0.1, metalness: 0.6 });
  const wind = mesh(boxGeo(0.05, 0.7, 1.7), glass);
  wind.position.set(3.08, 1.35, 0);
  wind.rotation.z = 0.35;
  g.add(body, cab, wind);
  for (const sx of [-1.6, 2.3]) for (const sz of [-1, 1]) {
    const w = mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.25, 18).rotateX(Math.PI / 2), mat(0x151515, { roughness: 0.9 }));
    w.position.set(sx, 0.36, sz * 0.92);
    g.add(w);
  }
  for (const s of [-1, 1]) {
    const label = textLabel('RASENFUCHS  Gartenservice', 3.6, 0.55, '#2f7a3a', '#ffffff');
    label.position.set(-0.4, 1.55, s * 0.985);
    if (s < 0) label.rotation.y = Math.PI;
    g.add(label);
  }
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
}

/** Höhe der Ladefläche des Anhänger-Modells über dem Boden. */
const TRAILER_BED_HEIGHT = 0.62;

/** Werkstatt-Anhänger: hier kauft der Spieler Upgrades vor Ort. */
function buildWorkshop(def: Extract<PropDef, { type: 'workshop' }>, ctx: BuildContext): void {
  const steel = mat(0x8e969c, { roughness: 0.35, metalness: 0.8 });
  const src = cloneModel('trailer');
  if (src) {
    const g = new THREE.Group();
    // Anhänger längs der X-Achse, Deichsel nach -X
    const trailer = normalized(src, { rotY: -Math.PI / 2 });
    g.add(trailer);
    const b = localBounds(trailer, trailer);
    const len = b.max.x - b.min.x;
    const wid = b.max.z - b.min.z;
    const bedY = TRAILER_BED_HEIGHT;
    // Ladung: Werkzeugkiste, Kanister, Ersatzreifen
    const box = mesh(boxGeo(0.7, 0.35, 0.4), mat(0xc73b22, { roughness: 0.4, metalness: 0.3 }));
    box.position.set(0.1, bedY + 0.175, -0.25);
    const canister = mesh(boxGeo(0.22, 0.32, 0.14), mat(0xd8b21f, { roughness: 0.5 }));
    canister.position.set(0.75, bedY + 0.16, 0.3);
    const tire = mesh(new THREE.TorusGeometry(0.14, 0.05, 8, 20).rotateX(Math.PI / 2), mat(0x151515, { roughness: 0.9 }));
    tire.position.set(1.0, bedY + 0.05, -0.2);
    g.add(box, canister, tire);
    // Schild am hinteren Ende
    const post = mesh(boxGeo(0.06, 1.3, 0.06), steel);
    post.position.set(b.max.x - 0.15, bedY + 0.65, -wid / 2 + 0.1);
    const sign = textLabel('WERKSTATT', 1.1, 0.32, '#f2b632', '#1b1b1b');
    sign.position.set(b.max.x - 0.15, bedY + 1.25, -wid / 2 + 0.135);
    const signBack = sign.clone();
    signBack.rotation.y = Math.PI;
    signBack.position.z = -wid / 2 + 0.065;
    g.add(post, sign, signBack);
    place(g, def.x, def.z, def.rot ?? 0);
    ctx.group.add(g);
    ctx.physics.addMeshCollider(g);
    ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: len + 0.2, d: wid + 0.2, rot: def.rot }, margin: 0.15 });
    const ring = addRing(ctx, def.x, def.z, Math.max(2.0, len / 2 + 0.5), 0x5fb8ff);
    ctx.workshops.push({ x: def.x, z: def.z, ring });
    return;
  }
  const g = new THREE.Group();
  const green = mat(0x2f7a3a, { roughness: 0.5, metalness: 0.2 });
  const bed = mesh(boxGeo(2.2, 0.08, 1.25), steel);
  bed.position.y = 0.5;
  g.add(bed);
  for (const s of [-1, 1]) {
    const side = mesh(boxGeo(2.2, 0.38, 0.05), green);
    side.position.set(0, 0.73, s * 0.6);
    g.add(side);
    const wheel = mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 18).rotateX(Math.PI / 2), mat(0x151515, { roughness: 0.9 }));
    wheel.position.set(0, 0.28, s * 0.72);
    g.add(wheel);
  }
  const front = mesh(boxGeo(0.05, 0.38, 1.2), green);
  front.position.set(-1.08, 0.73, 0);
  g.add(front);
  const tongue = mesh(boxGeo(0.9, 0.06, 0.08), steel);
  tongue.position.set(-1.55, 0.42, 0);
  g.add(tongue);
  // Werkzeugkiste + Ersatzteile
  const box = mesh(boxGeo(0.7, 0.35, 0.4), mat(0xc73b22, { roughness: 0.4, metalness: 0.3 }));
  box.position.set(-0.55, 0.72, -0.25);
  const canister = mesh(boxGeo(0.22, 0.32, 0.14), mat(0xd8b21f, { roughness: 0.5 }));
  canister.position.set(0.1, 0.7, 0.3);
  const tire = mesh(new THREE.TorusGeometry(0.14, 0.05, 8, 20).rotateX(Math.PI / 2), mat(0x151515, { roughness: 0.9 }));
  tire.position.set(0.6, 0.59, 0.1);
  g.add(box, canister, tire);
  // Schild
  const post = mesh(boxGeo(0.06, 1.3, 0.06), steel);
  post.position.set(0.9, 1.15, -0.5);
  const sign = textLabel('WERKSTATT', 1.1, 0.32, '#f2b632', '#1b1b1b');
  sign.position.set(0.9, 1.75, -0.47);
  const signBack = sign.clone();
  signBack.rotation.y = Math.PI;
  signBack.position.z = -0.53;
  g.add(post, sign, signBack);
  place(g, def.x, def.z, def.rot ?? 0);
  ctx.group.add(g);
  ctx.physics.addMeshCollider(g);
  ctx.exclusions.push({ shape: { kind: 'rect', x: def.x, z: def.z, w: 2.4, d: 1.5, rot: def.rot }, margin: 0.15 });
  const ring = addRing(ctx, def.x, def.z, 2.0, 0x5fb8ff);
  ctx.workshops.push({ x: def.x, z: def.z, ring });
}

export function buildProp(def: PropDef, ctx: BuildContext): void {
  switch (def.type) {
    case 'house': return buildHouse(def, ctx);
    case 'shed': return buildShed(def, ctx);
    case 'tree': return buildTree(def, ctx);
    case 'bush': return buildBush(def, ctx);
    case 'bed': return buildBed(def, ctx);
    case 'path': return buildPath(def, ctx);
    case 'stone': return buildStone(def, ctx);
    case 'fence': return buildFence(def, ctx);
    case 'hedge': return buildHedge(def, ctx);
    case 'trampoline': return buildTrampoline(def, ctx);
    case 'gnome': return buildGnome(def, ctx);
    case 'bench': return buildBench(def, ctx);
    case 'table': return buildTable(def, ctx);
    case 'pond': return buildPond(def, ctx);
    case 'bin': return buildBin(def, ctx);
    case 'birdbath': return buildBirdbath(def, ctx);
    case 'van': return buildVan(def, ctx);
    case 'workshop': return buildWorkshop(def, ctx);
    case 'manhole': return buildManhole(def, ctx);
  }
}

/** Großflächiger Boden außerhalb des Rasens. */
export function buildGroundPlane(texture: THREE.Texture, size = 500): THREE.Mesh {
  const m = mesh(planeXZ(size, size, 6), mat(0xb8c4a0, { map: texture, roughness: 1 }), false, true);
  m.name = 'ground';
  return m;
}
