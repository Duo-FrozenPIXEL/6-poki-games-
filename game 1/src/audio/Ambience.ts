import { noiseSource } from './noise';

export interface AmbienceSound {
  start(): void;
  stop(): void;
}

/** Prozedurale Gartenatmosphäre: leiser Wind + zufällige Vogelrufe. */
export class ProceduralAmbience implements AmbienceSound {
  private timer = 0;
  private windSrc: AudioBufferSourceNode | null = null;
  private windLfo: OscillatorNode | null = null;
  private out: GainNode | null = null;
  private active = false;

  constructor(private readonly ctx: AudioContext, private readonly dest: AudioNode) {}

  start(): void {
    if (this.active) return;
    this.active = true;
    const ctx = this.ctx;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0, ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + 2);
    this.out.connect(this.dest);

    const wind = noiseSource(ctx);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const wg = ctx.createGain();
    wg.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const depth = ctx.createGain();
    depth.gain.value = 0.035;
    lfo.connect(depth).connect(wg.gain);
    wind.connect(lp).connect(wg).connect(this.out);
    wind.start();
    lfo.start();
    this.windSrc = wind;
    this.windLfo = lfo;
    this.scheduleBird();
  }

  private scheduleBird(): void {
    if (!this.active) return;
    this.timer = window.setTimeout(() => {
      this.bird();
      this.scheduleBird();
    }, 1200 + Math.random() * 4200);
  }

  private bird(): void {
    if (!this.out || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.6 - 0.8;
    const vol = ctx.createGain();
    vol.gain.value = 0.05 + Math.random() * 0.07;
    pan.connect(vol).connect(this.out);
    const base = 2600 + Math.random() * 2400;
    const notes = 2 + Math.floor(Math.random() * 5);
    const style = Math.random();
    let t = ctx.currentTime + 0.02;
    for (let i = 0; i < notes; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const g = ctx.createGain();
      const dur = 0.05 + Math.random() * 0.09;
      const f0 = base * (0.9 + Math.random() * 0.25);
      if (style < 0.5) {
        osc.frequency.setValueAtTime(f0, t);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.35, t + dur);
      } else {
        osc.frequency.setValueAtTime(f0 * 1.3, t);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.85, t + dur);
      }
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(g).connect(pan);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur + 0.03 + Math.random() * 0.08;
    }
    window.setTimeout(() => {
      pan.disconnect();
      vol.disconnect();
    }, (t - ctx.currentTime) * 1000 + 300);
  }

  stop(): void {
    this.active = false;
    window.clearTimeout(this.timer);
    const t = this.ctx.currentTime;
    this.out?.gain.setTargetAtTime(0, t, 0.3);
    this.windSrc?.stop(t + 1.5);
    this.windLfo?.stop(t + 1.5);
    const out = this.out;
    window.setTimeout(() => out?.disconnect(), 1800);
  }
}

export class SampleAmbience implements AmbienceSound {
  private src: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  constructor(private readonly ctx: AudioContext, private readonly dest: AudioNode, private readonly buffer: AudioBuffer) {}

  start(): void {
    this.out = this.ctx.createGain();
    this.out.gain.setValueAtTime(0, this.ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(1, this.ctx.currentTime + 2);
    this.out.connect(this.dest);
    this.src = this.ctx.createBufferSource();
    this.src.buffer = this.buffer;
    this.src.loop = true;
    this.src.connect(this.out);
    this.src.start();
  }

  stop(): void {
    const t = this.ctx.currentTime;
    this.out?.gain.setTargetAtTime(0, t, 0.3);
    this.src?.stop(t + 1.5);
  }
}
