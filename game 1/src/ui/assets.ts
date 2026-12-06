import type { UpgradeId } from '../mowers/MowerDefinitions';
import { assetUrl } from '../core/assetUrl';

/**
 * Pfade der UI-Grafiken (liegen in public/ui, siehe UI_ASSETS.md).
 * Über BASE_URL aufgelöst, damit der Build auch in Unterordnern läuft (vite base './').
 */
export function uiAsset(path: string): string {
  return assetUrl(`ui/${path}`);
}

export const LOGO_FOX = uiAsset('logo-fox.png');
export const STAMP_DONE = uiAsset('stamp-done.png');
export const TITLE_BG = uiAsset('title-bg.webp');
export const COIN = uiAsset('icons/coin.png');

/** Kundenporträt und Postkarte je Grundstück. Fehlt ein Eintrag, zeigt die UI CSS-Platzhalter. */
export const LOT_ART: Record<string, { portrait: string; postcard: string }> = {
  sonnenweg: { portrait: uiAsset('clients/huber.webp'), postcard: uiAsset('lots/sonnenweg.webp') },
  lindenstrasse: { portrait: uiAsset('clients/albers.webp'), postcard: uiAsset('lots/lindenstrasse.webp') },
  seeblick: { portrait: uiAsset('clients/weidenfeld.webp'), postcard: uiAsset('lots/seeblick.webp') },
};

export const UPGRADE_ICONS: Record<UpgradeId, string> = {
  deck: uiAsset('icons/deck.png'),
  drive: uiAsset('icons/drive.png'),
  engine: uiAsset('icons/engine.png'),
  catcher: uiAsset('icons/catcher.png'),
};

/** Stellt Bild-URLs als CSS-Variablen bereit (für Hintergründe in styles.css). */
export function applyCssAssetVars(): void {
  const s = document.documentElement.style;
  s.setProperty('--img-title-bg', `url("${TITLE_BG}")`);
}
