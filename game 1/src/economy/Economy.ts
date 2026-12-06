import type { LotDef } from '../levels/LotDefinitions';
import { LOTS } from '../levels/LotDefinitions';
import { type MowerDef, type UpgradeId, maxLevel } from '../mowers/MowerDefinitions';
import type { SaveData } from '../save/SaveGame';

export const MIN_PROGRESS = 0.9;
export const PERFECT_PROGRESS = 0.995;
/** Erlös für Grünschnitt am Container, in € pro m². */
export const GRASS_PRICE = 0.4;

export function grassValue(area: number): number {
  return Math.max(1, Math.round(area * GRASS_PRICE));
}

export interface PayBreakdown {
  progress: number;
  quality: number;
  base: number;
  timeBonus: number;
  perfectBonus: number;
  total: number;
  parTime: number;
}

/** Richtzeit: grob das Tempo mit leicht verbessertem Startgerät. */
export function parTime(lawnArea: number): number {
  return Math.round(lawnArea / 0.72 + 25);
}

export function computePay(lot: LotDef, progress: number, time: number, lawnArea: number): PayBreakdown {
  const q = progress >= 0.98 ? 1 : 0.6 + (0.4 * Math.max(0, progress - MIN_PROGRESS)) / (0.98 - MIN_PROGRESS);
  const base = Math.round(lot.basePay * q);
  const par = parTime(lawnArea);
  const timeBonus = time <= par ? Math.round(lot.basePay * 0.25) : time <= par * 1.4 ? Math.round(lot.basePay * 0.1) : 0;
  const perfectBonus = progress >= PERFECT_PROGRESS ? Math.round(lot.basePay * 0.15) : 0;
  return { progress, quality: q, base, timeBonus, perfectBonus, total: base + timeBonus + perfectBonus, parTime: par };
}

export function isLotUnlocked(lot: LotDef, save: SaveData): boolean {
  if (!lot.unlockAfter) return true;
  return (save.lots[lot.unlockAfter]?.completed ?? 0) > 0;
}

export function maxPay(lot: LotDef): number {
  return lot.basePay + Math.round(lot.basePay * 0.25) + Math.round(lot.basePay * 0.15);
}

export function upgradePrice(mower: MowerDef, id: UpgradeId, currentLevel: number): number | null {
  const def = mower.upgrades[id];
  if (currentLevel >= maxLevel(def)) return null;
  return def.prices[currentLevel];
}

export function tryBuyUpgrade(save: SaveData, mower: MowerDef, id: UpgradeId): boolean {
  const lvl = save.upgrades[id];
  const price = upgradePrice(mower, id, lvl);
  if (price === null || save.money < price) return false;
  save.money -= price;
  save.upgrades[id] = lvl + 1;
  return true;
}

export function applyJobResult(save: SaveData, lot: LotDef, pay: PayBreakdown, time: number, mowedArea: number): void {
  const rec = save.lots[lot.id] ?? { completed: 0, bestProgress: 0, bestTime: null, earned: 0 };
  rec.completed += 1;
  rec.bestProgress = Math.max(rec.bestProgress, pay.progress);
  rec.bestTime = rec.bestTime === null ? time : Math.min(rec.bestTime, time);
  rec.earned += pay.total;
  save.lots[lot.id] = rec;
  save.money += pay.total;
  save.totalEarned += pay.total;
  save.totalArea += mowedArea;
}

export function nextLockedLot(save: SaveData): LotDef | undefined {
  return LOTS.find((l) => !isLotUnlocked(l, save));
}

export function formatMoney(v: number): string {
  return `${Math.round(v).toLocaleString('de-DE')} €`;
}

export function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Wählt den nächsten Auftrag automatisch: zuerst noch nie erledigte
 * (freigeschaltete) Grundstücke, danach zufällig – bevorzugt die größeren.
 */
export function pickNextLot(save: SaveData, lastId: string | null): LotDef {
  const unlocked = LOTS.filter((l) => isLotUnlocked(l, save));
  const fresh = unlocked.find((l) => !save.lots[l.id]?.completed);
  if (fresh) return fresh;
  const pool = unlocked.length > 1 ? unlocked.filter((l) => l.id !== lastId) : unlocked;
  const weights = pool.map((_, i) => i + 1);
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}
