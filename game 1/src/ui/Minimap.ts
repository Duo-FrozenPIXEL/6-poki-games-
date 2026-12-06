import type { MowMap } from '../grass/MowMap';
import { MOWED_THRESHOLD } from '../grass/MowMap';

/** Draufsicht auf die Mäh-Maske: dunkel = noch hoch, hell = gemäht. */
export class Minimap {
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly buffer: HTMLCanvasElement;
  private readonly bctx: CanvasRenderingContext2D;
  private image: ImageData | null = null;
  private map: MowMap | null = null;
  private step = 1;
  private timer = 0;
  private bins: { x: number; z: number }[] = [];
  private workshops: { x: number; z: number }[] = [];
  private extent = { minX: 0, minZ: 0, sizeX: 1, sizeZ: 1 };

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'minimap-canvas';
    this.ctx = this.canvas.getContext('2d')!;
    this.buffer = document.createElement('canvas');
    this.bctx = this.buffer.getContext('2d')!;
  }

  setMap(map: MowMap, bins: { x: number; z: number }[], workshops: { x: number; z: number }[], lot: { minX: number; minZ: number; maxX: number; maxZ: number }): void {
    this.map = map;
    this.bins = bins;
    this.workshops = workshops;
    this.step = Math.max(1, Math.ceil(Math.max(map.width, map.height) / 220));
    this.buffer.width = Math.ceil(map.width / this.step);
    this.buffer.height = Math.ceil(map.height / this.step);
    this.image = this.bctx.createImageData(this.buffer.width, this.buffer.height);
    this.extent = { minX: lot.minX, minZ: lot.minZ, sizeX: lot.maxX - lot.minX, sizeZ: lot.maxZ - lot.minZ };
    const aspect = this.extent.sizeX / this.extent.sizeZ;
    const base = 190;
    this.canvas.width = Math.round(aspect >= 1 ? base : base * aspect);
    this.canvas.height = Math.round(aspect >= 1 ? base / aspect : base);
    this.timer = 1;
  }

  private repaintMask(): void {
    const map = this.map;
    const img = this.image;
    if (!map || !img) return;
    const d = img.data;
    const src = map.data;
    const st = this.step;
    for (let y = 0; y < img.height; y++) {
      const sj = Math.min(map.height - 1, y * st);
      for (let x = 0; x < img.width; x++) {
        const si = Math.min(map.width - 1, x * st);
        const k = (sj * map.width + si) * 4;
        const o = (y * img.width + x) * 4;
        if (src[k + 2] < 128) {
          d[o + 3] = 0;
          continue;
        }
        if (src[k] <= MOWED_THRESHOLD) {
          const stripe = (src[k + 1] - 128) * 0.25;
          d[o] = 150 + stripe;
          d[o + 1] = 205 + stripe;
          d[o + 2] = 105;
        } else {
          d[o] = 38;
          d[o + 1] = 78;
          d[o + 2] = 26;
        }
        d[o + 3] = 255;
      }
    }
    this.bctx.putImageData(img, 0, 0);
  }

  update(dt: number, player: { x: number; z: number; yaw: number }): void {
    const map = this.map;
    if (!map) return;
    this.timer += dt;
    if (this.timer > 0.25) {
      this.timer = 0;
      this.repaintMask();
    }
    const ctx = this.ctx;
    const W = this.canvas.width;
    const H = this.canvas.height;
    const e = this.extent;
    const toX = (x: number) => ((x - e.minX) / e.sizeX) * W;
    const toY = (z: number) => ((z - e.minZ) / e.sizeZ) * H;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(20,28,22,0.75)';
    ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.buffer, toX(map.minX), toY(map.minZ), (map.sizeX / e.sizeX) * W, (map.sizeZ / e.sizeZ) * H);
    for (const b of this.bins) {
      ctx.fillStyle = '#ffd34d';
      ctx.strokeStyle = '#1b1b1b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(toX(b.x), toY(b.z), 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    for (const w of this.workshops) {
      ctx.fillStyle = '#5fb8ff';
      ctx.strokeStyle = '#1b1b1b';
      ctx.lineWidth = 1.5;
      ctx.fillRect(toX(w.x) - 5, toY(w.z) - 5, 10, 10);
      ctx.strokeRect(toX(w.x) - 5, toY(w.z) - 5, 10, 10);
    }
    // Spielerpfeil
    ctx.save();
    ctx.translate(toX(player.x), toY(player.z));
    ctx.rotate(-player.yaw);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#c73b22';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
