import * as THREE from 'three';
import type { AudioManager } from '../audio/AudioManager';
import type { EngineSound } from '../audio/EngineSound';
import type { Input } from '../core/Input';
import type { QualityPreset, Settings } from '../core/Settings';
import { MIN_PROGRESS, PERFECT_PROGRESS } from '../economy/Economy';
import { type BuiltLevel, buildLevel } from '../levels/LevelBuilder';
import type { LotDef } from '../levels/LotDefinitions';
import type { BinSpot } from '../levels/props';
import type { MowerStats, UpgradeLevels } from '../mowers/MowerDefinitions';
import { PlayerController } from '../player/PlayerController';
import { type BakedShadowUniforms, applyBakedShadow, bakeShadow, createBakedShadowUniforms } from '../render/BakedShadow';
import { ClippingFX } from '../render/ClippingFX';
import { Environment } from '../render/Environment';

export type ToastKind = 'info' | 'warn' | 'good';

export interface SessionEvents {
  toast(message: string, kind?: ToastKind): void;
  perfect(): void;
  /** Grünschnitt am Container verkauft. */
  grassSold(area: number, bin: BinSpot): void;
}

const EMPTY_TIME = 1.1;
const BIN_RADIUS = 2.0;

export class JobSession {
  readonly scene = new THREE.Scene();
  readonly level: BuiltLevel;
  player: PlayerController;
  private readonly env: Environment;
  private readonly clippings: ClippingFX;
  private readonly catcherPos = new THREE.Vector3();
  private readonly shadowUniforms: BakedShadowUniforms = createBakedShadowUniforms();
  private readonly shadowMaterials: THREE.Material[];
  private shadowTarget: THREE.WebGLRenderTarget | null = null;
  private readonly blobPos = new THREE.Vector3();
  private blobStrength = 0.55;

  engineOn = false;
  catcher = 0;
  capacity: number;
  elapsed = 0;
  timerRunning = false;
  load = 0;
  cutting = 0;
  rpm = 0;
  emptying = 0;
  nearBin: BinSpot | null = null;
  nearWorkshop = false;
  private engine: EngineSound | null = null;
  private readonly prevDeck = new THREE.Vector3();
  private readonly deck = new THREE.Vector3();
  private readonly fwd = new THREE.Vector3();
  private time = 0;
  private fullWarned = false;
  private perfectFired = false;
  private finishHinted = false;
  private paused = false;

  constructor(
    readonly lot: LotDef,
    private readonly renderer: THREE.WebGLRenderer,
    readonly camera: THREE.PerspectiveCamera,
    private readonly input: Input,
    private readonly audio: AudioManager,
    private readonly settings: () => Settings,
    public stats: MowerStats,
    upgrades: UpgradeLevels,
    preset: QualityPreset,
    private readonly touch: boolean,
    private readonly events: SessionEvents,
  ) {
    this.capacity = stats.catcherCapacity;
    this.env = new Environment(this.scene, renderer, preset, lot.sun);
    this.level = buildLevel(lot, preset, this.env.sunDirection);
    this.env.fitShadow(this.level.lotBounds);
    // Statische Objekte: Bodenschatten werden einmal vorberechnet
    if (preset.shadows) {
      this.shadowTarget = bakeShadow(renderer, this.level.group, this.env.sunDirection, this.level.lotBounds, {
        texelSize: preset.shadowTexelSize,
        shadowMapSize: preset.shadowMapSize,
      }, this.shadowUniforms);
    }
    this.shadowMaterials = applyBakedShadow(this.level.group, this.shadowUniforms);
    // Echtzeit-Schatten nur noch für Bewegliches (Mäher, Spieler, auf Hoch auch Gras)
    const realtime = preset.realtimeShadows !== 'off';
    this.env.sun.castShadow = realtime;
    this.env.sun.shadow.mapSize.set(preset.realtimeShadowMapSize, preset.realtimeShadowMapSize);
    const grassCasts = preset.realtimeShadows === 'full';
    const grassGroup = this.level.grass.group;
    this.level.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = false;
    });
    if (grassCasts) grassGroup.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    this.blobStrength = preset.realtimeShadows === 'off' ? 0.55 : preset.realtimeShadows === 'dynamic' ? 0.25 : 0;
    this.scene.add(this.level.group);
    this.clippings = new ClippingFX(this.scene);

    this.player = new PlayerController(this.level.physics, camera, stats, upgrades.catcher, lot.spawn);
    this.scene.add(this.player.rig);
    this.player.deckPosition(this.prevDeck);
    this.player.head.rotation.x = this.player.pitch;
    this.scene.updateMatrixWorld(true);
    this.updateBlobShadow();
  }

  /** Shader vorkompilieren, damit der erste Frame nicht ruckelt. */
  async warmup(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  get progress(): number {
    return this.level.mowMap.progress;
  }

  get canFinish(): boolean {
    return this.progress >= MIN_PROGRESS;
  }

  get lawnArea(): number {
    return this.level.mowMap.lawnArea;
  }

  get mowedArea(): number {
    return this.level.mowMap.mowedTexels * this.level.mowMap.texelArea;
  }

  get catcherRatio(): number {
    return this.catcher / this.capacity;
  }

  get catcherFull(): boolean {
    return this.catcher >= this.capacity - 1e-3;
  }

  toggleEngine(): void {
    this.engineOn = !this.engineOn;
    this.player.mower.setEngine(this.engineOn);
    if (this.engineOn) {
      this.timerRunning = true;
      this.audio.play('mower.start');
      this.engine ??= this.audio.createEngine();
      this.engine?.start();
    } else {
      this.audio.play('mower.stop');
      this.engine?.stop();
    }
  }

  /** Upgrades vor Ort: Mäher mit neuen Werten neu aufbauen, Position bleibt. */
  applyUpgrades(stats: MowerStats, upgrades: UpgradeLevels): void {
    const old = this.player;
    const pitch = old.pitch;
    const spawn = { x: old.rig.position.x, z: old.rig.position.z, yaw: old.yaw };
    this.scene.remove(old.rig);
    old.dispose();
    this.stats = stats;
    this.capacity = stats.catcherCapacity;
    this.catcher = Math.min(this.catcher, this.capacity);
    this.fullWarned = this.catcherFull;
    this.player = new PlayerController(this.level.physics, this.camera, stats, upgrades.catcher, spawn);
    this.player.pitch = pitch;
    this.player.head.rotation.x = pitch;
    this.player.mower.setEngine(this.engineOn);
    this.player.mower.setFill(this.catcherRatio);
    this.scene.add(this.player.rig);
    this.player.deckPosition(this.prevDeck);
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.engine?.stop();
    } else if (this.engineOn) {
      this.engine?.start();
    }
  }

  update(dt: number): void {
    this.time += dt;
    if (this.input.consumeAction('engine')) this.toggleEngine();

    const st = this.stats;
    const baseLimit = this.engineOn ? st.speed * (1 - this.load * st.loadPenalty) : st.speed * 0.55;
    const speedLimit = this.input.sprint ? baseLimit * 2 : baseLimit;
    this.player.update(dt, this.input, this.settings(), speedLimit, this.touch);
    if (this.player.bumped) this.audio.play('mower.bump', { volume: 0.7 });

    // Mähen
    this.player.deckPosition(this.deck);
    this.player.forward(this.fwd);
    let cut = 0;
    const r = this.player.cutRadius;
    if (this.engineOn && !this.catcherFull) {
      cut = this.level.mowMap.mowSweep(this.prevDeck.x, this.prevDeck.z, this.deck.x, this.deck.z, r, this.fwd.x, this.fwd.z);
      this.catcher = Math.min(this.capacity, this.catcher + cut);
      if (this.catcherFull && !this.fullWarned) {
        this.fullWarned = true;
        this.audio.play('catcher.full');
        this.events.toast('Fangkorb voll! Leere ihn am Grünschnitt-Container.', 'warn');
      }
    }
    const dist = this.prevDeck.distanceTo(this.deck);
    this.prevDeck.copy(this.deck);

    const swept = Math.max(1e-4, 2 * r * dist);
    const instLoad = this.engineOn ? Math.min(1, cut / swept) : 0;
    this.load += (instLoad - this.load) * Math.min(1, dt * 4);
    const instCut = Math.min(1, cut / Math.max(1e-4, dt) / (2 * r * st.speed * 0.8));
    this.cutting += (instCut - this.cutting) * Math.min(1, dt * 10);

    // Motor
    const moving = Math.min(1, Math.abs(this.player.groundSpeed) / st.speed);
    const rpmTarget = this.engineOn ? 0.55 + moving * 0.35 + (this.catcherFull ? 0.1 : 0) - this.load * 0.25 : 0;
    this.rpm += (rpmTarget - this.rpm) * Math.min(1, dt * 3);
    this.engine?.setState(this.rpm, this.load, this.cutting);
    this.player.mower.setFill(this.catcherRatio);
    this.player.mower.update(dt, this.player.groundSpeed, this.rpm);
    this.player.applyEngineShake(this.time, this.engineOn ? 0.0007 + this.load * 0.0012 : 0);

    // Container
    this.updateBins(dt);

    if (this.timerRunning) this.elapsed += dt;

    if (!this.finishHinted && this.canFinish) {
      this.finishHinted = true;
      this.events.toast('Genug gemäht! Du kannst den Auftrag jetzt abschließen.', 'good');
      this.audio.play('ui.open');
    }
    if (!this.perfectFired && this.progress >= PERFECT_PROGRESS) {
      this.perfectFired = true;
      this.events.perfect();
    }

    this.level.mowMap.flush();
    this.updateBlobShadow();
    this.level.grass.update(this.camera, this.time);
    this.level.update(dt);
    this.env.update(this.time);
  }

  private updateBins(dt: number): void {
    const p = this.player.rig.position;
    const d = this.deck;
    let near: BinSpot | null = null;
    for (const b of this.level.bins) {
      const dp = Math.hypot(b.x - p.x, b.z - p.z);
      const dd = Math.hypot(b.x - d.x, b.z - d.z);
      if (Math.min(dp, dd) < BIN_RADIUS) near = b;
      const mat = b.ring.material as THREE.MeshBasicMaterial;
      const urgent = this.catcherRatio > 0.75;
      mat.opacity = urgent ? 0.45 + Math.sin(this.time * 5) * 0.3 : 0.35;
      b.ring.scale.setScalar(urgent ? 1 + Math.sin(this.time * 5) * 0.04 : 1);
    }
    this.nearBin = near;
    this.nearWorkshop = false;
    for (const w of this.level.workshops) {
      const dp = Math.hypot(w.x - p.x, w.z - p.z);
      const dd = Math.hypot(w.x - d.x, w.z - d.z);
      if (Math.min(dp, dd) < 2.3) this.nearWorkshop = true;
      (w.ring.material as THREE.MeshBasicMaterial).opacity = this.nearWorkshop ? 0.7 : 0.35 + Math.sin(this.time * 2) * 0.1;
    }
    if (near && this.catcher > 0.5) {
      this.emptying += dt / EMPTY_TIME;
      // Fangkorb sitzt zwischen Spieler und Deck, knapp über dem Boden
      this.catcherPos.lerpVectors(p, d, 0.4).setY(0.45);
      this.clippings.stream(dt, this.catcherPos, near.x, near.z, this.catcherRatio);
      if (this.emptying >= 1) {
        const sold = this.catcher;
        this.emptying = 0;
        this.catcher = 0;
        this.fullWarned = false;
        this.audio.play('catcher.empty');
        this.clippings.burst(near.x, near.z);
        this.events.grassSold(sold, near);
      }
    } else {
      this.emptying = Math.max(0, this.emptying - dt * 2);
    }
    this.clippings.update(dt);
  }

  /** Weicher Schattenkreis unter dem Mäher (wirkt auf Gras und Boden). */
  private updateBlobShadow(): void {
    this.player.mower.root.getWorldPosition(this.blobPos);
    this.shadowUniforms.uBlob.value.set(this.blobPos.x, this.blobPos.z, this.stats.cutWidth * 0.5 + 0.22, this.blobStrength);
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.engine?.dispose();
    this.engine = null;
    this.clippings.dispose();
    this.player.dispose();
    this.level.dispose();
    for (const m of this.shadowMaterials) m.dispose();
    this.shadowTarget?.dispose();
    this.env.dispose();
    this.scene.clear();
  }
}
