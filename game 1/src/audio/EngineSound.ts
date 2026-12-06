import { noiseSource } from './noise';

/**
 * Schnittstelle für Motorklang. Der prozedurale Motor kann jederzeit durch
 * SampleEngine (Datei-Loops, siehe soundConfig.ts) ersetzt werden.
 */
export interface EngineSound {
  readonly running: boolean;
  start(): void;
  stop(): void;
  /** rpm 0..1, load 0..1 (Motorlast durch hohes Gras), cutting 0..1 (Schnittintensität). */
  setState(rpm: number, load: number, cutting: number): void;
  dispose(): void;
}

export class ProceduralEngine implements EngineSound {
  running = false;
  private nodes: AudioNode[] = [];
  private sources: AudioScheduledSourceNode[] = [];
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private out: GainNode | null = null;
  private noiseGain: GainNode | null = null;
  private cutGain: GainNode | null = null;
  private cutFilter: BiquadFilterNode | null = null;

  constructor(private readonly ctx: AudioContext, private readonly dest: AudioNode) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    const ctx = this.ctx;
    const t = ctx.currentTime;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(0.55, t + 0.35);
    out.connect(this.dest);
    this.out = out;

    // Grundton: Sägezahn + Sub-Rechteck → Verzerrung → Tiefpass → "Tuckern" (AM)
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(18, t);
    osc1.frequency.exponentialRampToValueAtTime(48, t + 0.7);
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(9, t);
    osc2.frequency.exponentialRampToValueAtTime(24, t + 0.7);
    const g2 = ctx.createGain();
    g2.gain.value = 0.45;
    const mix = ctx.createGain();
    mix.gain.value = 0.6;
    osc1.connect(mix);
    osc2.connect(g2).connect(mix);

    const shaper = ctx.createWaveShaper();
    shaper.curve = softClipCurve(2.5);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    filter.Q.value = 1.2;
    const am = ctx.createGain();
    am.gain.value = 0.75;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 24;
    const lfoDepth = ctx.createGain();
    lfoDepth.gain.value = 0.25;
    lfo.connect(lfoDepth).connect(am.gain);
    mix.connect(shaper).connect(filter).connect(am).connect(out);

    // Mechanisches Rauschen / Luftstrom des Messers
    const noise = noiseSource(ctx);
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 1100;
    nf.Q.value = 0.6;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.08;
    noise.connect(nf).connect(noiseGain).connect(out);

    // Schnittgeräusch (Gras)
    const cutNoise = noiseSource(ctx);
    const cutFilter = ctx.createBiquadFilter();
    cutFilter.type = 'bandpass';
    cutFilter.frequency.value = 2600;
    cutFilter.Q.value = 0.9;
    const cutGain = ctx.createGain();
    cutGain.gain.value = 0;
    cutNoise.connect(cutFilter).connect(cutGain).connect(this.dest);

    for (const s of [osc1, osc2, lfo, noise, cutNoise]) s.start(t);
    this.sources = [osc1, osc2, lfo, noise, cutNoise];
    this.nodes = [g2, mix, shaper, filter, am, lfoDepth, nf, noiseGain, cutFilter, cutGain, out];
    this.osc1 = osc1;
    this.osc2 = osc2;
    this.lfo = lfo;
    this.filter = filter;
    this.noiseGain = noiseGain;
    this.cutGain = cutGain;
    this.cutFilter = cutFilter;
  }

  setState(rpm: number, load: number, cutting: number): void {
    if (!this.running || !this.osc1 || !this.osc2 || !this.lfo || !this.filter) return;
    const t = this.ctx.currentTime;
    // Leerlauf ~44 Hz, Volllast leicht gedrückt
    const f = (44 + rpm * 16) * (1 - load * 0.14);
    this.osc1.frequency.setTargetAtTime(f, t, 0.12);
    this.osc2.frequency.setTargetAtTime(f / 2, t, 0.12);
    this.lfo.frequency.setTargetAtTime(f / 2, t, 0.12);
    this.filter.frequency.setTargetAtTime(500 + rpm * 500 + load * 900, t, 0.15);
    this.noiseGain!.gain.setTargetAtTime(0.06 + rpm * 0.05 + load * 0.08, t, 0.2);
    this.cutGain!.gain.setTargetAtTime(cutting * 0.22, t, 0.08);
    this.cutFilter!.frequency.setTargetAtTime(2200 + cutting * 1400, t, 0.1);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    const t = this.ctx.currentTime;
    this.osc1?.frequency.setTargetAtTime(14, t, 0.35);
    this.osc2?.frequency.setTargetAtTime(7, t, 0.35);
    this.lfo?.frequency.setTargetAtTime(7, t, 0.35);
    this.cutGain?.gain.setTargetAtTime(0, t, 0.05);
    this.out?.gain.setTargetAtTime(0, t + 0.1, 0.35);
    const sources = this.sources;
    const nodes = this.nodes;
    for (const s of sources) s.stop(t + 1.8);
    window.setTimeout(() => {
      for (const n of nodes) n.disconnect();
    }, 2000);
    this.sources = [];
    this.nodes = [];
  }

  dispose(): void {
    if (this.running) this.stop();
  }
}

/** Motor aus Datei-Loops: Tonhöhe über playbackRate. */
export class SampleEngine implements EngineSound {
  running = false;
  private src: AudioBufferSourceNode | null = null;
  private cutSrc: AudioBufferSourceNode | null = null;
  private out: GainNode | null = null;
  private cutGain: GainNode | null = null;

  constructor(
    private readonly ctx: AudioContext,
    private readonly dest: AudioNode,
    private readonly loop: AudioBuffer,
    private readonly cutLoop: AudioBuffer | null,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    const t = this.ctx.currentTime;
    this.out = this.ctx.createGain();
    this.out.gain.setValueAtTime(0, t);
    this.out.gain.linearRampToValueAtTime(1, t + 0.4);
    this.out.connect(this.dest);
    this.src = this.ctx.createBufferSource();
    this.src.buffer = this.loop;
    this.src.loop = true;
    this.src.playbackRate.setValueAtTime(0.5, t);
    this.src.playbackRate.linearRampToValueAtTime(0.9, t + 0.7);
    this.src.connect(this.out);
    this.src.start(t);
    if (this.cutLoop) {
      this.cutGain = this.ctx.createGain();
      this.cutGain.gain.value = 0;
      this.cutSrc = this.ctx.createBufferSource();
      this.cutSrc.buffer = this.cutLoop;
      this.cutSrc.loop = true;
      this.cutSrc.connect(this.cutGain).connect(this.dest);
      this.cutSrc.start(t);
    }
  }

  setState(rpm: number, load: number, cutting: number): void {
    if (!this.running || !this.src) return;
    const t = this.ctx.currentTime;
    this.src.playbackRate.setTargetAtTime((0.85 + rpm * 0.25) * (1 - load * 0.12), t, 0.12);
    this.cutGain?.gain.setTargetAtTime(cutting, t, 0.08);
  }

  stop(): void {
    if (!this.running) return;
    this.running = false;
    const t = this.ctx.currentTime;
    this.src?.playbackRate.setTargetAtTime(0.3, t, 0.4);
    this.out?.gain.setTargetAtTime(0, t + 0.1, 0.35);
    this.cutGain?.gain.setTargetAtTime(0, t, 0.05);
    this.src?.stop(t + 1.8);
    this.cutSrc?.stop(t + 1.8);
  }

  dispose(): void {
    if (this.running) this.stop();
  }
}

function softClipCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
  }
  return curve;
}
