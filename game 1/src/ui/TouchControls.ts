import type { Input } from '../core/Input';
import { ICONS, h, icon } from './dom';

/** Virtueller Joystick (links), Blickfeld (rechts) und Aktionstasten für Touch-Geräte. */
export class TouchControls {
  readonly root: HTMLDivElement;
  private readonly stick: HTMLDivElement;
  private readonly knob: HTMLDivElement;
  readonly finishBtn: HTMLButtonElement;
  readonly engineBtn: HTMLButtonElement;
  readonly shopBtn: HTMLButtonElement;
  private moveId: number | null = null;
  private moveOrigin = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private readonly radius = 58;

  constructor(private readonly input: Input) {
    this.knob = h('div', { class: 'stick-knob' });
    this.stick = h('div', { class: 'stick' }, this.knob);
    this.engineBtn = h('button', { class: 'touch-btn touch-engine', 'aria-label': 'Motor' }, icon(ICONS.power), h('span', null, 'Motor'));
    this.finishBtn = h('button', { class: 'touch-btn touch-finish hidden', 'aria-label': 'Abschließen' }, icon(ICONS.flag), h('span', null, 'Fertig'));
    this.shopBtn = h('button', { class: 'touch-btn touch-shop hidden', 'aria-label': 'Werkstatt' }, icon(ICONS.gear), h('span', null, 'Werkstatt'));
    const sprintBtn = h('button', { class: 'touch-btn touch-sprint', 'aria-label': 'Sprint' }, icon(ICONS.sprint), h('span', null, 'Sprint'));
    const pauseBtn = h('button', { class: 'touch-btn touch-pause', 'aria-label': 'Pause' }, icon(ICONS.pause));
    this.root = h('div', { class: 'touch-layer hidden' }, this.stick, this.engineBtn, this.finishBtn, this.shopBtn, sprintBtn, pauseBtn);

    const tap = (el: HTMLElement, fn: () => void) => {
      el.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        e.preventDefault();
        fn();
      });
    };
    tap(this.engineBtn, () => input.triggerAction('engine'));
    tap(this.finishBtn, () => input.triggerAction('finish'));
    tap(this.shopBtn, () => input.triggerAction('interact'));
    tap(pauseBtn, () => input.triggerAction('pause'));
    const setSprint = (on: boolean) => {
      input.touchSprint = on;
      sprintBtn.classList.toggle('on', on);
    };
    tap(sprintBtn, () => setSprint(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave'] as const) {
      sprintBtn.addEventListener(ev, (e) => {
        e.stopPropagation();
        setSprint(false);
      });
    }

    this.root.addEventListener('pointerdown', (e) => this.onDown(e));
    this.root.addEventListener('pointermove', (e) => this.onMove(e));
    this.root.addEventListener('pointerup', (e) => this.onUp(e));
    this.root.addEventListener('pointercancel', (e) => this.onUp(e));
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  show(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    if (!visible) this.reset();
  }

  setFinishVisible(v: boolean): void {
    this.finishBtn.classList.toggle('hidden', !v);
  }

  setShopVisible(v: boolean): void {
    this.shopBtn.classList.toggle('hidden', !v);
  }

  setEngineOn(on: boolean): void {
    this.engineBtn.classList.toggle('on', on);
  }

  private onDown(e: PointerEvent): void {
    const leftSide = e.clientX < window.innerWidth * 0.42;
    if (leftSide && this.moveId === null) {
      this.moveId = e.pointerId;
      this.moveOrigin = { x: e.clientX, y: e.clientY };
      this.stick.style.left = `${e.clientX}px`;
      this.stick.style.top = `${e.clientY}px`;
      this.stick.classList.add('active');
      this.knob.style.transform = 'translate(-50%, -50%)';
    } else if (!leftSide && this.lookId === null) {
      this.lookId = e.pointerId;
      this.lookLast = { x: e.clientX, y: e.clientY };
    } else {
      return;
    }
    this.root.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  private onMove(e: PointerEvent): void {
    if (e.pointerId === this.moveId) {
      let dx = e.clientX - this.moveOrigin.x;
      let dy = e.clientY - this.moveOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > this.radius) {
        dx = (dx / len) * this.radius;
        dy = (dy / len) * this.radius;
      }
      this.knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      const nx = dx / this.radius;
      const ny = -dy / this.radius;
      const dead = 0.12;
      const f = (v: number) => (Math.abs(v) < dead ? 0 : (v - Math.sign(v) * dead) / (1 - dead));
      this.input.setTouchMove(f(nx), f(ny));
    } else if (e.pointerId === this.lookId) {
      this.input.addLook(e.clientX - this.lookLast.x, e.clientY - this.lookLast.y);
      this.lookLast = { x: e.clientX, y: e.clientY };
    }
  }

  private onUp(e: PointerEvent): void {
    if (e.pointerId === this.moveId) {
      this.moveId = null;
      this.stick.classList.remove('active');
      this.input.setTouchMove(0, 0);
    } else if (e.pointerId === this.lookId) {
      this.lookId = null;
    }
  }

  private reset(): void {
    this.moveId = null;
    this.lookId = null;
    this.stick.classList.remove('active');
    this.input.setTouchMove(0, 0);
  }
}
