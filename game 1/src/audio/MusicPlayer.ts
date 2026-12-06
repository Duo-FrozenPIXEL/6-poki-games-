import type { AudioManager } from './AudioManager';
import { MUSIC_TRACKS, type MusicContext, type MusicTrack } from './soundConfig';

/**
 * Musik-Slot: spielt Tracks aus soundConfig.MUSIC_TRACKS je nach Kontext
 * (Menü, Auftrag, Ergebnis) mit weicher Überblendung über den Musik-Bus.
 * Solange die Playlist leer ist, bleibt es still.
 */
export class MusicPlayer {
  private context: MusicContext | null = null;
  private current: { el: HTMLAudioElement; gain: GainNode; track: MusicTrack } | null = null;
  private lastTrack: MusicTrack | null = null;
  /** Wird bei jedem Trackwechsel aufgerufen (z. B. für eine "Jetzt läuft"-Anzeige). */
  onTrackChange: ((track: MusicTrack | null) => void) | null = null;

  constructor(private readonly audio: AudioManager) {}

  get hasTracks(): boolean {
    return MUSIC_TRACKS.length > 0;
  }

  /** Nach dem Entsperren des AudioContext aufgerufen. */
  attach(): void {
    if (this.context) this.playNext();
  }

  setContext(context: MusicContext): void {
    if (this.context === context) return;
    this.context = context;
    if (!this.audio.ready) return;
    const playing = this.current?.track;
    if (playing && playing.contexts.includes(context)) return;
    this.playNext();
  }

  private pick(): MusicTrack | null {
    const ctx = this.context;
    if (!ctx) return null;
    const list = MUSIC_TRACKS.filter((t) => t.contexts.includes(ctx));
    if (list.length === 0) return null;
    const pool = list.length > 1 ? list.filter((t) => t !== this.lastTrack) : list;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private playNext(): void {
    const track = this.pick();
    this.fadeOutCurrent();
    if (!track || !this.audio.ctx) {
      this.onTrackChange?.(null);
      return;
    }
    const ctx = this.audio.ctx;
    const el = new Audio(track.url);
    el.crossOrigin = 'anonymous';
    el.preload = 'auto';
    const src = ctx.createMediaElementSource(el);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(1, ctx.currentTime + 2.5);
    src.connect(gain).connect(this.audio.bus('music'));
    el.addEventListener('ended', () => {
      if (this.current?.el === el) this.playNext();
    });
    void el.play().catch((e) => console.warn('[Musik] Wiedergabe fehlgeschlagen', e));
    this.current = { el, gain, track };
    this.lastTrack = track;
    this.onTrackChange?.(track);
  }

  private fadeOutCurrent(): void {
    const cur = this.current;
    if (!cur || !this.audio.ctx) return;
    const t = this.audio.ctx.currentTime;
    cur.gain.gain.cancelScheduledValues(t);
    cur.gain.gain.setValueAtTime(cur.gain.gain.value, t);
    cur.gain.gain.linearRampToValueAtTime(0, t + 2);
    window.setTimeout(() => {
      cur.el.pause();
      cur.gain.disconnect();
    }, 2200);
    this.current = null;
  }

  stop(): void {
    this.context = null;
    this.fadeOutCurrent();
  }
}
