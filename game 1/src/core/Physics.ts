import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export { RAPIER };

let initPromise: Promise<void> | null = null;

export function initPhysics(): Promise<void> {
  initPromise ??= RAPIER.init();
  return initPromise;
}

/** Dünne Hülle um eine Rapier-Welt für statische Hindernisse eines Grundstücks. */
export class PhysicsWorld {
  readonly world: RAPIER.World;

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  }

  /** Quader. cx/cy/cz = Mittelpunkt, hx/hy/hz = halbe Kantenlängen, rotY in Radiant. */
  addBox(cx: number, cy: number, cz: number, hx: number, hy: number, hz: number, rotY = 0): void {
    const desc = RAPIER.ColliderDesc.cuboid(hx, hy, hz)
      .setTranslation(cx, cy, cz)
      .setRotation(quatY(rotY));
    this.world.createCollider(desc);
  }

  addCylinder(cx: number, cz: number, radius: number, height: number): void {
    const desc = RAPIER.ColliderDesc.cylinder(height / 2, radius).setTranslation(cx, height / 2, cz);
    this.world.createCollider(desc);
  }

  /**
   * Statischer Kollider exakt aus der sichtbaren Geometrie (Dreiecksnetz in Weltkoordinaten).
   * Nur Dreiecke im Höhenband minY..maxY zählen – darüber (Baumkronen, Dächer) und flach am Boden
   * (Decals, Kiesstreifen) kann der Mäher ohnehin nichts treffen. InstancedMesh wird je Instanz übernommen,
   * bei LOD nur die detaillierteste Stufe. Objekte mit userData.noCollide werden übersprungen.
   */
  addMeshCollider(root: THREE.Object3D, minY = 0.04, maxY = 1.4): void {
    root.updateWorldMatrix(true, true);
    const verts: number[] = [];
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const m = new THREE.Matrix4();
    const inst = new THREE.Matrix4();

    const addGeometry = (geo: THREE.BufferGeometry, world: THREE.Matrix4) => {
      const pos = geo.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (!pos) return;
      const idx = geo.getIndex();
      const n = idx ? idx.count : pos.count;
      for (let i = 0; i + 2 < n; i += 3) {
        const i0 = idx ? idx.getX(i) : i;
        const i1 = idx ? idx.getX(i + 1) : i + 1;
        const i2 = idx ? idx.getX(i + 2) : i + 2;
        a.fromBufferAttribute(pos, i0).applyMatrix4(world);
        b.fromBufferAttribute(pos, i1).applyMatrix4(world);
        c.fromBufferAttribute(pos, i2).applyMatrix4(world);
        const lo = Math.min(a.y, b.y, c.y);
        const hi = Math.max(a.y, b.y, c.y);
        if (lo > maxY || hi < minY) continue;
        verts.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
      }
    };

    const visit = (o: THREE.Object3D) => {
      if (o.userData.noCollide) return;
      if (o instanceof THREE.LOD) {
        const first = o.levels[0]?.object;
        if (first) visit(first);
        return;
      }
      if (o instanceof THREE.InstancedMesh) {
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, inst);
          addGeometry(o.geometry, m.multiplyMatrices(o.matrixWorld, inst));
        }
      } else if (o instanceof THREE.Mesh) {
        addGeometry(o.geometry, o.matrixWorld);
      }
      for (const child of o.children) visit(child);
    };
    visit(root);

    if (verts.length === 0) return;
    const vertices = new Float32Array(verts);
    const indices = new Uint32Array(vertices.length / 3);
    for (let i = 0; i < indices.length; i++) indices[i] = i;
    const desc = RAPIER.ColliderDesc.trimesh(vertices, indices);
    if (desc) this.world.createCollider(desc);
  }

  step(): void {
    this.world.step();
  }

  dispose(): void {
    this.world.free();
  }
}

export function quatY(angle: number): { x: number; y: number; z: number; w: number } {
  return { x: 0, y: Math.sin(angle / 2), z: 0, w: Math.cos(angle / 2) };
}
