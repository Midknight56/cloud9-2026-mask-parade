import type { Scene } from './phases.ts';

type Action = 'primary' | 'focus-next' | 'focus-prev' | 'confirm' | 'pause' | { floor: number };
type Listener = (action: Action, controller?: number) => boolean;

export class Inputs {
  private readonly keys = new Set<string>();
  private readonly pointers = new WeakMap<HTMLElement, { phase: string; time: number; pointerType: string }>();
  private readonly pads = new Map<number, boolean[]>();
  private phase = '';
  private controller: number | undefined;

  constructor(private readonly current: () => string, private readonly listener: Listener,
    private readonly disconnect: () => void) {
    window.addEventListener('keydown', event => this.keyDown(event));
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.neutralize());
    window.addEventListener('pointerdown', event => {
      const button = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-fresh]') : null;
      if (button && event.isPrimary && event.button === 0) {
        this.pointers.set(button, { phase: this.current(), time: performance.now(), pointerType: event.pointerType });
      }
    }, true);
    window.addEventListener('pointercancel', event => {
      const button = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-fresh]') : null;
      if (button) this.pointers.delete(button);
    }, true);
  }

  validClick(event: MouseEvent, button: HTMLElement): boolean {
    const phase = this.current();
    const pressed = this.pointers.get(button);
    this.pointers.delete(button);
    if (event.detail === 0) return !pressed; // Browser accessibility activation or a keyboard-generated click.
    if (event.detail > 1 && pressed?.pointerType === 'mouse' && button.matches('[data-choose], [data-body]')) return false;
    return Boolean(pressed && pressed.phase === phase && performance.now() - pressed.time < 1100);
  }

  setScene(scene?: Scene) { this.phase = scene?.phase ?? ''; }

  setController(controller: number | undefined) { this.controller = controller; }

  poll() {
    let gamepads: readonly (Gamepad | null)[];
    try { gamepads = navigator.getGamepads ? navigator.getGamepads() : []; } catch { return; }
    if (this.controller !== undefined && !gamepads[this.controller]?.connected) {
      this.controller = undefined;
      this.disconnect();
    }
    for (const key of this.pads.keys()) if (!gamepads[key]?.connected) this.pads.delete(key);
    for (const pad of gamepads) {
      if (!pad?.connected) continue;
      const buttons = pad.buttons.map(button => button.pressed);
      buttons[14] ||= pad.axes[0] < -.66 || pad.axes[1] < -.66;
      buttons[15] ||= pad.axes[0] > .66 || pad.axes[1] > .66;
      const previous = this.pads.get(pad.index);
      this.pads.set(pad.index, buttons);
      if (!previous) continue;
      const fresh = (i: number) => buttons[i] && !previous[i];
      const actions = [
        [fresh(9), 'pause'], [fresh(14) || fresh(12), 'focus-prev'], [fresh(15) || fresh(13), 'focus-next'],
        [fresh(2) || fresh(3), 'confirm'], [fresh(0), 'primary'],
      ] as const;
      for (const [pressed, action] of actions) if (pressed) this.listener(action, pad.index);
    }
  }

  private neutralize() {
    this.keys.clear();
    this.pads.clear();
  }

  private keyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
        event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const native = event.target instanceof HTMLElement ? event.target.closest('button, a, summary') : null;
    this.current();
    if (event.repeat || this.keys.has(event.code)) {
      // Enter repeats can natively click the start button when the lobby regains focus.
      if ((native?.matches('[data-fresh]') && (event.key === 'Enter' || event.code === 'Space')) ||
        (this.phase === 'answer' && /^(Arrow|Digit|Numpad|Space|Enter)/u.test(event.code))) event.preventDefault();
      return;
    }
    this.keys.add(event.code);
    const digit = /^(?:Digit|Numpad)([1-6])$/u.exec(event.code);
    let action: Action | undefined;
    if (digit) action = { floor: Number(digit[1]) };
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') action = 'focus-prev';
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') action = 'focus-next';
    if (event.key === 'Escape') action = 'pause';
    const interactiveAnswer = !native || native.matches('[data-choose], [data-confirm]');
    if (event.key === 'Enter' && interactiveAnswer) action = this.phase === 'answer' ? 'confirm' : 'primary';
    if (event.code === 'Space' && (!native || native.matches('[data-choose]'))) action = 'primary';
    if (action && this.listener(action)) event.preventDefault();
  }
}
