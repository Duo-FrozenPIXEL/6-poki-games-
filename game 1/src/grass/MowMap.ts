import * as THREE from 'three';
import { type Bounds, type Shape, pointInShape, valueNoise2D } from './shapes';

/**
 * Mäh-Maske: eine RGBA-Datentextur über dem Grundstück.
 *  R = Grashöhe (255 = hoch, ~50 = frisch gemäht)
 *  G = Mährichtung X (0..255 ↦ -1..1)
 *  B = Rasenmaske (255 = Rasen, 0 = kein Rasen)
 *  A = Mährichtung Z (0..255 ↦ -1..1)
 * Die Textur wird im Gras-Shader gelesen, die CPU-Kopie für Fortschritt und Minimap genutzt.
 */
export const CUT_VALUE = 48;
export const MOWED_THRESHOLD = 130;

export class MowMap {
  readonly minX: number;
  readonly minZ: number;
  readonly sizeX: number;
  readonly sizeZ: number;
  readonly width: number;
  readonly height: number;
  readonly texelX: number;
  readonly texelZ: number;
  readonly data: Uint8Array;
  readonly texture: THREE.DataTexture;

  lawnTexels = 0;
  mowedTexels = 0;

  private dirty = false;
  private dMinRow = 0;
  private dMaxRow = 0;
  private dMinCol = 0;
  private dMaxCol = 0;
  private uploadedOnce = false;

  constructor(bounds: Bounds, texelSize: number, maxDim = 768) {
    this.minX = bounds.minX;
    this.minZ = bounds.minZ;
    this.sizeX = bounds.maxX - bounds.minX;
    this.sizeZ = bounds.maxZ - bounds.minZ;
    this.width = Math.min(maxDim, Math.ceil(this.sizeX / texelSize));
    this.height = Math.min(maxDim, Math.ceil(this.sizeZ / texelSize));
    this.texelX = this.sizeX / this.width;
    this.texelZ = this.sizeZ / this.height;
    this.data = new Uint8Array(this.width * this.height * 4);
    this.texture = new THREE.DataTexture(this.data, this.width, this.height, THREE.RGBAFormat, THREE.UnsignedByteType);
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.onUpdate = () => {
      this.uploadedOnce = true;
    };
  }

  /** Vec4 für den Shader: minX, minZ, sizeX, sizeZ. */
  get boundsVec(): THREE.Vector4 {
    return new THREE.Vector4(this.minX, this.minZ, this.sizeX, this.sizeZ);
  }

  get texelArea(): number {
    return this.texelX * this.texelZ;
  }

  get lawnArea(): number {
    return this.lawnTexels * this.texelArea;
  }

  get progress(): number {
    return this.lawnTexels > 0 ? this.mowedTexels / this.lawnTexels : 0;
  }

  /** Rasenmaske aufbauen und das Gras auf volle (leicht fleckige) Höhe setzen. */
  build(include: Shape[], exclude: { shape: Shape; margin: number }[], seed: number): void {
    const noise = valueNoise2D(seed);
    const noise2 = valueNoise2D(seed + 17);
    let lawn = 0;
    for (let j = 0; j < this.height; j++) {
      const z = this.minZ + (j + 0.5) * this.texelZ;
      for (let i = 0; i < this.width; i++) {
        const x = this.minX + (i + 0.5) * this.texelX;
        const k = (j * this.width + i) * 4;
        let isLawn = include.some((s) => pointInShape(s, x, z));
        if (isLawn && exclude.some((e) => pointInShape(e.shape, x, z, e.margin))) isLawn = false;
        if (isLawn) {
          lawn++;
          const n = noise(x * 0.18, z * 0.18) * 0.65 + noise2(x * 0.6, z * 0.6) * 0.35;
          this.data[k] = Math.round(185 + n * 70);
          this.data[k + 2] = 255;
        } else {
          this.data[k] = 0;
          this.data[k + 2] = 0;
        }
        this.data[k + 1] = 128;
        this.data[k + 3] = 128;
      }
    }
    this.lawnTexels = lawn;
    this.mowedTexels = 0;
    this.dirty = false;
    this.uploadedOnce = false;
    this.texture.clearUpdateRanges();
    this.texture.needsUpdate = true;
  }

  private index(x: number, z: number): number {
    const i = Math.floor((x - this.minX) / this.texelX);
    const j = Math.floor((z - this.minZ) / this.texelZ);
    if (i < 0 || j < 0 || i >= this.width || j >= this.height) return -1;
    return (j * this.width + i) * 4;
  }

  isLawn(x: number, z: number): boolean {
    const k = this.index(x, z);
    return k >= 0 && this.data[k + 2] > 127;
  }

  /** Grashöhe 0..1 an einer Position (0 außerhalb des Rasens). */
  heightAt(x: number, z: number): number {
    const k = this.index(x, z);
    return k >= 0 && this.data[k + 2] > 127 ? this.data[k] / 255 : 0;
  }

  /**
   * Mäht eine Kreisfläche. Gibt die geschnittene Grasmenge in "m² hohes Gras" zurück.
   */
  mowCircle(x: number, z: number, radius: number, dirX: number, dirZ: number, cut = CUT_VALUE): number {
    const i0 = Math.max(0, Math.floor((x - radius - this.minX) / this.texelX));
    const i1 = Math.min(this.width - 1, Math.floor((x + radius - this.minX) / this.texelX));
    const j0 = Math.max(0, Math.floor((z - radius - this.minZ) / this.texelZ));
    const j1 = Math.min(this.height - 1, Math.floor((z + radius - this.minZ) / this.texelZ));
    if (i0 > i1 || j0 > j1) return 0;

    const len = Math.hypot(dirX, dirZ) || 1;
    const g = Math.round((dirX / len) * 127 + 128);
    const a = Math.round((dirZ / len) * 127 + 128);
    const r2 = radius * radius;
    let cutSum = 0;
    let touched = false;

    for (let j = j0; j <= j1; j++) {
      const tz = this.minZ + (j + 0.5) * this.texelZ - z;
      const tz2 = tz * tz;
      if (tz2 > r2) continue;
      for (let i = i0; i <= i1; i++) {
        const tx = this.minX + (i + 0.5) * this.texelX - x;
        if (tx * tx + tz2 > r2) continue;
        const k = (j * this.width + i) * 4;
        if (this.data[k + 2] < 128) continue;
        const h = this.data[k];
        if (h > cut) {
          cutSum += (h - cut) / (255 - cut);
          if (h > MOWED_THRESHOLD && cut <= MOWED_THRESHOLD) this.mowedTexels++;
          this.data[k] = cut;
        }
        this.data[k + 1] = g;
        this.data[k + 3] = a;
        touched = true;
      }
    }

    if (touched) this.markDirty(i0, i1, j0, j1);
    return cutSum * this.texelArea;
  }

  /** Mäht entlang einer Strecke (verhindert Lücken bei schneller Bewegung / niedriger FPS). */
  mowSweep(
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    radius: number,
    dirX: number,
    dirZ: number,
    cut = CUT_VALUE,
  ): number {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const dist = Math.hypot(dx, dz);
    const steps = Math.max(1, Math.ceil(dist / (radius * 0.35)));
    let sum = 0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      sum += this.mowCircle(x0 + dx * t, z0 + dz * t, radius, dirX, dirZ, cut);
    }
    return sum;
  }

  /** Wie viel hohes Gras (m²) läge im Kreis — für die Motorlast-Vorschau. */
  tallAmountInCircle(x: number, z: number, radius: number): number {
    let sum = 0;
    const step = Math.max(this.texelX, radius / 4);
    for (let ox = -radius; ox <= radius; ox += step) {
      for (let oz = -radius; oz <= radius; oz += step) {
        if (ox * ox + oz * oz > radius * radius) continue;
        const h = this.heightAt(x + ox, z + oz);
        if (h * 255 > MOWED_THRESHOLD) sum += 1;
      }
    }
    return sum;
  }

  private markDirty(i0: number, i1: number, j0: number, j1: number): void {
    if (!this.dirty) {
      this.dirty = true;
      this.dMinCol = i0;
      this.dMaxCol = i1;
      this.dMinRow = j0;
      this.dMaxRow = j1;
      return;
    }
    this.dMinCol = Math.min(this.dMinCol, i0);
    this.dMaxCol = Math.max(this.dMaxCol, i1);
    this.dMinRow = Math.min(this.dMinRow, j0);
    this.dMaxRow = Math.max(this.dMaxRow, j1);
  }

  /** Geänderte Zeilen zur GPU hochladen (einmal pro Frame aufrufen). */
  flush(): void {
    if (!this.dirty) return;
    this.dirty = false;
    const rows = this.dMaxRow - this.dMinRow + 1;
    this.texture.clearUpdateRanges();
    if (this.uploadedOnce && rows < this.height / 2) {
      const stride = this.width * 4;
      const start = this.dMinCol * 4;
      const count = (this.dMaxCol - this.dMinCol + 1) * 4;
      for (let j = this.dMinRow; j <= this.dMaxRow; j++) {
        this.texture.addUpdateRange(j * stride + start, count);
      }
    }
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
