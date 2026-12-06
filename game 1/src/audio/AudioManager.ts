import type { VolumeSettings } from '../core/Settings';
import { AmbienceSound, ProceduralAmbience, SampleAmbience } from './Ambience';
import { MusicPlayer } from './MusicPlayer';
import { type EngineSound, ProceduralEngine, SampleEngine } from './EngineSound';
import { playProceduralSfx } from './proceduralSfx';
import { AMBIENCE_FILE, ENGINE_FILES, SFX_FILES } from './soundConfig';

export type BusName = 'music' | 'sfx' | 'engine' | 'ambience';

export type SfxId =
  | 'ui.click'
  | 'ui.hover'
  | 'ui.buy'
  | 'ui.error'
  | 'ui.open'
  | 'job.complete'
  | 'job.cash'
  | 'mower.start'
  | 'mower.stop'
  | 'catcher.empty'
  | 'catcher.full'
  | 'mower.bump';

/**
 * Zentrale Audio-Verwaltung mit getrennten Bussen:
 *   master ─┬─ music    (Musik-Playlist, siehe soundConfig.ts)
 *           ├─ sfx      (UI- und Spielgeräusche)
 *           ├─ engine   (Motor + Schnittgeräusch)
 *           └─ ambience (Vögel, Wind)
 * Jede Quelle ist austauschbar: Sind in soundConfig.ts Dateien eingetragen,
 * werden diese statt der prozeduralen Klänge genutzt.
 */
export class AudioManager {
  ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private buses: Partial<Record<BusName, GainNode>> = {};
  private volumes: VolumeSettings;
  private readonly buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  readonly music = new MusicPlayer(this);
  private ambience: AmbienceSound | null = null;
  private lastSfx = new Map<SfxId, number>();

  constructor(volumes: VolumeSettings) {
    this.volumes = { ...volumes };
  }

  get ready(): boolean {
    return this.ctx !== null;
  }

  /** Muss aus einer Nutzer-Geste heraus aufgerufen werden (Autoplay-Regeln). */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      for (const name of ['music', 'sfx', 'engine', 'ambience'] as BusName[]) {
        const g = this.ctx.createGain();
        g.connect(this.master);
        this.buses[name] = g;
      }
      this.applyVolumes();
      this.preload();
      this.music.attach();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  bus(name: BusName): GainNode {
    const b = this.buses[name];
    if (!b) throw new Error('AudioContext noch nicht entsperrt');
    return b;
  }

  setVolumes(v: VolumeSettings): void {
    this.volumes = { ...v };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const curve = (x: number) => x * x; // wahrnehmungsgerechter
    this.master.gain.setTargetAtTime(curve(this.volumes.master), t, 0.03);
    this.buses.music?.gain.setTargetAtTime(curve(this.volumes.music), t, 0.03);
    this.buses.sfx?.gain.setTargetAtTime(curve(this.volumes.sfx), t, 0.03);
    this.buses.engine?.gain.setTargetAtTime(curve(this.volumes.engine), t, 0.03);
    this.buses.ambience?.gain.setTargetAtTime(curve(this.volumes.ambience), t, 0.03);
  }

  private preload(): void {
    for (const url of Object.values(SFX_FILES)) if (url) void this.loadBuffer(url);
    if (ENGINE_FILES.loop) void this.loadBuffer(ENGINE_FILES.loop);
    if (ENGINE_FILES.cutLoop) void this.loadBuffer(ENGINE_FILES.cutLoop);
    if (AMBIENCE_FILE) void this.loadBuffer(AMBIENCE_FILE);
  }

  loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.loading.get(url);
    if (cached) return cached;
    const p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
      .then((data) => this.ctx!.decodeAudioData(data))
      .then((buf) => {
        this.buffers.set(url, buf);
        return buf;
      })
      .catch((err) => {
        console.warn(`[Audio] Konnte ${url} nicht laden`, err);
        return null;
      });
    this.loading.set(url, p);
    return p;
  }

  getBuffer(url: string): AudioBuffer | undefined {
    return this.buffers.get(url);
  }

  play(id: SfxId, opts: { volume?: number; rate?: number } = {}): void {
    if (!this.ctx) return;
    // Spam-Schutz
    const now = this.ctx.currentTime;
    if ((this.lastSfx.get(id) ?? -1) > now - 0.03) return;
    this.lastSfx.set(id, now);

    const url = SFX_FILES[id];
    const buf = url ? this.buffers.get(url) : undefined;
    const out = this.bus('sfx');
    if (buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = opts.rate ?? 1;
      const g = this.ctx.createGain();
      g.gain.value = opts.volume ?? 1;
      src.connect(g).connect(out);
      src.start();
      return;
    }
    playProceduralSfx(this.ctx, out, id, opts.volume ?? 1);
  }

  createEngine(): EngineSound | null {
    if (!this.ctx) return null;
    const loop = ENGINE_FILES.loop ? this.buffers.get(ENGINE_FILES.loop) : undefined;
    if (loop) {
      const cut = ENGINE_FILES.cutLoop ? this.buffers.get(ENGINE_FILES.cutLoop) ?? null : null;
      return new SampleEngine(this.ctx, this.bus('engine'), loop, cut);
    }
    return new ProceduralEngine(this.ctx, this.bus('engine'));
  }

  startAmbience(): void {
    if (!this.ctx || this.ambience) return;
    const buf = AMBIENCE_FILE ? this.buffers.get(AMBIENCE_FILE) : undefined;
    this.ambience = buf ? new SampleAmbience(this.ctx, this.bus('ambience'), buf) : new ProceduralAmbience(this.ctx, this.bus('ambience'));
    this.ambience.start();
  }

  stopAmbience(): void {
    this.ambience?.stop();
    this.ambience = null;
  }

  /** Alles pausieren (z. B. Tab im Hintergrund). */
  suspend(): void {
    if (this.ctx?.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }
}
