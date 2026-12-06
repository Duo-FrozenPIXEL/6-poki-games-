export type QualityLevel = 'low' | 'medium' | 'high';

export interface VolumeSettings {
  master: number;
  music: number;
  sfx: number;
  engine: number;
  ambience: number;
}

export interface Settings {
  quality: QualityLevel;
  volumes: VolumeSettings;
  mouseSensitivity: number;
  touchSensitivity: number;
  invertY: boolean;
  showFps: boolean;
}

export interface QualityPreset {
  label: string;
  pixelRatioCap: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Grashalme pro Quadratmeter in voller Dichte (nahe Kamera). */
  grassDensity: number;
  /** Bis zu dieser Distanz wird volle Dichte gerendert. */
  grassLodNear: number;
  /** Ab dieser Distanz wird nur noch die Minimaldichte gerendert. */
  grassLodFar: number;
  grassLodMinFraction: number;
  /** Ab hier schrumpfen die Halme im Shader (Übergang zum Fern-Rasen). */
  grassFadeStart: number;
  /** Ab hier keine Halme mehr: nur noch der Rasenboden, der wie hohes bzw. gemähtes Gras aussieht. */
  grassFadeEnd: number;
  standardMaterials: boolean;
  /** Kantenlänge eines Texels der vorberechneten Schattentextur in Metern. */
  shadowTexelSize: number;
  /**
   * Echtzeit-Schatten im Level (statische Objekte nutzen immer den vorberechneten Schatten):
   * off = keine, dynamic = nur Mäher und Spieler (grob), full = Mäher, Spieler und Gras.
   */
  realtimeShadows: 'off' | 'dynamic' | 'full';
  /** Auflösung der Echtzeit-Schattenkarte im Level. */
  realtimeShadowMapSize: number;
  /** Kantenlänge eines Texels der Mäh-Maske in Metern. */
  mowTexelSize: number;
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPreset> = {
  low: {
    label: 'Niedrig',
    pixelRatioCap: 1.25,
    shadows: true,
    shadowMapSize: 1024,
    grassDensity: 160,
    grassLodNear: 3,
    grassLodFar: 12,
    grassLodMinFraction: 0.12,
    grassFadeStart: 9,
    grassFadeEnd: 14,
    standardMaterials: false,
    mowTexelSize: 0.09,
    shadowTexelSize: 0.25,
    realtimeShadows: 'off',
    realtimeShadowMapSize: 512,
  },
  medium: {
    label: 'Mittel',
    pixelRatioCap: 1.75,
    shadows: true,
    shadowMapSize: 2048,
    grassDensity: 300,
    grassLodNear: 3,
    grassLodFar: 16,
    grassLodMinFraction: 0.12,
    grassFadeStart: 13,
    grassFadeEnd: 20,
    standardMaterials: true,
    mowTexelSize: 0.075,
    shadowTexelSize: 0.1,
    realtimeShadows: 'dynamic',
    realtimeShadowMapSize: 512,
  },
  high: {
    label: 'Hoch',
    pixelRatioCap: 2,
    shadows: true,
    shadowMapSize: 4096,
    grassDensity: 380,
    grassLodNear: 15,
    grassLodFar: 50,
    grassLodMinFraction: 0.22,
    grassFadeStart: 22,
    grassFadeEnd: 30,
    standardMaterials: true,
    mowTexelSize: 0.06,
    shadowTexelSize: 0.1,
    realtimeShadows: 'full',
    realtimeShadowMapSize: 4096,
  },
};

export function isTouchDevice(): boolean {
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && !window.matchMedia('(pointer: fine)').matches;
}

export function detectDefaultQuality(): QualityLevel {
  if (isTouchDevice()) return 'low';
  const cores = navigator.hardwareConcurrency ?? 4;
  return cores >= 8 ? 'high' : 'medium';
}

export function defaultSettings(): Settings {
  return {
    quality: detectDefaultQuality(),
    volumes: { master: 0.8, music: 0.6, sfx: 0.8, engine: 0.7, ambience: 0.6 },
    mouseSensitivity: 1,
    touchSensitivity: 1,
    invertY: false,
    showFps: false,
  };
}
