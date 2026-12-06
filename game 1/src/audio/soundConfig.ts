/**
 * Sound-Manifest – hier später echte Audiodateien eintragen.
 *
 * Dateien gehören nach `public/audio/...` und werden relativ angegeben,
 * z. B. 'audio/sfx/mower-start.ogg'. Ist für eine ID keine Datei eingetragen,
 * wird automatisch der prozedurale Ersatzklang verwendet.
 */
import type { SfxId } from './AudioManager';

export const SFX_FILES: Partial<Record<SfxId, string>> = {
  // 'ui.click': 'audio/sfx/click.ogg',
  // 'mower.start': 'audio/sfx/mower-start.ogg',
  // 'catcher.empty': 'audio/sfx/catcher-empty.ogg',
};

/**
 * Motor-Loops (optional). Sobald `loop` gesetzt ist, ersetzt ein Sample-basierter
 * Motor den prozeduralen. Das Sample sollte bei mittlerer Drehzahl aufgenommen
 * sein und sich nahtlos loopen lassen; die Tonhöhe wird über die Drehzahl gesteuert.
 */
export const ENGINE_FILES: { loop: string | null; cutLoop: string | null } = {
  loop: null, // z. B. 'audio/sfx/engine-loop.ogg'
  cutLoop: null, // z. B. 'audio/sfx/grass-cut-loop.ogg'
};

/** Umgebungs-Loop (optional), ersetzt die prozeduralen Vögel + Wind. */
export const AMBIENCE_FILE: string | null = null; // z. B. 'audio/ambience/garden.ogg'

export type MusicContext = 'menu' | 'job' | 'results';

export interface MusicTrack {
  title: string;
  url: string;
  contexts: MusicContext[];
}

/**
 * Musik-Playlist. Leer = keine Musik. Tracks werden pro Kontext zufällig
 * abgespielt und weich übergeblendet.
 */
export const MUSIC_TRACKS: MusicTrack[] = [
  // { title: 'Sonntagmorgen', url: 'audio/music/menu-theme.mp3', contexts: ['menu', 'results'] },
  // { title: 'Streifenmuster', url: 'audio/music/job-01.mp3', contexts: ['job'] },
];
