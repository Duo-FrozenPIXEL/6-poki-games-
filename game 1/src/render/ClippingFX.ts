import * as THREE from 'three';

/**
 * Grasschnitt-Partikel beim Ausleeren des Fangkorbs:
 * ein Strahl aus Schnittgut fliegt im Bogen vom Fangkorb in die Tonne,
 * beim Abschluss puffen Halme aus der Tonne hoch und fallen zurück.
 * Ein einziges InstancedMesh, Textur prozedural (kein Bild-Asset nötig).
 */

const MAX = 260;
const GRAVITY = -9.5;

interface Particle {
  alive: boolean;
  /** 0 = Bogenflug (Bezier), 1 = freier Fall (Puff) */
  mode: 0 | 1;
  t: number;
  dur: number;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  vel: THREE.Vector3;
  pos: THREE.Vector3;
  rot: THREE.Euler;
  spin: THREE.Vector3;
  size: number;
}

function makeClippingTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  // ein paar kurze, unregelmäßig abgeschnittene Halmstücke
  const blades = [
    { x: 20, y: 8, w: 9, h: 46, a: -0.25, col: '#5fae3a' },
    { x: 36, y: 12, w: 8, h: 40, a: 0.3, col: '#7cc24a' },
    { x: 28, y: 20, w: 7, h: 32, a: 0.05, col: '#4a9330' },
  ];
  for (const b of blades) {
    g.save();
    g.translate(b.x + b.w / 2, b.y + b.h / 2);
    g.rotate(b.a);
    g.fillStyle = b.col;
    g.beginPath();
    g.moveTo(-b.w / 2, b.h / 2);
    g.lineTo(-b.w / 2, -b.h / 2 + 4);
    g.lineTo(-b.w / 6, -b.h / 2); // schräger Schnitt
    g.lineTo(b.w / 2, -b.h / 2 + 7);
    g.lineTo(b.w / 2, b.h / 2 - 3);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.fillRect(-1, -b.h / 2 + 5, 2, b.h - 8);
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PALETTE = [0x5fae3a, 0x74bd45, 0x4f9a33, 0x8fcf5a, 0x6aa83c, 0x9ab84a];

export class ClippingFX {
  readonly mesh: THREE.InstancedMesh;
  private readonly particles: Particle[] = [];
  private readonly tex: THREE.CanvasTexture;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();
  private spawnAcc = 0;

  constructor(scene: THREE.Scene) {
    this.tex = makeClippingTexture();
    const geo = new THREE.PlaneGeometry(0.085, 0.085);
    const mat = new THREE.MeshLambertMaterial({ map: this.tex, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    const col = new THREE.Color();
    for (let i = 0; i < MAX; i++) {
      this.mesh.setColorAt(i, col.setHex(PALETTE[i % PALETTE.length]));
      this.particles.push({
        alive: false, mode: 0, t: 0, dur: 1,
        p0: new THREE.Vector3(), p1: new THREE.Vector3(), p2: new THREE.Vector3(),
        vel: new THREE.Vector3(), pos: new THREE.Vector3(),
        rot: new THREE.Euler(), spin: new THREE.Vector3(), size: 1,
      });
    }
    scene.add(this.mesh);
  }

  private alloc(): Particle | null {
    for (const p of this.particles) if (!p.alive) return p;
    return null;
  }

  private randomSpin(p: Particle): void {
    p.rot.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    p.spin.set((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16);
    p.size = 0.7 + Math.random() * 0.8;
  }

  /** Strahl vom Fangkorb in die Tonne, solange geleert wird. intensity 0..1 */
  stream(dt: number, from: THREE.Vector3, binX: number, binZ: number, intensity: number): void {
    this.spawnAcc += dt * (70 + 90 * intensity);
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      const p = this.alloc();
      if (!p) break;
      p.alive = true;
      p.mode = 0;
      p.t = 0;
      p.dur = 0.42 + Math.random() * 0.25;
      p.p0.set(from.x + (Math.random() - 0.5) * 0.22, from.y + Math.random() * 0.12, from.z + (Math.random() - 0.5) * 0.22);
      p.p2.set(binX + (Math.random() - 0.5) * 0.35, 1.05 + Math.random() * 0.1, binZ + (Math.random() - 0.5) * 0.35);
      const dist = Math.hypot(p.p2.x - p.p0.x, p.p2.z - p.p0.z);
      p.p1.set(
        (p.p0.x + p.p2.x) / 2 + (Math.random() - 0.5) * 0.4,
        Math.max(p.p0.y, p.p2.y) + 0.35 + dist * 0.12 + Math.random() * 0.2,
        (p.p0.z + p.p2.z) / 2 + (Math.random() - 0.5) * 0.4,
      );
      this.randomSpin(p);
    }
  }

  /** Abschluss: Schnittgut puff aus der Tonne. */
  burst(binX: number, binZ: number, count = 70): void {
    for (let i = 0; i < count; i++) {
      const p = this.alloc();
      if (!p) break;
      p.alive = true;
      p.mode = 1;
      p.t = 0;
      p.dur = 0.9 + Math.random() * 0.6;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.25;
      p.pos.set(binX + Math.cos(a) * r, 1.15, binZ + Math.sin(a) * r);
      const out = 0.6 + Math.random() * 1.6;
      p.vel.set(Math.cos(a) * out, 2.6 + Math.random() * 2.4, Math.sin(a) * out);
      this.randomSpin(p);
    }
  }

  update(dt: number): void {
    let n = 0;
    for (const p of this.particles) {
      if (!p.alive) continue;
      p.t += dt;
      const k = p.t / p.dur;
      if (k >= 1) {
        p.alive = false;
        continue;
      }
      let scale = p.size;
      if (p.mode === 0) {
        const u = 1 - k;
        this.tmp.copy(p.p0).multiplyScalar(u * u)
          .addScaledVector(p.p1, 2 * u * k)
          .addScaledVector(p.p2, k * k);
        p.pos.copy(this.tmp);
        // in die Tonne „eintauchen“
        if (k > 0.85) scale *= (1 - k) / 0.15;
      } else {
        p.vel.y += GRAVITY * dt;
        p.vel.multiplyScalar(1 - dt * 1.6); // Luftwiderstand, Halme flattern
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y < 0.03) {
          p.pos.y = 0.03;
          p.vel.set(0, 0, 0);
          p.spin.multiplyScalar(0.8);
        }
        if (k > 0.7) scale *= (1 - k) / 0.3;
      }
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
      this.q.setFromEuler(p.rot);
      this.s.setScalar(scale);
      this.m.compose(p.pos, this.q, this.s);
      // Farbe am Index bleibt fest; kompakt nach vorne packen
      this.mesh.setMatrixAt(n, this.m);
      n++;
    }
    this.mesh.count = n;
    if (n > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.tex.dispose();
  }
}
