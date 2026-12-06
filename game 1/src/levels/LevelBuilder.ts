import * as THREE from 'three';
import { PhysicsWorld } from '../core/Physics';
import type { QualityPreset } from '../core/Settings';
import { GrassField, createLawnGroundMaterial } from '../grass/GrassField';
import { MowMap } from '../grass/MowMap';
import { type Bounds, createRng, pointInShape, shapeBounds, unionBounds } from '../grass/shapes';
import { hasModel } from '../render/models';
import { boxGeo, disposeObject, mat, mesh, planeXZ } from '../render/materials';
import { gravelTexture, grassGroundTexture, pavingTexture } from '../render/textures';
import type { LotDef } from './LotDefinitions';
import { type BinSpot, type BuildContext, blobGeometry, buildGroundPlane, buildProp, buildTreeModel } from './props';

export interface BuiltLevel {
  def: LotDef;
  group: THREE.Group;
  physics: PhysicsWorld;
  mowMap: MowMap;
  grass: GrassField;
  bins: BinSpot[];
  workshops: BinSpot[];
  lotBounds: Bounds;
  /** Animationen (Bäume im Wind). */
  update(dt: number): void;
  dispose(): void;
}

export function buildLevel(def: LotDef, preset: QualityPreset, sunDirection?: THREE.Vector3): BuiltLevel {
  const group = new THREE.Group();
  group.name = `level-${def.id}`;
  const physics = new PhysicsWorld();
  const mixers: THREE.AnimationMixer[] = [];
  const tickers: ((t: number) => void)[] = [];
  let time = 0;
  const ctx: BuildContext = { group, physics, exclusions: [], bins: [], workshops: [], mixers, tickers };
  const hw = def.size.w / 2;
  const hd = def.size.d / 2;
  const lotBounds: Bounds = { minX: -hw, minZ: -hd, maxX: hw, maxZ: hd };

  const ground = buildGroundPlane(grassGroundTexture());
  ground.position.y = -0.03;
  group.add(ground);

  if (def.streetZ !== null) buildStreet(group, def.streetZ);
  for (const p of def.props) buildProp(p, ctx);

  // Dekoration ohne Kollision / Rasen-Einfluss
  const decorCtx: BuildContext = { group, physics, exclusions: [], bins: [], workshops: [], mixers, tickers };
  for (const p of def.decor) buildProp(p, decorCtx);
  buildBackgroundTrees(group, def, lotBounds);

  // Unsichtbare Grundstücksgrenzen
  const t = 0.3;
  physics.addBox(0, 1, -hd - t, hw + t * 2, 1, t);
  physics.addBox(0, 1, hd + t, hw + t * 2, 1, t);
  physics.addBox(-hw - t, 1, 0, t, 1, hd + t * 2);
  physics.addBox(hw + t, 1, 0, t, 1, hd + t * 2);

  // Mäh-Maske + Gras
  const lb = unionBounds(def.lawn.map(shapeBounds));
  const mowBounds: Bounds = { minX: lb.minX - 0.3, minZ: lb.minZ - 0.3, maxX: lb.maxX + 0.3, maxZ: lb.maxZ + 0.3 };
  const mowMap = new MowMap(mowBounds, preset.mowTexelSize);
  mowMap.build(def.lawn, ctx.exclusions, def.seed);

  const grass = new GrassField(mowMap, {
    density: preset.grassDensity,
    lodNear: preset.grassLodNear,
    lodFar: preset.grassLodFar,
    lodMinFraction: preset.grassLodMinFraction,
    fadeStart: preset.grassFadeStart,
    fadeEnd: preset.grassFadeEnd,
    standardMaterial: preset.standardMaterials,
    seed: def.seed * 977,
    shadowMode: preset.realtimeShadows === 'full' ? 'realtime' : 'baked',
    sunDirection,
  });
  group.add(grass.group);

  const sx = mowBounds.maxX - mowBounds.minX;
  const sz = mowBounds.maxZ - mowBounds.minZ;
  const lawnGround = new THREE.Mesh(
    planeXZ(sx, sz, 6),
    createLawnGroundMaterial(grass.uniforms, grassGroundTexture(), preset.standardMaterials),
  );
  lawnGround.receiveShadow = true;
  lawnGround.userData.bakedShadowReceiver = true;
  lawnGround.position.set(mowBounds.minX + sx / 2, 0.0, mowBounds.minZ + sz / 2);
  group.add(lawnGround);

  // Sicherstellen, dass kein Kollider im Startbereich liegt (Debug-Hilfe)
  if (import.meta.env.DEV) {
    for (const e of ctx.exclusions) {
      if (pointInShape(e.shape, def.spawn.x, def.spawn.z)) console.warn(`[Level ${def.id}] Spawn liegt in einer Aussparung`, e);
    }
  }

  return {
    def,
    group,
    physics,
    mowMap,
    grass,
    bins: ctx.bins,
    workshops: ctx.workshops,
    lotBounds,
    update(dt) {
      for (const m of mixers) m.update(dt);
      time += dt;
      for (const f of tickers) f(time);
    },
    dispose() {
      for (const m of mixers) m.stopAllAction();
      grass.dispose();
      mowMap.dispose();
      disposeObject(group);
      (lawnGround.material as THREE.Material).dispose();
      physics.dispose();
    },
  };
}

function buildStreet(group: THREE.Group, z: number): void {
  const asphalt = mesh(planeXZ(400, 7, 4), mat(0x55565a, { map: gravelTexture(), roughness: 0.95 }), false, true);
  asphalt.position.set(0, -0.01, z);
  group.add(asphalt);
  for (const s of [-1, 1]) {
    const walk = mesh(boxGeo(400, 0.1, 2, 1.6), mat(0xffffff, { map: pavingTexture(), roughness: 0.9 }), false, true);
    walk.position.set(0, 0.03, z + s * 4.5);
    group.add(walk);
    const curb = mesh(boxGeo(400, 0.14, 0.18), mat(0xa9a59c, { roughness: 0.9 }), false, true);
    curb.position.set(0, 0.05, z + s * 3.5);
    group.add(curb);
  }
  // Mittellinie
  const dashGeo = boxGeo(2.4, 0.01, 0.14);
  const dashMat = mat(0xf0f0ea, { roughness: 0.7 });
  const dashes = new THREE.InstancedMesh(dashGeo, dashMat, 60);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 60; i++) {
    m.makeTranslation(-180 + i * 6, 0.0, z);
    dashes.setMatrixAt(i, m);
  }
  dashes.receiveShadow = true;
  group.add(dashes);
}

function buildBackgroundTrees(group: THREE.Group, def: LotDef, lot: Bounds): void {
  const rng = createRng(def.seed * 31 + 5);
  if (hasModel('tree')) {
    const avoidModel = (x: number, z: number) => {
      if (x > lot.minX - 6 && x < lot.maxX + 6 && z > lot.minZ - 6 && z < lot.maxZ + 6) return true;
      if (def.streetZ !== null && Math.abs(z - def.streetZ) < 7) return true;
      for (const d of def.decor) {
        if ('w' in d && Math.abs(x - d.x) < d.w / 2 + 3 && Math.abs(z - d.z) < d.d / 2 + 3) return true;
      }
      return false;
    };
    let n = 0;
    for (let tries = 0; tries < 600 && n < 110; tries++) {
      const a = rng() * Math.PI * 2;
      const r = 16 + rng() * 75;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (avoidModel(x, z)) continue;
      const t = buildTreeModel(5 + rng() * 4, Math.floor(rng() * 1e6), null);
      if (!t) break;
      t.position.set(x, 0, z);
      group.add(t);
      n++;
    }
    return;
  }
  const crownGeo = blobGeometry(2.2, 99, 0.22, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.3, 3, 7).translate(0, 1.5, 0);
  const coniferGeo = new THREE.ConeGeometry(1.8, 6, 8).translate(0, 4, 0);
  const count = 70;
  const crowns = new THREE.InstancedMesh(crownGeo, mat(0x4f7a32, { roughness: 0.95 }), count);
  const trunks = new THREE.InstancedMesh(trunkGeo, mat(0x4b3a2b, { roughness: 0.95 }), count);
  const conifers = new THREE.InstancedMesh(coniferGeo, mat(0x23452a, { roughness: 0.95 }), count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const col = new THREE.Color();
  let nRound = 0;
  let nCon = 0;
  const avoid = (x: number, z: number) => {
    if (x > lot.minX - 6 && x < lot.maxX + 6 && z > lot.minZ - 6 && z < lot.maxZ + 6) return true;
    if (def.streetZ !== null && Math.abs(z - def.streetZ) < 7) return true;
    for (const d of def.decor) {
      if ('w' in d && Math.abs(x - d.x) < d.w / 2 + 3 && Math.abs(z - d.z) < d.d / 2 + 3) return true;
    }
    return false;
  };
  for (let tries = 0; tries < 600 && nRound + nCon < count * 1.6; tries++) {
    const a = rng() * Math.PI * 2;
    const r = 16 + rng() * 75;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (avoid(x, z)) continue;
    const sc = 0.8 + rng() * 0.8;
    if (rng() < 0.6 && nRound < count) {
      s.setScalar(sc);
      m.compose(p.set(x, 0, z), q.identity(), s);
      trunks.setMatrixAt(nRound, m);
      m.compose(p.set(x, 3 * sc + 1.2 * sc, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rng() * 6), s.set(sc * 1.1, sc * 0.95, sc * 1.1));
      crowns.setMatrixAt(nRound, m);
      crowns.setColorAt(nRound, col.setHSL(0.24 + rng() * 0.06, 0.45, 0.75 + rng() * 0.25));
      nRound++;
    } else if (nCon < count) {
      m.compose(p.set(x, 0, z), q.identity(), s.set(sc, sc * (0.9 + rng() * 0.5), sc));
      conifers.setMatrixAt(nCon, m);
      nCon++;
    }
  }
  crowns.count = trunks.count = nRound;
  conifers.count = nCon;
  for (const im of [crowns, trunks, conifers]) {
    im.castShadow = true;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
  }
}
