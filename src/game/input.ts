import { KEY, type KeyCode } from './constants';
import type { AlienInvasionEngine } from './engine';

const KEY_MAP: Record<string, KeyCode> = {
  ArrowLeft: KEY.LEFT,
  KeyJ: KEY.LEFT,
  ArrowRight: KEY.RIGHT,
  KeyL: KEY.RIGHT,
  Space: KEY.FIRE,
  KeyA: KEY.LASER,
  ArrowUp: KEY.SHIELD,
  KeyI: KEY.SHIELD,
  ArrowDown: KEY.TELEPORT,
  KeyK: KEY.TELEPORT,
  KeyD: KEY.BOMB,
  KeyW: KEY.SEEKER,
};

const PREVENT_SCROLL = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Space',
]);

export interface InputCallbacks {
  onFirstInteraction: () => void;
  onToggleSound: () => void;
  onTogglePause: () => void;
}

/**
 * Unified keyboard, gamepad, and multi-touch input manager.
 * Supports simultaneous multi-thumb presses and left-thumb horizontal slide steering
 * for ergonomic landscape handheld play (iPhone / Duo landscape).
 */
export class InputManager {
  private readonly engine: AlienInvasionEngine;
  private readonly callbacks: InputCallbacks;
  private prevGamepadState = new Array<boolean>(9).fill(false);
  private prevGamepadPause = false;
  private readonly activePointers = new Map<number, { key: KeyCode; btn: HTMLElement }>();
  private readonly keyTouchRefCount = new Array<number>(9).fill(0);

  constructor(engine: AlienInvasionEngine, callbacks: InputCallbacks) {
    this.engine = engine;
    this.callbacks = callbacks;
    this.bindKeyboard();
    this.bindZoomGuard();
  }

  /**
   * Prevents iOS Safari double-tap zoom and pinch-zoom during rapid arcade tapping,
   * while preserving single-tap click activation on UI menu/icon buttons.
   */
  private bindZoomGuard(): void {
    const blockEvent = (e: Event) => {
      e.preventDefault();
    };

    // Block Safari pinch-zoom gesture events & browser dblclick zoom
    document.addEventListener('gesturestart', blockEvent, { passive: false });
    document.addEventListener('gesturechange', blockEvent, { passive: false });
    document.addEventListener('gestureend', blockEvent, { passive: false });
    document.addEventListener('dblclick', blockEvent, { passive: false });

    // Prevent multi-finger pinch zoom on touchmove while keeping pointerdown/up pads active
    document.addEventListener(
      'touchmove',
      (e: TouchEvent) => {
        if (e.touches.length > 1) {
          e.preventDefault();
        }
      },
      { passive: false },
    );

    // Block iOS Safari double-tap-to-zoom on rapid taps everywhere
    let lastTouchEnd = 0;
    document.addEventListener(
      'touchend',
      (e: TouchEvent) => {
        const target = e.target as HTMLElement | null;
        const isGameControl = Boolean(
          target?.closest('.pad-btn, .touch-btn, #steer-pad, canvas'),
        );
        const now = performance.now();

        // Game pads use Pointer Events, so preventing default touchend never blocks input
        // and completely eliminates iOS double-tap zoom even on rapid cluster/fire taps.
        if (isGameControl) {
          e.preventDefault();
          lastTouchEnd = now;
          return;
        }

        // For regular UI buttons / backdrop, suppress zoom on rapid second tap
        if (now - lastTouchEnd < 360) {
          e.preventDefault();
        }
        lastTouchEnd = now;
      },
      { passive: false },
    );
  }

  private pressTouchKey(keyCode: KeyCode): void {
    this.keyTouchRefCount[keyCode] += 1;
    if (this.keyTouchRefCount[keyCode] === 1) {
      this.engine.keyDown(keyCode);
    }
  }

  private releaseTouchKey(keyCode: KeyCode): void {
    if (this.keyTouchRefCount[keyCode] > 0) {
      this.keyTouchRefCount[keyCode] -= 1;
      if (this.keyTouchRefCount[keyCode] === 0) {
        this.engine.keyUp(keyCode);
      }
    }
  }

  private releaseAllTouch(): void {
    for (const [, entry] of this.activePointers) {
      entry.btn.classList.remove('is-pressed');
    }
    this.activePointers.clear();
    for (let i = 0; i < this.keyTouchRefCount.length; i++) {
      if (this.keyTouchRefCount[i] > 0) {
        this.keyTouchRefCount[i] = 0;
        this.engine.keyUp(i);
      }
    }
  }

  private bindKeyboard(): void {
    window.addEventListener('keydown', (e) => {
      this.callbacks.onFirstInteraction();

      if (PREVENT_SCROLL.has(e.code)) {
        e.preventDefault();
      }

      if (e.code === 'KeyS' || e.code === 'KeyM') {
        if (!e.repeat) this.callbacks.onToggleSound();
        return;
      }

      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (!e.repeat) this.callbacks.onTogglePause();
        return;
      }

      if (e.code === 'Enter') {
        if (!e.repeat && (this.engine.phase === 'title' || this.engine.phase === 'gameover')) {
          this.engine.keyDown(KEY.FIRE);
        }
        return;
      }

      const mapped = KEY_MAP[e.code];
      if (mapped !== undefined) {
        if (e.repeat && (mapped === KEY.BOMB || mapped === KEY.TELEPORT)) {
          return;
        }
        this.engine.keyDown(mapped);
      }
    });

    window.addEventListener('keyup', (e) => {
      const mapped = KEY_MAP[e.code];
      if (mapped !== undefined) {
        this.engine.keyUp(mapped);
      }
    });

    window.addEventListener('blur', () => {
      this.releaseAllTouch();
      this.engine.releaseAll();
      if (this.engine.phase === 'playing') {
        this.callbacks.onTogglePause();
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.releaseAllTouch();
        this.engine.releaseAll();
        if (this.engine.phase === 'playing') {
          this.callbacks.onTogglePause();
        }
      }
    });
  }

  /**
   * Binds multi-touch safe button controls inside any container.
   */
  bindTouchControls(container: HTMLElement): void {
    const buttons = container.querySelectorAll<HTMLButtonElement>('[data-key]');
    buttons.forEach((btn) => {
      // Skip buttons inside #steer-pad since bindSteerPad handles slide-steering on them
      if (btn.closest('#steer-pad')) return;

      const keyAttr = btn.dataset.key;
      if (!keyAttr || !(keyAttr in KEY)) return;
      const keyCode = KEY[keyAttr as keyof typeof KEY];

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.callbacks.onFirstInteraction();
        btn.setPointerCapture?.(e.pointerId);
        if (this.activePointers.has(e.pointerId)) return;
        this.activePointers.set(e.pointerId, { key: keyCode, btn });
        btn.classList.add('is-pressed');
        this.pressTouchKey(keyCode);
      });

      const release = (e: PointerEvent) => {
        e.preventDefault();
        const entry = this.activePointers.get(e.pointerId);
        if (!entry) return;
        this.activePointers.delete(e.pointerId);
        entry.btn.classList.remove('is-pressed');
        this.releaseTouchKey(entry.key);
      };

      btn.addEventListener('pointerup', release);
      btn.addEventListener('pointercancel', release);
    });
  }

  /**
   * Binds a smooth thumb-slide steering pad so sliding your left thumb between
   * Left and Right switches direction instantaneously without lifting.
   */
  bindSteerPad(pad: HTMLElement): void {
    const leftBtn = pad.querySelector<HTMLButtonElement>('[data-key="LEFT"]');
    const rightBtn = pad.querySelector<HTMLButtonElement>('[data-key="RIGHT"]');
    if (!leftBtn || !rightBtn) return;

    let activePointerId: number | null = null;
    let activeDir: KeyCode | null = null;

    const updateDirection = (clientX: number) => {
      const rect = pad.getBoundingClientRect();
      const mid = rect.left + rect.width / 2;
      const nextDir: KeyCode = clientX < mid ? KEY.LEFT : KEY.RIGHT;
      if (nextDir === activeDir) return;

      if (activeDir !== null) {
        this.releaseTouchKey(activeDir);
      }
      activeDir = nextDir;
      leftBtn.classList.toggle('is-pressed', activeDir === KEY.LEFT);
      rightBtn.classList.toggle('is-pressed', activeDir === KEY.RIGHT);
      this.pressTouchKey(activeDir);
    };

    const clear = () => {
      if (activeDir !== null) {
        this.releaseTouchKey(activeDir);
        activeDir = null;
      }
      activePointerId = null;
      leftBtn.classList.remove('is-pressed');
      rightBtn.classList.remove('is-pressed');
    };

    pad.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.callbacks.onFirstInteraction();
      activePointerId = e.pointerId;
      pad.setPointerCapture?.(e.pointerId);
      updateDirection(e.clientX);
    });

    pad.addEventListener('pointermove', (e) => {
      if (e.pointerId !== activePointerId) return;
      e.preventDefault();
      updateDirection(e.clientX);
    });

    pad.addEventListener('pointerup', (e) => {
      if (e.pointerId !== activePointerId) return;
      e.preventDefault();
      clear();
    });

    pad.addEventListener('pointercancel', (e) => {
      if (e.pointerId !== activePointerId) return;
      e.preventDefault();
      clear();
    });
  }

  pollGamepad(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads.find((p) => p && p.connected);
    if (!pad) return;

    const axisX = pad.axes[0] ?? 0;
    const pressed: boolean[] = new Array(9).fill(false);

    pressed[KEY.LEFT] = axisX < -0.35 || Boolean(pad.buttons[14]?.pressed);
    pressed[KEY.RIGHT] = axisX > 0.35 || Boolean(pad.buttons[15]?.pressed);
    pressed[KEY.FIRE] = Boolean(pad.buttons[0]?.pressed);
    pressed[KEY.LASER] = Boolean(pad.buttons[2]?.pressed);
    pressed[KEY.SEEKER] = Boolean(pad.buttons[3]?.pressed);
    pressed[KEY.BOMB] = Boolean(pad.buttons[1]?.pressed);
    pressed[KEY.SHIELD] = Boolean(pad.buttons[4]?.pressed || pad.buttons[6]?.pressed);
    pressed[KEY.TELEPORT] = Boolean(pad.buttons[5]?.pressed || pad.buttons[7]?.pressed);

    const pauseNow = Boolean(pad.buttons[9]?.pressed);
    if (pauseNow && !this.prevGamepadPause) {
      this.callbacks.onFirstInteraction();
      this.callbacks.onTogglePause();
    }
    this.prevGamepadPause = pauseNow;

    for (let i = 0; i < 9; i++) {
      if (pressed[i] && !this.prevGamepadState[i]) {
        this.callbacks.onFirstInteraction();
        this.engine.keyDown(i);
      } else if (!pressed[i] && this.prevGamepadState[i]) {
        this.engine.keyUp(i);
      }
      this.prevGamepadState[i] = pressed[i];
    }
  }
}
