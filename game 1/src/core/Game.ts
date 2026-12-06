import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { applyJobResult, computePay, formatMoney, grassValue, isLotUnlocked, parTime, pickNextLot, tryBuyUpgrade } from '../economy/Economy';
import { Showroom } from '../hub/Showroom';
import { LOTS, type LotDef, getLot } from '../levels/LotDefinitions';
import { type UpgradeId, computeStats, getMower } from '../mowers/MowerDefinitions';
import { preloadModels } from '../render/models';
import { setMaxAnisotropy } from '../render/textures';
import { type SaveData, hasProgress, loadSave, newSave, writeSave } from '../save/SaveGame';
import { JobSession } from '../session/JobSession';
import { HUD } from '../ui/HUD';
import { TouchControls } from '../ui/TouchControls';
import { UI } from '../ui/UI';
import { h } from '../ui/dom';
import { Input } from './Input';
import { initPhysics } from './Physics';
import { QUALITY_PRESETS, type Settings, isTouchDevice } from './Settings';

type State = 'boot' | 'title' | 'shop' | 'loading' | 'briefing' | 'playing' | 'paused' | 'results';

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly input: Input;
  private readonly audio: AudioManager;
  private readonly ui: UI;
  private readonly hud: HUD;
  private readonly touchControls: TouchControls;
  private readonly showroom = new Showroom();
  private readonly camera = new THREE.PerspectiveCamera(72, 1, 0.06, 1200);
  private readonly touch = isTouchDevice();
  private readonly lockHint: HTMLDivElement;
  private save: SaveData;
  private state: State = 'boot';
  /** Werkstatt-Overlay offen (Spiel läuft weiter, WASD bleibt aktiv). */
  private shopOpen = false;
  /** Werkstatt wurde manuell geschlossen – erst nach Verlassen der Zone wieder automatisch öffnen. */
  private shopDismissed = false;
  private lastLockTry = 0;
  private session: JobSession | null = null;
  private lastLotId: string | null = null;
  private lastTime = performance.now();
  private idleFrame = 0;
  private finishing = false;
  /** Zeitpunkt, zu dem das Pause-Menü geöffnet wurde (gegen doppelte Esc-Auslösung). */
  private pausedAt = 0;

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.save = loadSave() ?? newSave();
    const preset = QUALITY_PRESETS[this.settings.quality];

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !this.touch, powerPreference: 'high-performance' });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatioCap));
    setMaxAnisotropy(Math.min(8, this.renderer.capabilities.getMaxAnisotropy()));

    this.input = new Input(canvas);
    this.audio = new AudioManager(this.settings.volumes);
    document.body.classList.toggle('is-touch', this.touch);

    this.ui = new UI(uiRoot, this.createActions(), this.touch);
    this.ui.onSettingsClosed = () => {
      if (this.state === 'paused' && this.session) this.ui.renderPause(this.session.progress, this.session.canFinish);
    };
    this.hud = new HUD(this.touch);
    this.hud.setFpsVisible(this.settings.showFps);
    this.touchControls = new TouchControls(this.input);
    this.lockHint = h('div', { class: 'lock-hint hidden' }, 'Klicken, um weiterzumähen');
    uiRoot.prepend(this.hud.root, this.touchControls.root, this.lockHint);

    this.input.onPointerLockLost = () => {
      if (this.state === 'playing' && !this.shopOpen) this.pause();
    };
    canvas.addEventListener('click', () => {
      if (this.state === 'playing' && !this.shopOpen && !this.touch) this.input.requestPointerLock();
    });
    // Klick/Tipp neben die Werkstatt schließt sie (Shop-Karte, Touch-Buttons und Dialoge ausgenommen)
    document.addEventListener('pointerdown', (e) => {
      if (this.state !== 'playing' || !this.shopOpen) return;
      const t = e.target as Element | null;
      if (t?.closest('.shop-card, .touch-btn, .modal')) return;
      this.closeShop();
    }, true);
    const unlockAudio = () => this.audio.unlock();
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keydown', unlockAudio);
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyP' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      this.fpsEl.style.display = this.fpsEl.style.display === 'none' ? 'block' : 'none';
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.state === 'playing') this.pause();
        this.audio.suspend();
      } else {
        this.audio.resume();
      }
    });
    this.resize();
  }

  private get settings(): Settings {
    return this.save.settings;
  }

  async start(): Promise<void> {
    this.ui.show('loading');
    this.ui.setLoading('Physik wird geladen …');
    requestAnimationFrame(this.frame);
    await initPhysics();
    this.ui.setLoading('Modelle werden geladen …');
    await preloadModels((done, total) => this.ui.setLoading(`Modelle werden geladen … ${done}/${total}`));
    this.refreshShowroom();
    this.goTitle();
  }

  // ------------------------------------------------------------------ Zustände
  private goTitle(): void {
    this.state = 'title';
    this.disposeSession();
    this.audio.stopAmbience();
    this.hud.show(false);
    this.touchControls.show(false);
    this.lockHint.classList.add('hidden');
    this.ui.renderTitle(hasProgress(this.save), this.save);
    this.ui.show('title');
    this.audio.music.setContext('menu');
    this.updateShowroomOffset();
  }

  /** "Spielen": der nächste Auftrag wird automatisch gewählt. */
  private playNext(): void {
    void this.startJob(pickNextLot(this.save, this.lastLotId).id);
  }

  /** Werkstatt-Anhänger vor Ort öffnen – als Overlay, das Spiel läuft weiter. */
  private openShop(): void {
    if (this.state !== 'playing' || !this.session || this.shopOpen) return;
    this.shopOpen = true;
    this.shopDismissed = false;
    this.input.exitPointerLock(); // Maus frei zum Klicken; Tastatursteuerung bleibt
    this.lockHint.classList.add('hidden');
    this.audio.play('ui.open');
    this.ui.renderShop(this.save);
    this.ui.show('shop');
  }

  private closeShop(auto = false): void {
    if (!this.shopOpen) return;
    this.shopOpen = false;
    this.shopDismissed = !auto;
    this.ui.show('none');
    if (!this.touch) this.input.requestPointerLock();
  }

  private async startJob(lotId: string): Promise<void> {
    const lot = getLot(lotId);
    if (!lot || !isLotUnlocked(lot, this.save)) return;
    this.disposeSession();
    this.lastLotId = lotId;
    this.state = 'loading';
    this.ui.setLoading('Grundstück wird vorbereitet …');
    this.ui.show('loading');
    await nextFrame();
    await nextFrame();
    try {
      const preset = QUALITY_PRESETS[this.settings.quality];
      const mower = getMower(this.save.mowerId);
      const stats = computeStats(mower, this.save.upgrades);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatioCap));
      this.session = new JobSession(
        lot,
        this.renderer,
        this.camera,
        this.input,
        this.audio,
        () => this.settings,
        stats,
        this.save.upgrades,
        preset,
        this.touch,
        {
          toast: (m, k) => this.ui.toast(m, k),
          perfect: () => {
            this.ui.toast('Perfekt gemäht!', 'good');
            window.setTimeout(() => {
              if (this.state === 'playing') this.finishJob();
            }, 1400);
          },
          grassSold: (area, bin) => this.sellGrass(area, bin),
        },
      );
      this.resize();
      this.ui.setLoading('Shader werden vorbereitet …');
      await nextFrame();
      await this.session.warmup();
      this.hud.bind(this.session, this.save.money);
      this.ui.renderBriefing(lot, this.session.lawnArea, parTime(this.session.lawnArea));
      this.state = 'briefing';
      this.ui.show('briefing');
      this.audio.music.setContext('job');
      this.audio.startAmbience();
      this.session.render();
      if (import.meta.env.DEV) {
        console.info(`[Level ${lot.id}] Rasen ${Math.round(this.session.lawnArea)} m², ${this.session.level.grass.bladeCount.toLocaleString()} Halme`);
      }
    } catch (err) {
      console.error(err);
      this.disposeSession();
      this.goTitle();
      this.ui.toast('Das Grundstück konnte nicht geladen werden.', 'warn');
    }
  }

  private beginPlaying(): void {
    if (!this.session) return;
    this.audio.unlock();
    this.input.clearTransient();
    this.state = 'playing';
    this.shopOpen = false;
    this.shopDismissed = false;
    this.ui.show('none');
    this.hud.show(true);
    this.touchControls.show(this.touch);
    this.session.setPaused(false);
    if (!this.touch) this.input.requestPointerLock();
  }

  private pause(): void {
    if (this.state !== 'playing' || !this.session) return;
    this.state = 'paused';
    this.pausedAt = performance.now();
    this.session.setPaused(true);
    this.input.exitPointerLock();
    this.input.resetAll();
    this.touchControls.show(false);
    this.lockHint.classList.add('hidden');
    this.ui.renderPause(this.session.progress, this.session.canFinish);
    this.ui.show('pause');
  }

  private resume(): void {
    if (this.state !== 'paused' || !this.session) return;
    if (this.ui.isSettingsOpen) this.ui.closeSettings();
    this.beginPlaying();
  }

  private finishJob(): void {
    const s = this.session;
    if (!s || this.finishing || !s.canFinish) return;
    this.finishing = true;
    const pay = computePay(s.lot, s.progress, s.elapsed, s.lawnArea);
    const firstClear = !(this.save.lots[s.lot.id]?.completed);
    const lockedBefore = new Set(LOTS.filter((l) => !isLotUnlocked(l, this.save)).map((l) => l.id));
    applyJobResult(this.save, s.lot, pay, s.elapsed, s.mowedArea);
    writeSave(this.save);
    const unlocked: LotDef | null = LOTS.find((l) => lockedBefore.has(l.id) && isLotUnlocked(l, this.save)) ?? null;

    s.setPaused(true);
    this.audio.stopAmbience();
    this.audio.play('job.complete');
    window.setTimeout(() => this.audio.play('job.cash'), 650);
    this.input.exitPointerLock();
    this.input.resetAll();
    this.hud.show(false);
    this.touchControls.show(false);
    this.lockHint.classList.add('hidden');
    this.state = 'results';
    this.ui.renderResults({ lot: s.lot, pay, time: s.elapsed, money: this.save.money, unlocked, firstClear });
    this.ui.show('results');
    this.audio.music.setContext('results');
    this.finishing = false;
  }

  private abortJob(): void {
    this.goTitle();
  }

  private disposeSession(): void {
    if (this.session) {
      this.session.dispose();
      this.session = null;
    }
  }

  // ------------------------------------------------------------------ UI-Aktionen
  private createActions() {
    return {
      play: () => this.playNext(),
      newGame: () => {
        this.save = newSave(this.settings);
        writeSave(this.save);
        this.refreshShowroom();
        this.lastLotId = null;
        this.playNext();
      },
      openSettings: () => this.ui.openSettings(this.settings, this.state === 'paused'),
      buyUpgrade: (id: UpgradeId) => this.buyUpgrade(id),
      beginPlaying: () => this.beginPlaying(),
      resume: () => this.resume(),
      finishJob: () => this.finishJob(),
      abortJob: () => this.abortJob(),
      resultsContinue: () => this.playNext(),
      closeShop: () => this.closeShop(),
      backToTitle: () => this.goTitle(),
      settingsChanged: (s: Settings) => this.applySettings(s),
      resetSave: () => {
        this.save = newSave(this.settings);
        writeSave(this.save);
        this.refreshShowroom();
        this.ui.renderTitle(false, this.save);
      },
      uiSound: (kind: 'click' | 'hover') => {
        if (kind === 'click') this.audio.unlock();
        this.audio.play(kind === 'click' ? 'ui.click' : 'ui.hover');
      },
    };
  }

  /** Grünschnitt verkaufen: Geld sofort aufs Konto, damit es direkt in Upgrades fließen kann. */
  private sellGrass(area: number, bin: { x: number; z: number }): void {
    const value = grassValue(area);
    this.save.money += value;
    this.save.totalEarned += value;
    writeSave(this.save);
    this.audio.play('ui.buy');
    // Tonnenöffnung auf den Bildschirm projizieren; liegt sie hinter der Kamera, Bildmitte nehmen
    const v = new THREE.Vector3(bin.x, 1.2, bin.z).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    const onScreen = v.z < 1 && Math.abs(v.x) <= 1.1 && Math.abs(v.y) <= 1.1;
    const x = onScreen ? r.left + (v.x * 0.5 + 0.5) * r.width : r.left + r.width / 2;
    const y = onScreen ? r.top + (-v.y * 0.5 + 0.5) * r.height : r.top + r.height * 0.55;
    this.hud.flyCoins(x, y, value, this.save.money);
  }

  private buyUpgrade(id: UpgradeId): void {
    const mower = getMower(this.save.mowerId);
    if (tryBuyUpgrade(this.save, mower, id)) {
      writeSave(this.save);
      this.audio.play('ui.buy');
      this.ui.toast(`${mower.upgrades[id].name} verbessert!`, 'good');
      this.refreshShowroom();
      if (this.session) {
        this.session.applyUpgrades(computeStats(mower, this.save.upgrades), this.save.upgrades);
        this.hud.setMoney(this.save.money);
      }
    } else {
      this.audio.play('ui.error');
      this.ui.toast(`Nicht genug Geld (${formatMoney(this.save.money)})`, 'warn');
    }
    this.ui.renderShop(this.save);
  }

  private applySettings(s: Settings): void {
    this.save.settings = s;
    writeSave(this.save);
    this.audio.setVolumes(s.volumes);
    this.hud.setFpsVisible(s.showFps);
    const preset = QUALITY_PRESETS[s.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, preset.pixelRatioCap));
    this.resize();
  }

  private refreshShowroom(): void {
    const mower = getMower(this.save.mowerId);
    this.showroom.setMower(computeStats(mower, this.save.upgrades), this.save.upgrades.catcher);
  }

  private updateShowroomOffset(): void {
    // Auf breiten Bildschirmen steht links das Menü – Mäher nach rechts ins Bild schieben.
    this.showroom.setPanelOffset(window.innerWidth > 820 && window.innerWidth > window.innerHeight ? 0.26 : 0);
    this.showroom.resize(window.innerWidth, window.innerHeight);
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 85 : 72;
    this.camera.updateProjectionMatrix();
    this.updateShowroomOffset();
    this.idleFrame = 0;
  }

  // ------------------------------------------------------------------ Loop
  private readonly fpsEl = (() => {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;top:8px;left:8px;z-index:9999;padding:3px 8px;background:rgba(0,0,0,.6);color:#7CFF7C;font:bold 13px monospace;border-radius:4px;pointer-events:none;display:none';
    el.textContent = 'FPS: –';
    document.body.appendChild(el);
    return el;
  })();
  private fpsFrames = 0;
  private fpsLast = 0;

  private readonly frame = (now: number): void => {
    requestAnimationFrame(this.frame);
    this.fpsFrames++;
    if (now - this.fpsLast >= 500) {
      if (this.fpsEl.style.display !== 'none') this.fpsEl.textContent = `FPS: ${Math.round((this.fpsFrames * 1000) / (now - this.fpsLast))}`;
      this.fpsFrames = 0;
      this.fpsLast = now;
    }
    const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    switch (this.state) {
      case 'boot':
      case 'title':
        this.showroom.update(dt);
        this.renderer.render(this.showroom.scene, this.showroom.camera);
        break;
      case 'playing': {
        const s = this.session;
        if (!s) break;
        if (this.input.consumeAction('pause')) {
          if (this.shopOpen) this.closeShop();
          else {
            this.pause();
            break;
          }
        }
        if (this.input.consumeAction('finish')) {
          if (s.canFinish) {
            this.finishJob();
            break;
          }
          this.ui.toast('Mähe mindestens 90 % der Fläche, um abzuschließen.', 'warn');
        }
        if (this.input.consumeAction('interact') && s.nearWorkshop) {
          if (this.shopOpen) this.closeShop();
          else this.openShop();
        }
        if (!s.nearWorkshop) {
          this.shopDismissed = false;
          if (this.shopOpen) this.closeShop(true);
        } else if (!this.shopOpen && !this.shopDismissed) this.openShop();
        s.update(dt);
        this.hud.update(dt, s);
        this.touchControls.setFinishVisible(s.canFinish);
        this.touchControls.setEngineOn(s.engineOn);
        this.touchControls.setShopVisible(s.nearWorkshop);
        // Keine UI offen → Maus sofort wieder sperren (Browser lehnt ggf. ohne Geste ab; Klick holt es nach)
        if (!this.touch && !this.shopOpen && !this.input.pointerLocked) {
          const now = performance.now();
          if (now - this.lastLockTry > 250) {
            this.lastLockTry = now;
            this.input.requestPointerLock();
          }
        }
        this.lockHint.classList.toggle('hidden', this.touch || this.input.pointerLocked || this.shopOpen);
        s.render();
        break;
      }
      case 'paused':
        // Esc beendet den Pointer-Lock und löst oft zusätzlich ein keydown aus –
        // das darf das gerade geöffnete Menü nicht sofort wieder schließen.
        if (this.input.consumeAction('pause') && !this.ui.isSettingsOpen && performance.now() - this.pausedAt > 1100) this.resume();
        this.renderIdle();
        break;
      case 'briefing':
      case 'results':
        this.renderIdle();
        break;
      case 'loading':
        break;
    }
  };

  /** In Menüs über der Spielszene nur selten neu zeichnen. */
  private renderIdle(): void {
    if (this.idleFrame++ % 20 === 0) this.session?.render();
  }
}
