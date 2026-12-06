import type { SfxId } from './AudioManager';
import { noiseSource } from './noise';

type Ctx = AudioContext;

function tone(ctx: Ctx, out: AudioNode, freq: number, start: number, dur: number, type: OscillatorType, vol: number, endFreq?: number): void {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, start + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(vol, start + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0008, start + dur);
  o.connect(g).connect(out);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noiseBurst(
  ctx: Ctx,
  out: AudioNode,
  start: number,
  dur: number,
  vol: number,
  filterType: BiquadFilterType,
  f0: number,
  f1 = f0,
  q = 1,
): void {
  const src = noiseSource(ctx, false);
  const f = ctx.createBiquadFilter();
  f.type = filterType;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, start);
  f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), start + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(vol, start + Math.min(0.03, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0008, start + dur);
  src.connect(f).connect(g).connect(out);
  src.start(start, Math.random());
  src.stop(start + dur + 0.05);
}

/** Prozedurale Ersatzklänge für alle SFX-IDs. */
export function playProceduralSfx(ctx: Ctx, out: AudioNode, id: SfxId, volume: number): void {
  const v = ctx.createGain();
  v.gain.value = volume;
  v.connect(out);
  const t = ctx.currentTime + 0.005;
  switch (id) {
    case 'ui.hover':
      tone(ctx, v, 1800, t, 0.03, 'sine', 0.05);
      break;
    case 'ui.click':
      tone(ctx, v, 1250, t, 0.06, 'triangle', 0.16, 900);
      break;
    case 'ui.open':
      tone(ctx, v, 600, t, 0.09, 'sine', 0.12, 900);
      break;
    case 'ui.error':
      tone(ctx, v, 180, t, 0.16, 'square', 0.08, 140);
      tone(ctx, v, 150, t + 0.12, 0.2, 'square', 0.08, 110);
      break;
    case 'ui.buy':
    case 'job.cash': {
      // Münzklimpern + Kassen-Glocke
      for (let i = 0; i < 4; i++) tone(ctx, v, 2400 + Math.random() * 1600, t + i * 0.05, 0.12, 'sine', 0.1);
      tone(ctx, v, 1568, t + 0.18, 0.5, 'sine', 0.14);
      tone(ctx, v, 2093, t + 0.18, 0.6, 'sine', 0.1);
      break;
    }
    case 'job.complete': {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => tone(ctx, v, f, t + i * 0.11, 0.45, 'triangle', 0.16));
      tone(ctx, v, 1318.5, t + 0.48, 0.8, 'sine', 0.1);
      break;
    }
    case 'mower.start':
      // Seilzug: schnelles Ratschen + Rauschen
      noiseBurst(ctx, v, t, 0.32, 0.35, 'bandpass', 2400, 600, 1.4);
      for (let i = 0; i < 6; i++) tone(ctx, v, 90 + i * 12, t + i * 0.045, 0.04, 'square', 0.08);
      break;
    case 'mower.stop':
      noiseBurst(ctx, v, t, 0.25, 0.1, 'lowpass', 900, 200);
      break;
    case 'mower.bump':
      tone(ctx, v, 110, t, 0.12, 'sine', 0.35, 60);
      noiseBurst(ctx, v, t, 0.08, 0.15, 'lowpass', 1200, 300);
      break;
    case 'catcher.empty':
      // Rascheln beim Ausleeren
      noiseBurst(ctx, v, t, 0.5, 0.25, 'bandpass', 1800, 900, 0.7);
      noiseBurst(ctx, v, t + 0.25, 0.6, 0.2, 'bandpass', 1400, 600, 0.7);
      tone(ctx, v, 90, t + 0.6, 0.2, 'sine', 0.25, 50);
      break;
    case 'catcher.full':
      tone(ctx, v, 880, t, 0.12, 'square', 0.06);
      tone(ctx, v, 660, t + 0.15, 0.18, 'square', 0.06);
      break;
  }
  window.setTimeout(() => v.disconnect(), 2000);
}
