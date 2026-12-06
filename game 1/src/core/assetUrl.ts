/**
 * Löst einen Asset-Pfad relativ zu public/ auf (z. B. 'models/mower.glb').
 * In der Einzeldatei-Variante (npm run build:single) legt das Build-Skript eine Tabelle
 * window.__INLINE_ASSETS mit data-URIs an; sonst wird normal über BASE_URL aufgelöst.
 */
declare global {
  interface Window {
    __INLINE_ASSETS?: Record<string, string>;
  }
}

export function assetUrl(rel: string): string {
  return window.__INLINE_ASSETS?.[rel] ?? `${import.meta.env.BASE_URL}${rel}`;
}
