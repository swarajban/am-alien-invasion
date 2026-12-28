export interface PwaState {
  isStandalone: boolean;
  isIOS: boolean;
  canInstallPrompt: boolean;
  canFullscreen: boolean;
  isFullscreen: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface WakeLockSentinelLike {
  release(): Promise<void>;
}

/**
 * Manages Service Worker registration, install prompts (Android/Chrome & iOS guide),
 * Screen Wake Lock during active play, and fullscreen orientation lock.
 */
export class PwaManager {
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private wakeLock: WakeLockSentinelLike | null = null;
  private readonly listeners: Array<(state: PwaState) => void> = [];
  private gameplayActive = false;

  constructor() {
    this.registerServiceWorker();
    this.bindEvents();
  }

  getState(): PwaState {
    const nav = navigator as Navigator & { standalone?: boolean };
    const isStandalone =
      Boolean(nav.standalone) ||
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches;

    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };
    const canFullscreen =
      !isIOS &&
      typeof (el.requestFullscreen ?? el.webkitRequestFullscreen) === 'function' &&
      !isStandalone;
    const isFullscreen = Boolean(document.fullscreenElement ?? doc.webkitFullscreenElement);

    return {
      isStandalone,
      isIOS,
      canInstallPrompt: this.deferredPrompt !== null,
      canFullscreen,
      isFullscreen,
    };
  }

  onChange(cb: (state: PwaState) => void): void {
    this.listeners.push(cb);
    cb(this.getState());
  }

  async triggerInstall(): Promise<'prompted' | 'ios-guide' | 'unsupported'> {
    if (this.deferredPrompt) {
      const promptEvt = this.deferredPrompt;
      this.deferredPrompt = null;
      await promptEvt.prompt();
      await promptEvt.userChoice.catch(() => {});
      this.notify();
      return 'prompted';
    }
    if (this.getState().isIOS) {
      return 'ios-guide';
    }
    return 'unsupported';
  }

  async toggleFullscreen(target: HTMLElement = document.documentElement): Promise<void> {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
    };
    const el = target as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void>;
    };

    try {
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        }
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (mode: string) => Promise<void>;
        };
        if (orient && typeof orient.lock === 'function') {
          orient.lock('landscape').catch(() => {});
        }
      }
    } catch {
      // Ignore fullscreen rejection when unsupported
    }
    this.notify();
  }

  setGameplayActive(active: boolean): void {
    this.gameplayActive = active;
    if (active) {
      void this.acquireWakeLock();
    } else {
      void this.releaseWakeLock();
    }
  }

  private registerServiceWorker(): void {
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      });
    }
  }

  private bindEvents(): void {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.deferredPrompt = e as BeforeInstallPromptEvent;
      this.notify();
    });

    window.addEventListener('appinstalled', () => {
      this.deferredPrompt = null;
      this.notify();
    });

    document.addEventListener('fullscreenchange', () => this.notify());
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.gameplayActive) {
        void this.acquireWakeLock();
      }
    });
  }

  private async acquireWakeLock(): Promise<void> {
    const nav = navigator as Navigator & {
      wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock || this.wakeLock) return;
    try {
      this.wakeLock = await nav.wakeLock.request('screen');
    } catch {
      // Wake lock unavailable or Low Power Mode active
    }
  }

  private async releaseWakeLock(): Promise<void> {
    if (!this.wakeLock) return;
    try {
      await this.wakeLock.release();
    } catch {
      // Ignore release failures
    }
    this.wakeLock = null;
  }

  private notify(): void {
    const state = this.getState();
    for (const cb of this.listeners) {
      cb(state);
    }
  }
}
