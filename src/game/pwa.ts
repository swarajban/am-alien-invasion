export interface BuildInfo {
  version: string;
  gitSha: string;
  buildTime: string;
  buildId: string;
  label: string;
}

export interface PwaState {
  isStandalone: boolean;
  isIOS: boolean;
  canInstallPrompt: boolean;
  canFullscreen: boolean;
  isFullscreen: boolean;
  build: BuildInfo;
  updateAvailable: boolean;
  remoteLabel: string | null;
  checkingUpdate: boolean;
}

interface RemoteVersionPayload {
  version?: string;
  gitSha?: string;
  buildId?: string;
  buildTime?: string;
  label?: string;
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface WakeLockSentinelLike {
  release(): Promise<void>;
}

function getBuildInfo(): BuildInfo {
  const version = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0';
  const gitSha = typeof __APP_GIT_SHA__ !== 'undefined' ? __APP_GIT_SHA__ : 'dev';
  const buildTime = typeof __APP_BUILD_TIME__ !== 'undefined' ? __APP_BUILD_TIME__ : '';
  const buildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : `${version}-${gitSha}`;
  return {
    version,
    gitSha,
    buildTime,
    buildId,
    label: `v${version} · ${gitSha}`,
  };
}

/**
 * Manages Service Worker registration, live Vercel build update checks (/version.json),
 * 1-tap cache-clearing refresh for iOS PWAs, install prompts, Screen Wake Lock,
 * and fullscreen orientation lock.
 */
export class PwaManager {
  private readonly buildInfo: BuildInfo;
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private wakeLock: WakeLockSentinelLike | null = null;
  private readonly listeners: Array<(state: PwaState) => void> = [];
  private gameplayActive = false;
  private updateAvailable = false;
  private remoteLabel: string | null = null;
  private checkingUpdate = false;
  private lastCheckAt = 0;

  constructor() {
    this.buildInfo = getBuildInfo();
    this.cleanCacheBustQueryParam();
    this.registerServiceWorker();
    this.bindEvents();
    // Initial background update check shortly after launch
    window.setTimeout(() => {
      void this.checkForUpdate(false);
    }, 2200);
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
      build: this.buildInfo,
      updateAvailable: this.updateAvailable,
      remoteLabel: this.remoteLabel,
      checkingUpdate: this.checkingUpdate,
    };
  }

  onChange(cb: (state: PwaState) => void): void {
    this.listeners.push(cb);
    cb(this.getState());
  }

  /**
   * Fetches /version.json bypassing all caches to detect whether a newer Vercel build is live.
   */
  async checkForUpdate(manual = false): Promise<boolean> {
    if (window.location.protocol === 'file:') return false;
    const now = Date.now();
    if (!manual && now - this.lastCheckAt < 12000) return this.updateAvailable;
    this.lastCheckAt = now;

    if (manual) {
      this.checkingUpdate = true;
      this.notify();
    }

    try {
      const res = await fetch(`/version.json?t=${now}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (res.ok) {
        const data = (await res.json()) as RemoteVersionPayload;
        if (data.buildId && data.buildId !== this.buildInfo.buildId) {
          this.updateAvailable = true;
          this.remoteLabel =
            data.label ||
            (data.version && data.gitSha ? `v${data.version} · ${data.gitSha}` : 'NEW BUILD');
        } else if (data.gitSha && data.gitSha !== this.buildInfo.gitSha) {
          this.updateAvailable = true;
          this.remoteLabel =
            data.label || `v${data.version ?? this.buildInfo.version} · ${data.gitSha}`;
        } else {
          this.updateAvailable = false;
          this.remoteLabel = null;
        }
      }
    } catch {
      // Offline or unavailable
    } finally {
      this.checkingUpdate = false;
      this.notify();
    }

    return this.updateAvailable;
  }

  /**
   * Clears PWA caches, updates the Service Worker, and hard-reloads the latest build
   * in 1 tap without needing to swipe-kill the iOS Home Screen app.
   */
  async forceRefreshApp(): Promise<void> {
    this.checkingUpdate = true;
    this.notify();

    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations().catch(() => []);
        for (const reg of regs) {
          try {
            reg.active?.postMessage({ type: 'CLEAR_CACHES' });
            await reg.update();
          } catch {
            // Ignore SW update failure
          }
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys().catch(() => []);
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
    } catch {
      // Continue straight to cache-busted reload
    }

    try {
      const url = new URL(window.location.href);
      url.searchParams.set('_upd', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.reload();
    }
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

  private cleanCacheBustQueryParam(): void {
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('_upd')) {
        url.searchParams.delete('_upd');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    } catch {
      // Ignore history errors
    }
  }

  private registerServiceWorker(): void {
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('/sw.js', { updateViaCache: 'none' })
          .then((reg) => {
            reg.addEventListener('updatefound', () => {
              const installing = reg.installing;
              if (!installing) return;
              installing.addEventListener('statechange', () => {
                if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                  void this.checkForUpdate(false);
                }
              });
            });
          })
          .catch(() => {});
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
      if (!document.hidden) {
        if (this.gameplayActive) {
          void this.acquireWakeLock();
        }
        void this.checkForUpdate(false);
      }
    });
    window.addEventListener('pageshow', () => {
      void this.checkForUpdate(false);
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
