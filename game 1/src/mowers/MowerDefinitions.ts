export type UpgradeId = 'deck' | 'drive' | 'engine' | 'catcher';
export type MowerKind = 'push' | 'ride';

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  description: string;
  /** Werte für Stufe 0..max. */
  values: number[];
  /** Preise für Stufe 1..max (Index 0 = Preis für Stufe 1). */
  prices: number[];
  format: (v: number) => string;
}

export interface MowerDef {
  id: string;
  name: string;
  kind: MowerKind;
  description: string;
  price: number;
  available: boolean;
  upgrades: Record<UpgradeId, UpgradeDef>;
}

export interface MowerStats {
  /** Schnittbreite in Metern. */
  cutWidth: number;
  /** Höchstgeschwindigkeit in m/s. */
  speed: number;
  /** 0..1: wie stark hohes Gras den Mäher ausbremst (kleiner = besser). */
  loadPenalty: number;
  /** Fangkorb-Kapazität in m² hohem Gras. */
  catcherCapacity: number;
}

export type UpgradeLevels = Record<UpgradeId, number>;

export const UPGRADE_ORDER: UpgradeId[] = ['deck', 'drive', 'engine', 'catcher'];

/*
 * Degressive Progression: am Anfang viele billige Stufen mit spürbarem Effekt,
 * danach steigen die Preise geometrisch (~1,55×), während der Zugewinn je Stufe sinkt.
 * Der Startkorb ist bewusst winzig – das erste Upgrade ist nach einer Korbladung bezahlt.
 */
const PUSH_UPGRADES: Record<UpgradeId, UpgradeDef> = {
  deck: {
    id: 'deck',
    name: 'Mähdeck',
    description: 'Breiteres Mähwerk schneidet mehr Fläche pro Bahn.',
    values: [0.48, 0.52, 0.56, 0.6, 0.63, 0.66, 0.69, 0.72, 0.74, 0.76, 0.78],
    prices: [12, 20, 32, 50, 80, 125, 195, 300, 460, 700],
    format: (v) => `${Math.round(v * 100)} cm`,
  },
  drive: {
    id: 'drive',
    name: 'Radantrieb',
    description: 'Stärkerer Vortrieb – du kommst schneller voran.',
    values: [1.7, 1.9, 2.08, 2.24, 2.38, 2.5, 2.6, 2.7, 2.8, 2.9, 3.0],
    prices: [10, 18, 28, 45, 70, 110, 175, 270, 420, 650],
    format: (v) => `${v.toFixed(1)} m/s`,
  },
  engine: {
    id: 'engine',
    name: 'Motor',
    description: 'Mehr Leistung: hohes Gras bremst dich weniger aus.',
    values: [0.5, 0.44, 0.39, 0.34, 0.3, 0.26, 0.22, 0.19, 0.16, 0.13, 0.1],
    prices: [10, 16, 26, 40, 65, 100, 160, 250, 380, 600],
    format: (v) => `${Math.round((1 - v) * 100)} % Kraft`,
  },
  catcher: {
    id: 'catcher',
    name: 'Fangkorb',
    description: 'Größerer Korb – mehr Gras pro Fahrt zum Container.',
    values: [18, 26, 35, 46, 60, 76, 95, 120, 150, 200, 300],
    prices: [8, 14, 22, 35, 55, 85, 130, 200, 310, 480],
    format: (v) => `${v} m²`,
  },
};

export const MOWERS: MowerDef[] = [
  {
    id: 'push-basic',
    name: 'Rasenfuchs 46',
    kind: 'push',
    description: 'Solider Benzin-Schiebemäher mit Fangkorb. Der Einstieg in dein Mähimperium.',
    price: 0,
    available: true,
    upgrades: PUSH_UPGRADES,
  },
  {
    id: 'ride-tractor',
    name: 'Rasenfuchs Trac 92',
    kind: 'ride',
    description: 'Aufsitzmäher für große Flächen. Kommt in einem späteren Update.',
    price: 2400,
    available: false,
    upgrades: PUSH_UPGRADES,
  },
];

export function getMower(id: string): MowerDef {
  return MOWERS.find((m) => m.id === id) ?? MOWERS[0];
}

export function defaultUpgradeLevels(): UpgradeLevels {
  return { deck: 0, drive: 0, engine: 0, catcher: 0 };
}

export function computeStats(def: MowerDef, levels: UpgradeLevels): MowerStats {
  const u = def.upgrades;
  const v = (id: UpgradeId) => u[id].values[Math.min(levels[id], u[id].values.length - 1)];
  return {
    cutWidth: v('deck'),
    speed: v('drive'),
    loadPenalty: v('engine'),
    catcherCapacity: v('catcher'),
  };
}

export function maxLevel(def: UpgradeDef): number {
  return def.values.length - 1;
}
