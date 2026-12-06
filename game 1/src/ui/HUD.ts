import { MIN_PROGRESS, formatMoney, formatTime, parTime } from '../economy/Economy';
import type { JobSession } from '../session/JobSession';
import { COIN, LOT_ART } from './assets';
import { ICONS, h, icon } from './dom';
import { Minimap } from './Minimap';

/** Anzeige während eines Auftrags. */
export class HUD {
  readonly root: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly portrait: HTMLImageElement;
  private readonly timer: HTMLSpanElement;
  private readonly par: HTMLSpanElement;
  private readonly progressFill: HTMLDivElement;
  private readonly progressLabel: HTMLSpanElement;
  private readonly progressMark: HTMLDivElement;
  private readonly money: HTMLSpanElement;
  private moneyTarget = 0;
  private readonly catcherFill: HTMLDivElement;
  private readonly catcherLabel: HTMLSpanElement;
  private readonly catcherBox: HTMLDivElement;
  private readonly engineState: HTMLDivElement;
  private readonly speed: HTMLSpanElement;
  private readonly prompt: HTMLDivElement;
  private readonly fps: HTMLDivElement;
  private readonly hints: HTMLDivElement;
  private readonly hintsCollapsedEl: HTMLDivElement;
  readonly minimap = new Minimap();
  private lastPrompt = '';
  /** Tastenhinweise eingeklappt (H schaltet um, klappen nach einiger Zeit von selbst ein). */
  private hintsCollapsed = false;
  private hintsAutoTimer = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;

  constructor(private readonly touch: boolean) {
    this.title = h('div', { class: 'hud-title' });
    this.portrait = h('img', { class: 'hud-portrait hidden', alt: '' });
    this.timer = h('span', { class: 'hud-timer' }, '0:00');
    this.par = h('span', { class: 'hud-par' });
    this.progressFill = h('div', { class: 'bar-fill' });
    this.progressMark = h('div', { class: 'bar-mark', style: `left:${MIN_PROGRESS * 100}%` });
    this.progressLabel = h('span', { class: 'bar-label' }, '0 %');
    this.money = h('span', null, '0 €');
    this.catcherFill = h('div', { class: 'bar-fill' });
    this.catcherLabel = h('span', { class: 'bar-label' });
    this.catcherBox = h('div', { class: 'hud-catcher' },
      h('div', { class: 'hud-small-label' }, icon(ICONS.catcher), 'Fangkorb'),
      h('div', { class: 'bar small' }, this.catcherFill, this.catcherLabel),
    );
    this.engineState = h('div', { class: 'hud-engine' }, 'Motor aus');
    this.speed = h('span', { class: 'hud-speed' });
    this.prompt = h('div', { class: 'hud-prompt hidden' });
    this.fps = h('div', { class: 'hud-fps hidden' });
    this.hints = h(
      'div',
      { class: `hud-hints ${touch ? 'hidden' : ''}` },
      h('div', null, h('kbd', null, 'WASD'), ' Bewegen'),
      h('div', null, h('kbd', null, 'Shift'), ' Sprinten'),
      h('div', null, h('kbd', null, 'Maus'), ' Drehen / Schauen'),
      h('div', null, h('kbd', null, 'E'), ' Motor an/aus'),
      h('div', null, h('kbd', null, 'F'), ' Werkstatt (am Anhänger)'),
      h('div', null, h('kbd', null, 'Enter'), ' Abschließen'),
      h('div', null, h('kbd', null, 'Esc'), ' Pause'),
      h('div', { class: 'hud-hints-toggle' }, h('kbd', null, 'H'), ' Hinweise ausblenden'),
    );
    this.hintsCollapsedEl = h('div', { class: 'hud-hints-collapsed hidden' }, h('kbd', null, 'H'), ' Steuerung');
    if (!touch) {
      window.addEventListener('keydown', (e) => {
        if (e.code === 'KeyH' && !e.repeat && !this.root.classList.contains('hidden')) this.setHintsCollapsed(!this.hintsCollapsed);
      });
    }

    this.root = h(
      'div',
      { class: `hud hidden ${touch ? 'touch' : ''}` },
      h(
        'div',
        { class: 'hud-top-left panel-glass' },
        this.portrait,
        h('div', null, this.title, h('div', { class: 'hud-time-row' }, icon(ICONS.clock), this.timer, this.par)),
      ),
      h(
        'div',
        { class: 'hud-top-center' },
        h('div', { class: 'bar progress' }, this.progressFill, this.progressMark, this.progressLabel),
        h('div', { class: 'bar-goal', style: `left:${MIN_PROGRESS * 100}%` }, `Ziel ${Math.round(MIN_PROGRESS * 100)} %`),
      ),
      h('div', { class: 'hud-top-right' }, h('div', { class: 'hud-money panel-glass' }, h('img', { class: 'coin-icon', src: COIN, alt: '' }), this.money), h('div', { class: 'minimap panel-glass' }, this.minimap.canvas)),
      h('div', { class: 'hud-bottom-right panel-glass' }, this.engineState, this.catcherBox, this.speed),
      this.hints,
      this.hintsCollapsedEl,
      this.prompt,
      h('div', { class: 'crosshair' }),
      this.fps,
    );
  }

  show(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  bind(session: JobSession, money: number): void {
    this.title.textContent = session.lot.name;
    const art = LOT_ART[session.lot.id];
    if (art) this.portrait.src = art.portrait;
    this.portrait.classList.toggle('hidden', !art);
    this.setHintsCollapsed(false);
    this.hintsAutoTimer = 14;
    this.money.textContent = formatMoney(money);
    this.par.textContent = ` / Richtzeit ${formatTime(parTime(session.lawnArea))}`;
    this.minimap.setMap(session.level.mowMap, session.level.bins, session.level.workshops, session.level.lotBounds);
  }

  private setHintsCollapsed(v: boolean): void {
    this.hintsCollapsed = v;
    this.hintsAutoTimer = 0;
    if (this.touch) return;
    this.hints.classList.toggle('hidden', v);
    this.hintsCollapsedEl.classList.toggle('hidden', !v);
  }

  setMoney(money: number): void {
    this.moneyTarget = money;
    this.money.textContent = formatMoney(money);
  }

  /**
   * Münzen fliegen von einem Bildschirmpunkt (z. B. der Tonne) im Bogen zum Kontostand.
   * Der Zähler zählt mit jeder ankommenden Münze hoch.
   */
  flyCoins(fromX: number, fromY: number, value: number, newMoney: number): void {
    const pill = this.money.parentElement as HTMLElement;
    const target = pill.querySelector('.coin-icon') as HTMLElement;
    const tr = target.getBoundingClientRect();
    const tx = tr.left + tr.width / 2;
    const ty = tr.top + tr.height / 2;
    const start = newMoney - value;
    this.moneyTarget = newMoney;
    this.money.textContent = formatMoney(start);

    // „+X €“ über der Tonne
    const pop = h('div', { class: 'fx-money-pop' }, `+${formatMoney(value)}`);
    pop.style.left = `${fromX}px`;
    pop.style.top = `${fromY}px`;
    document.body.append(pop);
    pop.addEventListener('animationend', () => pop.remove());

    const count = Math.max(6, Math.min(16, Math.round(4 + value / 3)));
    let arrived = 0;
    const coins: HTMLElement[] = [];
    // Fallback, falls Animationen stocken (Tab im Hintergrund): Endstand sicher setzen
    window.setTimeout(() => {
      for (const c of coins) c.remove();
      pop.remove();
      if (this.moneyTarget === newMoney) this.money.textContent = formatMoney(newMoney);
    }, count * 45 + 2000);
    for (let i = 0; i < count; i++) {
      const coin = h('img', { class: 'fx-coin', src: COIN, alt: '' });
      coins.push(coin);
      document.body.append(coin);
      // erst kurz aus der Tonne herausspringen, dann im Bogen zum Zähler
      const a = Math.random() * Math.PI * 2;
      const burst = 40 + Math.random() * 50;
      const bx = fromX + Math.cos(a) * burst;
      const by = fromY + Math.sin(a) * burst * 0.6 - 30;
      const cx = (bx + tx) / 2 + (Math.random() - 0.5) * 160;
      const cy = Math.min(by, ty) - 120 - Math.random() * 140;
      const frames: Keyframe[] = [
        { transform: `translate(${fromX}px, ${fromY}px) scale(0.3) rotate(0deg)`, opacity: 0, offset: 0 },
        { transform: `translate(${bx}px, ${by}px) scale(1.15) rotate(${(Math.random() - 0.5) * 90}deg)`, opacity: 1, offset: 0.22, easing: 'ease-in' },
      ];
      const steps = 10;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const u = 1 - t;
        const x = u * u * bx + 2 * u * t * cx + t * t * tx;
        const y = u * u * by + 2 * u * t * cy + t * t * ty;
        const sc = 1.15 - 0.45 * t;
        frames.push({ transform: `translate(${x}px, ${y}px) scale(${sc}) rotate(${t * 360}deg)`, opacity: 1, offset: 0.22 + 0.78 * t });
      }
      const anim = coin.animate(frames, {
        duration: 900 + Math.random() * 250,
        delay: i * 45,
        easing: 'cubic-bezier(.45,0,.75,1)',
        fill: 'both',
      });
      anim.onfinish = () => {
        coin.remove();
        arrived++;
        // ein neuerer Verkauf übernimmt den Zähler
        if (this.moneyTarget === newMoney) {
          this.money.textContent = formatMoney(arrived === count ? newMoney : Math.round(start + (value * arrived) / count));
        }
        pill.classList.remove('bump');
        void pill.offsetWidth;
        pill.classList.add('bump');
      };
    }
  }

  setFpsVisible(v: boolean): void {
    this.fps.classList.toggle('hidden', !v);
  }

  update(dt: number, s: JobSession): void {
    const p = s.progress;
    this.progressFill.style.width = `${(p * 100).toFixed(1)}%`;
    this.progressFill.classList.toggle('ok', s.canFinish);
    this.progressLabel.textContent = `${Math.floor(p * 1000) / 10} % gemäht`;
    this.timer.textContent = formatTime(s.elapsed);
    const ratio = s.catcherRatio;
    this.catcherFill.style.width = `${Math.min(100, ratio * 100)}%`;
    this.catcherFill.classList.toggle('warn', ratio > 0.75);
    this.catcherFill.classList.toggle('full', s.catcherFull);
    this.catcherLabel.textContent = `${Math.round(ratio * 100)} %`;
    this.engineState.textContent = s.engineOn ? (s.load > 0.35 ? 'Motor · unter Last' : 'Motor läuft') : 'Motor aus';
    this.engineState.classList.toggle('on', s.engineOn);
    this.speed.textContent = `${Math.abs(s.player.groundSpeed).toFixed(1)} m/s`;

    if (this.hintsAutoTimer > 0) {
      this.hintsAutoTimer -= dt;
      if (this.hintsAutoTimer <= 0) this.setHintsCollapsed(true);
    }

    const pl = s.player;
    this.minimap.update(dt, { x: pl.rig.position.x, z: pl.rig.position.z, yaw: pl.yaw });

    // Kontext-Hinweis
    let text = '';
    if (s.nearWorkshop) text = '';
    else if (!s.engineOn) text = this.touch ? 'Tippe auf „Motor“, um den Mäher zu starten' : 'Drücke E, um den Motor zu starten';
    else if (s.nearBin && s.catcher > 0.5) text = `Fangkorb wird geleert … ${Math.round(s.emptying * 100)} %`;
    else if (s.catcherFull) text = 'Fangkorb voll! Fahre zum Container (gelber Kreis)';
    else if (s.canFinish) text = this.touch ? 'Tippe auf „Fertig“, um abzuschließen – oder mäh weiter für den Bonus' : 'Enter: Auftrag abschließen – oder mäh weiter für den Bonus';
    if (text !== this.lastPrompt) {
      this.lastPrompt = text;
      this.prompt.textContent = text;
      this.prompt.classList.toggle('hidden', text === '');
      this.prompt.classList.toggle('warn', s.catcherFull && !s.nearBin);
    }

    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      this.fps.textContent = `${Math.round(this.fpsFrames / this.fpsAcc)} FPS`;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }
  }
}
