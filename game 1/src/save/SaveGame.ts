import { type Settings, defaultSettings } from '../core/Settings';
import { type UpgradeLevels, defaultUpgradeLevels } from '../mowers/MowerDefinitions';

const KEY = 'rasenfuchs-save-v1';

export interface LotRecord {
  completed: number;
  bestProgress: number;
  bestTime: number | null;
  earned: number;
}

export interface SaveData {
  version: 1;
  money: number;
  mowerId: string;
  upgrades: UpgradeLevels;
  lots: Record<string, LotRecord>;
  totalEarned: number;
  totalArea: number;
  settings: Settings;
}

export function newSave(settings?: Settings): SaveData {
  return {
    version: 1,
    money: 0,
    mowerId: 'push-basic',
    upgrades: defaultUpgradeLevels(),
    lots: {},
    totalEarned: 0,
    totalArea: 0,
    settings: settings ?? defaultSettings(),
  };
}

export function loadSave(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<SaveData>;
    if (data.version !== 1) return null;
    const base = newSave();
    return {
      ...base,
      ...data,
      upgrades: { ...base.upgrades, ...data.upgrades },
      settings: { ...base.settings, ...data.settings, volumes: { ...base.settings.volumes, ...data.settings?.volumes } },
      lots: data.lots ?? {},
    } as SaveData;
  } catch (e) {
    console.warn('Spielstand konnte nicht geladen werden', e);
    return null;
  }
}

export function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch (e) {
    console.warn('Spielstand konnte nicht gespeichert werden', e);
  }
}

export function hasProgress(data: SaveData | null): boolean {
  return !!data && (data.totalEarned > 0 || Object.keys(data.lots).length > 0);
}

export function clearSave(): void {
  localStorage.removeItem(KEY);
}
