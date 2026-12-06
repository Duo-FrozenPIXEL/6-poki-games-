import { MUSIC_TRACKS } from '../audio/soundConfig';
import { QUALITY_PRESETS, type QualityLevel, type Settings } from '../core/Settings';
import {
  type PayBreakdown,
  formatMoney,
  formatTime,
  maxPay,
  upgradePrice,
} from '../economy/Economy';
import type { LotDef } from '../levels/LotDefinitions';
import { MOWERS, type MowerDef, UPGRADE_ORDER, type UpgradeId, computeStats, maxLevel } from '../mowers/MowerDefinitions';
import type { SaveData } from '../save/SaveGame';
import { COIN, LOGO_FOX, LOT_ART, STAMP_DONE, UPGRADE_ICONS, applyCssAssetVars } from './assets';
import { ICONS, clear, h, icon } from './dom';

export type ScreenName = 'loading' | 'title' | 'shop' | 'briefing' | 'pause' | 'results' | 'none';

export interface UIActions {
  play(): void;
  newGame(): void;
  openSettings(): void;
  buyUpgrade(id: UpgradeId): void;
  beginPlaying(): void;
  resume(): void;
  finishJob(): void;
  abortJob(): void;
  resultsContinue(): void;
  closeShop(): void;
  backToTitle(): void;
  settingsChanged(s: Settings): void;
  resetSave(): void;
  uiSound(kind: 'click' | 'hover'): void;
}

export interface ResultInfo {
  lot: LotDef;
  pay: PayBreakdown;
  time: number;
  money: number;
  unlocked: LotDef | null;
  firstClear: boolean;
}

/** Alle Menüs und Overlays (HTML/CSS über dem Canvas). */
export class UI {
  readonly root: HTMLElement;
  private readonly screens: Record<Exclude<ScreenName, 'none'>, HTMLElement>;
  private readonly toasts: HTMLDivElement;
  private readonly settingsModal: HTMLDivElement;
  private readonly shopCard: HTMLDivElement;
  private readonly loadingText: HTMLDivElement;
  private readonly titleButtons: HTMLDivElement;
  private readonly briefingCard: HTMLDivElement;
  private readonly pauseCard: HTMLDivElement;
  private readonly resultsCard: HTMLDivElement;
  private current: ScreenName = 'none';
  private settingsOpen = false;

  constructor(root: HTMLElement, private readonly actions: UIActions, private readonly touch: boolean) {
    this.root = root;
    applyCssAssetVars();

    // Laden
    this.loadingText = h('div', { class: 'loading-text' }, 'Lade …');
    const loading = h(
      'div',
      { class: 'screen loading-screen' },
      h('div', { class: 'loading-badge' }, h('img', { class: 'loading-fox', src: LOGO_FOX, alt: '' }), h('div', { class: 'spinner' })),
      this.loadingText,
    );

    // Titel
    this.titleButtons = h('div', { class: 'title-buttons' });
    const title = h(
      'div',
      { class: 'screen title-screen' },
      h(
        'div',
        { class: 'title-card' },
        h(
          'div',
          { class: 'logo' },
          h('img', { class: 'logo-fox', src: LOGO_FOX, alt: '' }),
          h('div', null, h('div', { class: 'logo-mark' }, 'RASEN', h('span', null, 'FUCHS')), h('div', { class: 'logo-sub' }, 'Lawnmower Simulator')),
        ),
        this.titleButtons,
        h('div', { class: 'title-foot' }, 'Prototyp v0.1 · Ego-Perspektive · Desktop & Mobile'),
      ),
    );

    // Werkstatt (vor Ort am Anhänger)
    this.shopCard = h('div', { class: 'card shop-card' });
    const shop = h('div', { class: 'screen shop-screen' }, this.shopCard);

    this.briefingCard = h('div', { class: 'card briefing-card' });
    const briefing = h('div', { class: 'screen briefing-screen' }, this.briefingCard);
    this.pauseCard = h('div', { class: 'card pause-card' });
    const pause = h('div', { class: 'screen pause-screen' }, this.pauseCard);
    this.resultsCard = h('div', { class: 'card results-card' });
    const results = h('div', { class: 'screen results-screen' }, this.resultsCard);

    this.toasts = h('div', { class: 'toasts' });
    this.settingsModal = h('div', { class: 'modal hidden' });
    const rotate = h('div', { class: 'rotate-hint' }, h('div', { class: 'rotate-icon' }), 'Bitte das Gerät ins Querformat drehen');

    this.screens = { loading, title, shop, briefing, pause, results };
    for (const s of Object.values(this.screens)) {
      s.classList.add('hidden');
      root.append(s);
    }
    root.append(this.toasts, this.settingsModal, rotate);

    // Hover-Sound für alle Buttons
    root.addEventListener('pointerenter', (e) => {
      const t = e.target as HTMLElement;
      if (!this.touch && t instanceof HTMLButtonElement && !t.disabled) actions.uiSound('hover');
    }, true);
  }

  private click(fn: () => void): void {
    this.actions.uiSound('click');
    fn();
  }

  get screen(): ScreenName {
    return this.current;
  }

  get isSettingsOpen(): boolean {
    return this.settingsOpen;
  }

  show(name: ScreenName): void {
    this.current = name;
    for (const [k, el] of Object.entries(this.screens)) el.classList.toggle('hidden', k !== name);
    document.body.dataset.screen = name;
  }

  setLoading(text: string): void {
    this.loadingText.textContent = text;
  }

  // ---------------------------------------------------------------- Titel
  renderTitle(hasSave: boolean, save: SaveData): void {
    clear(this.titleButtons);
    if (hasSave) {
      const jobs = Object.values(save.lots).reduce((a, r) => a + r.completed, 0);
      this.titleButtons.append(h('div', { class: 'title-stats' }, 'Kontostand ', h('b', null, formatMoney(save.money)), ` · ${jobs} Aufträge erledigt`));
    }
    this.titleButtons.append(
      h('button', { class: 'btn primary big', onclick: () => this.click(this.actions.play) }, 'Spielen'),
    );
    if (hasSave) {
      this.titleButtons.append(
        h('button', {
          class: 'btn',
          onclick: () => {
            this.actions.uiSound('click');
            if (confirm('Neues Spiel starten? Dein bisheriger Fortschritt wird gelöscht.')) this.actions.newGame();
          },
        }, 'Neues Spiel'),
      );
    }
    this.titleButtons.append(h('button', { class: 'btn', onclick: () => this.click(this.actions.openSettings) }, 'Einstellungen'));
    if (this.touch && document.fullscreenEnabled) {
      this.titleButtons.append(
        h('button', {
          class: 'btn ghost',
          onclick: () => {
            this.actions.uiSound('click');
            void document.documentElement.requestFullscreen?.().catch(() => undefined);
          },
        }, icon(ICONS.fullscreen), 'Vollbild'),
      );
    }
  }

  // ---------------------------------------------------------------- Werkstatt
  renderShop(save: SaveData): void {
    const mower = MOWERS.find((m) => m.id === save.mowerId) ?? MOWERS[0];
    const stats = computeStats(mower, save.upgrades);
    clear(this.shopCard);
    this.shopCard.append(
      h(
        'div',
        { class: 'shop-top' },
        h('div', null, h('div', { class: 'eyebrow' }, 'Werkstatt-Anhänger'), h('h2', null, mower.name)),
        h('div', { class: 'money-pill' }, h('img', { class: 'coin-icon', src: COIN, alt: '' }), formatMoney(save.money)),
      ),
      h(
        'div',
        { class: 'stat-grid' },
        stat('Schnittbreite', `${Math.round(stats.cutWidth * 100)} cm`),
        stat('Tempo', `${stats.speed.toFixed(1)} m/s`),
        stat('Motorkraft', `${Math.round((1 - stats.loadPenalty) * 100)} %`),
        stat('Fangkorb', `${stats.catcherCapacity} m²`),
      ),
    );
    for (const id of UPGRADE_ORDER) this.shopCard.append(this.upgradeRow(mower, id, save));
    this.shopCard.append(
      h('p', { class: 'muted', style: 'margin:4px 0 0;font-size:13px' }, 'Upgrades wirken sofort – direkt hier auf dem Grundstück.'),
      h('button', { class: 'btn primary big', onclick: () => this.click(this.actions.closeShop) }, 'Weiter mähen'),
    );
  }

  private upgradeRow(mower: MowerDef, id: UpgradeId, save: SaveData): HTMLElement {
    const def = mower.upgrades[id];
    const lvl = save.upgrades[id];
    const max = maxLevel(def);
    const price = upgradePrice(mower, id, lvl);
    const pips = h('div', { class: 'pips' });
    for (let i = 0; i < max; i++) pips.append(h('span', { class: i < lvl ? 'on' : '' }));
    const affordable = price !== null && save.money >= price;
    return h(
      'div',
      { class: 'upgrade-row' },
      h('img', { class: 'upgrade-icon', src: UPGRADE_ICONS[id], alt: '' }),
      h(
        'div',
        { class: 'upgrade-info' },
        h('div', { class: 'upgrade-name' }, def.name, pips),
        h('div', { class: 'upgrade-desc' }, def.description),
        h(
          'div',
          { class: 'upgrade-values' },
          def.format(def.values[lvl]),
          price !== null ? h('span', { class: 'arrow' }, ' → ') : null,
          price !== null ? h('b', null, def.format(def.values[lvl + 1])) : h('span', { class: 'maxed' }, ' · Maximal'),
        ),
      ),
      price !== null
        ? h('button', { class: `btn buy ${affordable ? 'primary' : ''}`, disabled: !affordable, onclick: () => this.actions.buyUpgrade(id) }, formatMoney(price))
        : h('div', { class: 'buy-done' }, icon(ICONS.check)),
    );
  }

  // ---------------------------------------------------------------- Briefing
  renderBriefing(lot: LotDef, lawnArea: number, par: number): void {
    clear(this.briefingCard);
    const controls = this.touch
      ? h(
          'div',
          { class: 'controls-grid' },
          h('div', null, h('b', null, 'Linker Daumen'), 'Joystick – schieben & lenken'),
          h('div', null, h('b', null, 'Rechter Daumen'), 'Wischen – drehen & schauen'),
          h('div', null, h('b', null, 'Motor'), 'Mäher starten/stoppen'),
          h('div', null, h('b', null, 'Sprint'), 'gedrückt halten – doppelt so schnell'),
          h('div', null, h('b', null, 'Fertig'), 'erscheint ab 90 %'),
        )
      : h(
          'div',
          { class: 'controls-grid' },
          h('div', null, h('kbd', null, 'W A S D'), 'schieben & seitlich'),
          h('div', null, h('kbd', null, 'Shift'), 'sprinten (halten)'),
          h('div', null, h('kbd', null, 'Maus'), 'drehen & schauen'),
          h('div', null, h('kbd', null, 'E'), 'Motor an/aus'),
          h('div', null, h('kbd', null, 'F'), 'Werkstatt am Anhänger'),
          h('div', null, h('kbd', null, 'Enter'), 'abschließen (ab 90 %)'),
          h('div', null, h('kbd', null, 'Esc'), 'Pause'),
        );
    const art = LOT_ART[lot.id];
    this.briefingCard.append(
      h(
        'div',
        { class: 'job-sheet-head' },
        art ? h('img', { class: 'job-postcard', src: art.postcard, alt: '' }) : h('div', { class: 'job-postcard placeholder' }),
        h('div', { class: 'job-sheet-tag' }, 'Auftrag'),
      ),
      h(
        'div',
        { class: 'job-client-row' },
        art ? h('img', { class: 'client-portrait', src: art.portrait, alt: lot.client }) : h('div', { class: 'client-portrait placeholder' }),
        h('div', null, h('div', { class: 'eyebrow' }, `Neuer Auftrag · ${lot.client}`), h('h2', null, lot.name)),
      ),
      h('p', { class: 'muted' }, lot.description),
      h(
        'div',
        { class: 'facts' },
        fact('Rasenfläche', `${Math.round(lawnArea)} m²`),
        fact('Lohn', `bis ${formatMoney(maxPay(lot))}`),
        fact('Richtzeit', formatTime(par)),
      ),
      h('p', { class: 'tip' }, 'Tipp: Fahre in geraden, leicht überlappenden Bahnen – so entsteht das typische Streifenmuster. Leere den Fangkorb am gelb markierten Container – jede Ladung Grünschnitt bringt Geld. Am blau markierten Werkstatt-Anhänger rüstest du deinen Mäher auf.'),
      controls,
      h('button', { class: 'btn primary big', onclick: () => this.click(this.actions.beginPlaying) }, this.touch ? 'Los geht’s' : 'Klicken zum Starten'),
    );
  }

  // ---------------------------------------------------------------- Pause
  renderPause(progress: number, canFinish: boolean): void {
    clear(this.pauseCard);
    this.pauseCard.append(
      h('h2', null, 'Pause'),
      h('p', { class: 'muted' }, `${Math.floor(progress * 1000) / 10} % gemäht`),
      h('button', { class: 'btn primary big', onclick: () => this.click(this.actions.resume) }, 'Weiter mähen'),
      canFinish ? h('button', { class: 'btn', onclick: () => this.click(this.actions.finishJob) }, icon(ICONS.flag), 'Auftrag abschließen') : '',
      h('button', { class: 'btn', onclick: () => this.click(this.actions.openSettings) }, icon(ICONS.gear), 'Einstellungen'),
      h('button', {
        class: 'btn danger',
        onclick: () => {
          this.actions.uiSound('click');
          if (confirm('Auftrag abbrechen? Du bekommst dafür kein Geld.')) this.actions.abortJob();
        },
      }, 'Auftrag abbrechen'),
    );
  }

  // ---------------------------------------------------------------- Ergebnis
  renderResults(r: ResultInfo): void {
    clear(this.resultsCard);
    const p = r.pay;
    const row = (label: string, detail: string, value: number, highlight = false) =>
      h('div', { class: `result-row ${highlight ? 'hl' : ''}` }, h('div', null, h('div', null, label), h('small', null, detail)), h('div', { class: 'result-value' }, value > 0 ? `+${formatMoney(value)}` : '–'));
    const art = LOT_ART[r.lot.id];
    const totalEl = h('b', null, formatMoney(0));
    this.resultsCard.append(
      h('img', { class: 'stamp-done', src: STAMP_DONE, alt: 'Erledigt' }),
      h(
        'div',
        { class: 'job-client-row' },
        art ? h('img', { class: 'client-portrait small', src: art.portrait, alt: r.lot.client }) : null,
        h('div', null, h('div', { class: 'eyebrow' }, `Auftrag erledigt · ${r.lot.client}`), h('h2', null, r.lot.name)),
      ),
      h(
        'div',
        { class: 'result-rows' },
        row('Grundlohn', `${Math.floor(p.progress * 1000) / 10} % gemäht · Qualität ${Math.round(p.quality * 100)} %`, p.base),
        row('Zeitbonus', `${formatTime(r.time)} (Richtzeit ${formatTime(p.parTime)})`, p.timeBonus),
        row('Perfektionsbonus', 'ab 99,5 % gemäht', p.perfectBonus),
      ),
      h('div', { class: 'result-total' }, h('span', null, 'Verdient'), totalEl),
      h('div', { class: 'muted center' }, `Kontostand: ${formatMoney(r.money)}`),
      r.unlocked ? h('div', { class: 'unlock-banner' }, 'Neuer Auftrag freigeschaltet: ', h('b', null, r.unlocked.name)) : '',
      h(
        'div',
        { class: 'row-buttons' },
        h('button', { class: 'btn primary big', onclick: () => this.click(this.actions.resultsContinue) }, 'Nächster Auftrag'),
        h('button', { class: 'btn', onclick: () => this.click(this.actions.backToTitle) }, 'Hauptmenü'),
      ),
    );
    countUp(totalEl, p.total, 700, 1100);
  }

  // ---------------------------------------------------------------- Einstellungen
  openSettings(settings: Settings, inGame: boolean): void {
    this.settingsOpen = true;
    const s: Settings = structuredClone(settings);
    const apply = () => this.actions.settingsChanged(structuredClone(s));
    const slider = (label: string, get: () => number, set: (v: number) => void, min = 0, max = 1, step = 0.01, fmt = (v: number) => `${Math.round(v * 100)} %`) => {
      const out = h('span', { class: 'slider-val' }, fmt(get()));
      const input = h('input', { type: 'range', min, max, step, value: get() });
      input.addEventListener('input', () => {
        set(Number(input.value));
        out.textContent = fmt(get());
        apply();
      });
      return h('label', { class: 'setting' }, h('span', null, label), input, out);
    };
    const toggle = (label: string, get: () => boolean, set: (v: boolean) => void) => {
      const input = h('input', { type: 'checkbox' });
      input.checked = get();
      input.addEventListener('change', () => {
        set(input.checked);
        apply();
      });
      return h('label', { class: 'setting toggle' }, h('span', null, label), input);
    };
    const quality = h('div', { class: 'segmented' });
    for (const q of ['low', 'medium', 'high'] as QualityLevel[]) {
      const b = h('button', { class: s.quality === q ? 'active' : '' }, QUALITY_PRESETS[q].label);
      b.addEventListener('click', () => {
        s.quality = q;
        quality.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
        this.actions.uiSound('click');
        apply();
      });
      quality.append(b);
    }
    const v = s.volumes;
    clear(this.settingsModal);
    this.settingsModal.append(
      h(
        'div',
        { class: 'card settings-card' },
        h('h2', null, 'Einstellungen'),
        h('h3', { class: 'section-title' }, 'Grafik'),
        h('div', { class: 'setting' }, h('span', null, 'Qualität'), quality),
        inGame ? h('small', { class: 'muted' }, 'Grasdichte und Schatten ändern sich ab dem nächsten Auftrag.') : null,
        toggle('FPS anzeigen', () => s.showFps, (x) => (s.showFps = x)),
        h('h3', { class: 'section-title' }, 'Audio'),
        slider('Gesamt', () => v.master, (x) => (v.master = x)),
        slider('Musik', () => v.music, (x) => (v.music = x)),
        MUSIC_TRACKS.length === 0 ? h('small', { class: 'muted' }, 'Noch keine Musik hinterlegt – siehe src/audio/soundConfig.ts') : null,
        slider('Effekte', () => v.sfx, (x) => (v.sfx = x)),
        slider('Motor', () => v.engine, (x) => (v.engine = x)),
        slider('Umgebung', () => v.ambience, (x) => (v.ambience = x)),
        h('h3', { class: 'section-title' }, 'Steuerung'),
        this.touch
          ? slider('Wisch-Empfindlichkeit', () => s.touchSensitivity, (x) => (s.touchSensitivity = x), 0.3, 2.5, 0.05, (x) => x.toFixed(2))
          : slider('Maus-Empfindlichkeit', () => s.mouseSensitivity, (x) => (s.mouseSensitivity = x), 0.3, 2.5, 0.05, (x) => x.toFixed(2)),
        toggle('Y-Achse invertieren', () => s.invertY, (x) => (s.invertY = x)),
        h(
          'div',
          { class: 'row-buttons' },
          h('button', { class: 'btn primary', onclick: () => this.click(() => this.closeSettings()) }, 'Fertig'),
          !inGame
            ? h('button', {
                class: 'btn danger',
                onclick: () => {
                  this.actions.uiSound('click');
                  if (confirm('Spielstand wirklich zurücksetzen? Geld, Upgrades und Fortschritt gehen verloren.')) {
                    this.actions.resetSave();
                    this.closeSettings();
                  }
                },
              }, 'Spielstand zurücksetzen')
            : null,
        ),
      ),
    );
    this.settingsModal.classList.remove('hidden');
  }

  closeSettings(): void {
    this.settingsOpen = false;
    this.settingsModal.classList.add('hidden');
    this.onSettingsClosed?.();
  }

  onSettingsClosed: (() => void) | null = null;

  // ---------------------------------------------------------------- Toasts
  toast(message: string, kind: 'info' | 'warn' | 'good' = 'info'): void {
    const el = h('div', { class: `toast ${kind}` }, message);
    this.toasts.append(el);
    while (this.toasts.children.length > 3) this.toasts.firstElementChild?.remove();
    window.setTimeout(() => el.classList.add('out'), 2800);
    window.setTimeout(() => el.remove(), 3300);
  }
}

/** Zählt einen Geldbetrag hoch (nach `delay` ms, über `duration` ms). */
function countUp(el: HTMLElement, target: number, delay: number, duration: number): void {
  const start = performance.now() + delay;
  const step = (now: number) => {
    if (!el.isConnected) return;
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    const eased = 1 - (1 - t) ** 3;
    el.textContent = formatMoney(Math.round(target * eased));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function stat(label: string, value: string): HTMLElement {
  return h('div', { class: 'stat' }, h('small', null, label), h('b', null, value));
}

function fact(label: string, value: string): HTMLElement {
  return h('div', { class: 'fact' }, h('small', null, label), h('b', null, value));
}
