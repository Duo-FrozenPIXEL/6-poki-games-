/**
 * Vereinheitlichter Input für Tastatur/Maus und Touch.
 * Touch-Steuerelemente schreiben über setTouchMove / addLook / triggerAction hinein.
 */
export type Action = 'engine' | 'pause' | 'finish' | 'interact';

const KEY_ACTIONS: Record<string, Action> = {
  KeyE: 'engine',
  Escape: 'pause',
  KeyP: 'pause',
  Enter: 'finish',
  KeyF: 'interact',
};

export class Input {
  private readonly down = new Set<string>();
  private readonly actions = new Set<Action>();
  private lookX = 0;
  private lookY = 0;
  private touchX = 0;
  private touchY = 0;
  /** Sprint-Taste auf Touch-Geräten gedrückt. */
  touchSprint = false;
  pointerLocked = false;
  /** Wird aufgerufen, wenn der Pointer-Lock vom Browser (z. B. per Esc) beendet wird. */
  onPointerLockLost: (() => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      if (isTextInput(e.target)) return;
      if (!e.repeat) {
        const action = KEY_ACTIONS[e.code];
        if (action) this.actions.add(action);
      }
      this.down.add(e.code);
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());

    document.addEventListener('mousemove', (e) => {
      if (!this.pointerLocked) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      const wasLocked = this.pointerLocked;
      this.pointerLocked = locked;
      if (wasLocked && !locked) this.onPointerLockLost?.();
    });
  }

  requestPointerLock(): void {
    if (this.pointerLocked) return;
    try {
      const result = this.canvas.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      /* Pointer-Lock nicht verfügbar (z. B. iframe ohne Berechtigung) */
    }
  }

  exitPointerLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }

  /** Bewegung: x = rechts, y = vorwärts, jeweils -1..1. */
  get move(): { x: number; y: number } {
    let x = this.touchX;
    let y = this.touchY;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y += 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    const len = Math.hypot(x, y);
    if (len > 1) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  /** Sprinten: Shift gedrückt halten (oder Touch-Sprinttaste). */
  get sprint(): boolean {
    return this.touchSprint || this.isDown('ShiftLeft') || this.isDown('ShiftRight');
  }

  setTouchMove(x: number, y: number): void {
    this.touchX = x;
    this.touchY = y;
  }

  addLook(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
  }

  consumeLook(): { dx: number; dy: number } {
    const out = { dx: this.lookX, dy: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  triggerAction(action: Action): void {
    this.actions.add(action);
  }

  consumeAction(action: Action): boolean {
    if (!this.actions.has(action)) return false;
    this.actions.delete(action);
    return true;
  }

  /** Alle noch nicht verarbeiteten Ereignisse verwerfen (z. B. bei Screen-Wechsel). */
  clearTransient(): void {
    this.actions.clear();
    this.lookX = 0;
    this.lookY = 0;
  }

  resetAll(): void {
    this.clearTransient();
    this.down.clear();
    this.touchX = 0;
    this.touchY = 0;
    this.touchSprint = false;
  }
}

function isTextInput(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && target.type !== 'range' && target.type !== 'checkbox';
}
