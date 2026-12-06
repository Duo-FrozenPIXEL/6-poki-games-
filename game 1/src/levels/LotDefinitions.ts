import type { Shape } from '../grass/shapes';
import type { SunConfig } from '../render/Environment';
import type { PropDef } from './props';

/**
 * Grundstücke (Aufträge). Ein Grundstück liegt zentriert um den Ursprung:
 * x ∈ [-w/2, w/2], z ∈ [-d/2, d/2]. Die Straße liegt auf der +Z-Seite.
 */
export interface LotDef {
  id: string;
  name: string;
  client: string;
  description: string;
  size: { w: number; d: number };
  basePay: number;
  /** Grundstücks-ID, die vorher abgeschlossen sein muss. */
  unlockAfter?: string;
  lawn: Shape[];
  props: PropDef[];
  /** Reine Deko außerhalb des Grundstücks (Nachbarhäuser, Auto ...). */
  decor: PropDef[];
  streetZ: number | null;
  spawn: { x: number; z: number; yaw: number };
  seed: number;
  sun?: SunConfig;
}

export const LOTS: LotDef[] = [
  {
    id: 'sonnenweg',
    name: 'Vorgarten Sonnenweg 3',
    client: 'Familie Huber',
    description: 'Kleiner Vorgarten mit Apfelbaum und Gartenzwerg. Ideal zum Warmwerden.',
    size: { w: 18, d: 16 },
    basePay: 55,
    lawn: [{ kind: 'rect', x: 0, z: 2.8, w: 17.4, d: 9.8 }],
    props: [
      { type: 'house', x: 0, z: -6.5, w: 12, d: 8, wall: '#ece3cf', roof: '#8a3b2a', floors: 2, doorSide: 1, model: 'house_family' },
      { type: 'path', x: 1.5, z: 3.1, w: 1.3, d: 9.8 },
      { type: 'bed', x: -4.3, z: -1.35, w: 5, d: 1.0 },
      { type: 'tree', x: -5.5, z: 3.5, h: 6.5, kind: 'round', seed: 3 },
      { type: 'gnome', x: -2.2, z: 5.6, rot: 0.4 },
      { type: 'manhole', x: 5.0, z: 1.0, rot: 0.3 },
      { type: 'bin', x: 7.6, z: 6.9 },
      { type: 'workshop', x: -4.9, z: 7.0 },
      { type: 'fence', from: [-9, 8], to: [0.85, 8] },
      { type: 'fence', from: [2.15, 8], to: [9, 8] },
      { type: 'fence', from: [9, -2.4], to: [9, 8] },
      { type: 'hedge', from: [-9.1, -2.4], to: [-9.1, 8], h: 1.4, t: 0.7 },
    ],
    decor: [
      { type: 'house', x: -21, z: -6, w: 10, d: 8, wall: '#d9d2c4', roof: '#4a4a4f', decor: true, doorSide: 1, model: 'house_farm' },
      { type: 'house', x: 21, z: -6, w: 11, d: 8, wall: '#efe7d6', roof: '#6e2f25', decor: true, doorSide: 1, model: 'house_american' },
      { type: 'house', x: -12, z: 26, w: 10, d: 8, wall: '#e5dccb', roof: '#7a3426', decor: true, doorSide: -1, rot: Math.PI, model: 'house_family' },
      { type: 'house', x: 6, z: 27, w: 12, d: 8, wall: '#f0ece2', roof: '#3d3d42', decor: true, doorSide: -1, rot: Math.PI, model: 'house_farm' },
      { type: 'van', x: -3.5, z: 11.9 },
    ],
    streetZ: 13.6,
    spawn: { x: 4.2, z: 6.6, yaw: 0 },
    seed: 11,
  },
  {
    id: 'lindenstrasse',
    name: 'Garten Lindenstraße 12',
    client: 'Herr Albers',
    description: 'Familiengarten mit Trampolin, Schuppen und Trittsteinen. Vorsicht an den Beeten!',
    size: { w: 20, d: 20 },
    basePay: 140,
    unlockAfter: 'sonnenweg',
    lawn: [{ kind: 'rect', x: 0, z: -1.3, w: 19.2, d: 16.6 }],
    props: [
      { type: 'house', x: 0, z: 14.6, w: 10, d: 9, wall: '#f2eadb', roof: '#5a5d63', floors: 2, doorSide: -1, model: 'house_farm' },
      { type: 'path', x: 0, z: 8.6, w: 8, d: 2.9 },
      { type: 'shed', x: -7.1, z: -7.95, w: 3.7, d: 5.3, rot: Math.PI / 2 },
      ...stepStones(-1.2, 6.4, -6.6, -5.9, 5),
      { type: 'trampoline', x: 4.6, z: -4, r: 1.7 },
      { type: 'tree', x: -3.6, z: -1.2, h: 7, kind: 'round', seed: 7 },
      { type: 'tree', x: 6.8, z: 3.2, h: 7.5, kind: 'birch', seed: 9 },
      { type: 'bed', x: -6.4, z: 2.6, w: 3, d: 1.4, colors: [0x3f8a2a, 0xd8402a, 0xf2a23a] },
      { type: 'gnome', x: -3.4, z: -7.4, rot: 0.8 },
      { type: 'manhole', x: 2.0, z: 1.5, rot: 1.1 },
      { type: 'bin', x: 8.5, z: 6.1 },
      { type: 'workshop', x: -6.6, z: 8.5 },
      { type: 'fence', from: [-10, -10], to: [-10, 10], color: 0x9a7048 },
      { type: 'fence', from: [10, -10], to: [10, 10], color: 0x9a7048 },
      { type: 'hedge', from: [-10, -10.2], to: [10, -10.2], h: 1.9, t: 0.8 },
    ],
    decor: [
      { type: 'house', x: -10.6, z: 13.6, w: 10, d: 7, wall: '#e6dcc8', roof: '#5a5d63', decor: true, doorSide: -1, model: 'house_american' },
      { type: 'house', x: 10.6, z: 13.6, w: 10, d: 7, wall: '#efe3d2', roof: '#5a5d63', decor: true, doorSide: -1, model: 'house_family' },
      { type: 'house', x: -6, z: -26, w: 11, d: 8, wall: '#ddd5c5', roof: '#7a3426', decor: true, doorSide: 1, model: 'house_farm' },
      { type: 'house', x: 12, z: -27, w: 10, d: 8, wall: '#f1ebe0', roof: '#45464b', decor: true, doorSide: 1, model: 'house_american' },
    ],
    streetZ: 24,
    spawn: { x: 0, z: 6.2, yaw: 0 },
    seed: 23,
    sun: { elevation: 46, azimuth: 120 },
  },
  {
    id: 'seeblick',
    name: 'Villa Seeblick',
    client: 'Dr. Weidenfeld',
    description: 'Großer Villengarten mit Teich, Kiesweg und altem Baumbestand. Zwei Container.',
    size: { w: 28, d: 24 },
    basePay: 360,
    unlockAfter: 'lindenstrasse',
    lawn: [{ kind: 'rect', x: 0, z: 1.3, w: 27.2, d: 20.6 }],
    props: [
      { type: 'house', x: 0, z: -16.5, w: 16, d: 9, wall: '#f4f0e6', roof: '#3b3c40', floors: 2, doorSide: 1, model: 'house_american' },
      { type: 'path', x: 0, z: -10.5, w: 14, d: 3 },
      { type: 'path', x: 0, z: 1.5, w: 1.8, d: 21, surface: 'gravel' },
      { type: 'pond', x: -7, z: 2, r: 2.6 },
      { type: 'tree', x: -10.5, z: -6, h: 8, kind: 'round', seed: 21 },
      { type: 'tree', x: 10, z: -5.5, h: 9, kind: 'round', seed: 22 },
      { type: 'tree', x: 7, z: 5, h: 8, kind: 'birch', seed: 23 },
      { type: 'tree', x: -11.5, z: 9.4, h: 7.5, kind: 'conifer', seed: 25 },
      { type: 'bush', x: -12.6, z: -1, r: 1 },
      { type: 'bed', x: -6.6, z: 10.9, w: 5, d: 1.1, colors: [0xb05fd6, 0xffffff, 0xe8434f] },
      { type: 'bench', x: -7, z: 5.6, rot: Math.PI },
      { type: 'manhole', x: 3.5, z: -3.0, rot: 2.2 },
      { type: 'bin', x: 12.9, z: 11 },
      { type: 'workshop', x: -2.6, z: 10.9 },
      { type: 'bin', x: -12.9, z: -8.2, rot: Math.PI / 2 },
      { type: 'fence', from: [-14, 12], to: [-1.1, 12], color: 0x2a2a2a },
      { type: 'fence', from: [1.1, 12], to: [14, 12], color: 0x2a2a2a },
      { type: 'hedge', from: [-14.2, -12], to: [-14.2, 12], h: 2, t: 0.9 },
      { type: 'hedge', from: [14.2, -12], to: [14.2, 12], h: 2, t: 0.9 },
      { type: 'hedge', from: [-14.2, -12.3], to: [-8.2, -12.3], h: 2, t: 0.9 },
      { type: 'hedge', from: [8.2, -12.3], to: [14.2, -12.3], h: 2, t: 0.9 },
    ],
    decor: [
      { type: 'house', x: -30, z: -8, w: 13, d: 10, wall: '#e8e0d0', roof: '#6e2f25', decor: true, doorSide: 1, model: 'house_family' },
      { type: 'house', x: 30, z: -10, w: 14, d: 10, wall: '#f2eee6', roof: '#3b3c40', decor: true, doorSide: 1, model: 'house_farm' },
      { type: 'house', x: -8, z: 32, w: 12, d: 9, wall: '#efe6d4', roof: '#7a3426', decor: true, doorSide: -1, rot: Math.PI, model: 'house_american' },
      { type: 'van', x: -6, z: 16 },
    ],
    streetZ: 17.6,
    spawn: { x: 2.4, z: 10.6, yaw: 0 },
    seed: 37,
    sun: { elevation: 32, azimuth: 200 },
  },
];

function stepStones(x0: number, z0: number, x1: number, z1: number, n: number): PropDef[] {
  const out: PropDef[] = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const wobble = Math.sin(i * 1.7) * 0.25;
    out.push({ type: 'stone', x: x0 + (x1 - x0) * t + wobble, z: z0 + (z1 - z0) * t, r: 0.27 });
  }
  return out;
}

export function getLot(id: string): LotDef | undefined {
  return LOTS.find((l) => l.id === id);
}
