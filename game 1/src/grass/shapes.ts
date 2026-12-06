/** 2D-Formen in der XZ-Ebene für Rasenflächen, Aussparungen und Kollision. */
export type Shape =
  | { kind: 'rect'; x: number; z: number; w: number; d: number; rot?: number }
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'poly'; points: [number, number][] };

export interface Bounds {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
}

export function pointInShape(s: Shape, x: number, z: number, margin = 0): boolean {
  switch (s.kind) {
    case 'circle': {
      const dx = x - s.x;
      const dz = z - s.z;
      const r = s.r + margin;
      return dx * dx + dz * dz <= r * r;
    }
    case 'rect': {
      let dx = x - s.x;
      let dz = z - s.z;
      if (s.rot) {
        const c = Math.cos(-s.rot);
        const sn = Math.sin(-s.rot);
        const rx = dx * c + dz * sn;
        const rz = -dx * sn + dz * c;
        dx = rx;
        dz = rz;
      }
      return Math.abs(dx) <= s.w / 2 + margin && Math.abs(dz) <= s.d / 2 + margin;
    }
    case 'poly': {
      let inside = false;
      const pts = s.points;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, zi] = pts[i];
        const [xj, zj] = pts[j];
        if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
      }
      if (inside || margin <= 0) return inside;
      // Bei positivem Rand: Abstand zu den Kanten prüfen
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        if (distToSegment(x, z, pts[j][0], pts[j][1], pts[i][0], pts[i][1]) <= margin) return true;
      }
      return false;
    }
  }
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const abx = bx - ax;
  const abz = bz - az;
  const len2 = abx * abx + abz * abz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / len2)) : 0;
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

export function shapeBounds(s: Shape): Bounds {
  switch (s.kind) {
    case 'circle':
      return { minX: s.x - s.r, minZ: s.z - s.r, maxX: s.x + s.r, maxZ: s.z + s.r };
    case 'rect': {
      const c = Math.abs(Math.cos(s.rot ?? 0));
      const sn = Math.abs(Math.sin(s.rot ?? 0));
      const hx = (s.w / 2) * c + (s.d / 2) * sn;
      const hz = (s.w / 2) * sn + (s.d / 2) * c;
      return { minX: s.x - hx, minZ: s.z - hz, maxX: s.x + hx, maxZ: s.z + hz };
    }
    case 'poly': {
      const b = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
      for (const [x, z] of s.points) {
        b.minX = Math.min(b.minX, x);
        b.maxX = Math.max(b.maxX, x);
        b.minZ = Math.min(b.minZ, z);
        b.maxZ = Math.max(b.maxZ, z);
      }
      return b;
    }
  }
}

export function unionBounds(list: Bounds[]): Bounds {
  return list.reduce(
    (a, b) => ({
      minX: Math.min(a.minX, b.minX),
      minZ: Math.min(a.minZ, b.minZ),
      maxX: Math.max(a.maxX, b.maxX),
      maxZ: Math.max(a.maxZ, b.maxZ),
    }),
    { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity },
  );
}

/** Deterministischer Zufallsgenerator (mulberry32). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Einfaches, glattes 2D-Wertrauschen (0..1). */
export function valueNoise2D(seed: number): (x: number, z: number) => number {
  const hash = (ix: number, iz: number) => {
    let h = (ix * 374761393 + iz * 668265263 + seed * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x, z) => {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    const fx = smooth(x - ix);
    const fz = smooth(z - iz);
    const a = hash(ix, iz);
    const b = hash(ix + 1, iz);
    const c = hash(ix, iz + 1);
    const d = hash(ix + 1, iz + 1);
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  };
}
