import * as THREE from 'three';
import { createRng } from '../grass/shapes';

/**
 * Prozedurale Canvas-Texturen als Platzhalter. Jede Funktion ist ein
 * Austauschpunkt: später kann hier eine echte Bilddatei geladen werden.
 */
const cache = new Map<string, THREE.CanvasTexture>();
let maxAnisotropy = 4;

export function setMaxAnisotropy(value: number): void {
  maxAnisotropy = value;
}

function canvasTexture(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number, rng: () => number) => void,
  seed = 1,
): THREE.CanvasTexture {
  const hit = cache.get(key);
  if (hit) return hit;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size, createRng(seed));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  cache.set(key, tex);
  return tex;
}

function speckle(
  ctx: CanvasRenderingContext2D,
  size: number,
  rng: () => number,
  colors: string[],
  count: number,
  minR: number,
  maxR: number,
  alpha = 0.5,
): void {
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = alpha * (0.4 + rng() * 0.6);
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    const r = minR + rng() * (maxR - minR);
    const x = rng() * size;
    const y = rng() * size;
    // nahtlos kachelbar: an den Rändern wiederholen
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;
}

/** Wiese außerhalb des Mähbereichs und Rasenuntergrund. */
export function grassGroundTexture(): THREE.CanvasTexture {
  return canvasTexture('grass-ground', 512, (ctx, s, rng) => {
    ctx.fillStyle = '#3d5a1e';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rng, ['#2f4a16', '#4b6b25', '#56742a', '#34501a'], 900, 6, 26, 0.35);
    speckle(ctx, s, rng, ['#6b8a33', '#28401199', '#5a4a2a'], 2400, 0.8, 2.4, 0.6);
    // feine Halmstriche
    ctx.lineWidth = 1;
    for (let i = 0; i < 5000; i++) {
      const x = rng() * s;
      const y = rng() * s;
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(110,145,50,0.35)' : 'rgba(30,50,12,0.35)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 3, y - 2 - rng() * 4);
      ctx.stroke();
    }
  });
}

export function soilTexture(): THREE.CanvasTexture {
  return canvasTexture('soil', 256, (ctx, s, rng) => {
    ctx.fillStyle = '#4a3322';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rng, ['#3a2618', '#5c4130', '#2e1f14', '#6a4d36'], 1800, 0.8, 4, 0.7);
  }, 7);
}

export function mulchTexture(): THREE.CanvasTexture {
  return canvasTexture('mulch', 256, (ctx, s, rng) => {
    ctx.fillStyle = '#5a3b22';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      ctx.fillStyle = ['#7a5232', '#4a2e18', '#8d6440', '#3b2414'][Math.floor(rng() * 4)];
      ctx.save();
      ctx.translate(rng() * s, rng() * s);
      ctx.rotate(rng() * Math.PI);
      ctx.fillRect(-4, -1, 6 + rng() * 6, 2 + rng() * 1.5);
      ctx.restore();
    }
  }, 9);
}

export function pavingTexture(): THREE.CanvasTexture {
  return canvasTexture('paving', 512, (ctx, s, rng) => {
    ctx.fillStyle = '#6d6a63';
    ctx.fillRect(0, 0, s, s);
    const rows = 4;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      const w = s / 4;
      const off = (r % 2) * (w / 2);
      for (let c = -1; c < 5; c++) {
        const shade = 150 + Math.floor(rng() * 40);
        ctx.fillStyle = `rgb(${shade},${shade - 4},${shade - 12})`;
        ctx.fillRect(c * w + off + 3, r * h + 3, w - 6, h - 6);
      }
    }
    speckle(ctx, s, rng, ['#00000022', '#ffffff22', '#5a574f'], 3000, 0.5, 2, 0.5);
  }, 3);
}

export function gravelTexture(): THREE.CanvasTexture {
  return canvasTexture('gravel', 256, (ctx, s, rng) => {
    ctx.fillStyle = '#8b867b';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rng, ['#a8a295', '#6f6a60', '#c4bfb2', '#57534b'], 2600, 1, 3.5, 0.9);
  }, 4);
}

export function plasterTexture(color = '#e9e1d0'): THREE.CanvasTexture {
  return canvasTexture(`plaster-${color}`, 256, (ctx, s, rng) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rng, ['#00000010', '#ffffff18'], 2000, 0.5, 2.5, 0.8);
  }, 5);
}

export function roofTexture(color = '#8a3b2a'): THREE.CanvasTexture {
  return canvasTexture(`roof-${color}`, 256, (ctx, s, rng) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, s, s);
    const rows = 8;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (s / 16);
      for (let c = -1; c < 9; c++) {
        const v = rng() * 0.25 - 0.12;
        ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
        ctx.fillRect(c * (s / 8) + off + 1, r * h + 1, s / 8 - 2, h - 2);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(0, r * h + h - 3, s, 3);
    }
  }, 6);
}

export function woodTexture(color = '#9a7048'): THREE.CanvasTexture {
  return canvasTexture(`wood-${color}`, 256, (ctx, s, rng) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) {
      ctx.strokeStyle = rng() > 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1 + rng() * 2;
      const y = rng() * s;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.3, y + rng() * 6 - 3, s * 0.6, y + rng() * 6 - 3, s, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (let x = 0; x < s; x += s / 4) ctx.fillRect(x, 0, 2, s);
  }, 8);
}

export function barkTexture(): THREE.CanvasTexture {
  return canvasTexture('bark', 256, (ctx, s, rng) => {
    ctx.fillStyle = '#4b3a2b';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      ctx.strokeStyle = rng() > 0.4 ? 'rgba(20,12,6,0.5)' : 'rgba(120,100,80,0.3)';
      ctx.lineWidth = 1 + rng() * 3;
      const x = rng() * s;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + rng() * 10 - 5, s);
      ctx.stroke();
    }
  }, 10);
}

export function leafTexture(): THREE.CanvasTexture {
  return canvasTexture('leaves', 256, (ctx, s, rng) => {
    ctx.fillStyle = '#2f5a1c';
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rng, ['#3f7326', '#264c16', '#4d8530', '#1d3a10'], 1500, 2, 7, 0.8);
  }, 11);
}

export function waterNormalLikeTexture(): THREE.CanvasTexture {
  return canvasTexture('water', 256, (ctx, s, rng) => {
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#2d5d6e');
    g.addColorStop(1, '#3f7a86');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    speckle(ctx, s, rng, ['#ffffff30', '#1d404d'], 300, 2, 10, 0.4);
  }, 12);
}

export function disposeTextureCache(): void {
  for (const t of cache.values()) t.dispose();
  cache.clear();
}
