import './style.css';
import { SHIELD_MAX, STEP_MS, WORLD_H, WORLD_W } from './game/constants';
import { AlienInvasionEngine } from './game/engine';
import { ArcadeRenderer } from './game/renderer';
import { SoundEngine } from './game/audio';
import { VfxSystem } from './game/vfx';
import { InputManager } from './game/input';
import { PwaManager } from './game/pwa';
import { loadGameSprites } from './game/assets';

const HIGH_SCORE_KEY = 'alien_invasion_best_score_v1';

function loadBestScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

const SHIP_PIP_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M12 2L19 18L14 16L12 19L10 16L5 18L12 2Z"/></svg>`;

function renderLifePips(container: HTMLElement, totalShips: number): void {
  container.innerHTML = '';
  for (let i = 0; i < totalShips; i++) {
    const pip = document.createElement('span');
    pip.className = totalShips === 1 ? 'life-pip is-last' : 'life-pip';
    pip.innerHTML = SHIP_PIP_SVG;
    container.appendChild(pip);
  }
}

function setBootProgress(pct: number, statusText: string): void {
  const fillEl = document.getElementById('ai-boot-fill');
  const statusEl = document.getElementById('ai-boot-status');
  const pctEl = document.getElementById('ai-boot-pct');
  const clamped = Math.max(8, Math.min(100, Math.round(pct)));
  if (fillEl) {
    fillEl.style.transform = `scaleX(${(clamped / 100).toFixed(3)})`;
  }
  if (statusEl) {
    statusEl.textContent = statusText;
  }
  if (pctEl) {
    pctEl.textContent = `${String(clamped).padStart(2, '0')}%`;
  }
}

function dismissBootScreen(): void {
  const bootEl = document.getElementById('ai-boot-screen');
  if (!bootEl) return;
  setBootProgress(100, 'ORBITAL DEFENSE ONLINE · READY');
  window.setTimeout(() => {
    bootEl.classList.add('is-ready');
    window.setTimeout(() => {
      bootEl.remove();
    }, 460);
  }, 180);
}

function bootstrap(): void {
  setBootProgress(24, 'MOUNTING HD CANVAS CORE...');

  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  const stage = document.getElementById('stage') as HTMLElement;
  const cabinet = document.getElementById('game-cabinet') as HTMLElement;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Unable to initialize 2D canvas context');

  setBootProgress(52, 'LOADING WEAPON & WAVE MATRICES...');

  const engine = new AlienInvasionEngine();
  const renderer = new ArcadeRenderer();
  const vfx = new VfxSystem();
  const audio = new SoundEngine();
  const pwa = new PwaManager();

  let bestScore = loadBestScore();
  engine.highScore = bestScore;
  let runStartBest = bestScore;

  // Desktop / Portrait HUD elements
  const hudScore = document.getElementById('hud-score')!;
  const hudBest = document.getElementById('hud-best')!;
  const hudWave = document.getElementById('hud-wave')!;
  const hudThreat = document.getElementById('hud-threat')!;
  const hudLives = document.getElementById('hud-lives')!;

  const panelShield = document.getElementById('panel-shield')!;
  const hudShieldPct = document.getElementById('hud-shield-pct')!;
  const hudShieldBar = document.getElementById('hud-shield-bar') as HTMLElement;

  const slotBlaster = document.getElementById('slot-blaster')!;
  const hudBlasterTier = document.getElementById('hud-blaster-tier')!;
  const slotLaser = document.getElementById('slot-laser')!;
  const hudLaserAmmo = document.getElementById('hud-laser-ammo')!;
  const hudLaserTier = document.getElementById('hud-laser-tier')!;
  const slotSeeker = document.getElementById('slot-seeker')!;
  const hudSeekerAmmo = document.getElementById('hud-seeker-ammo')!;
  const hudSeekerTier = document.getElementById('hud-seeker-tier')!;
  const slotBomb = document.getElementById('slot-bomb')!;
  const hudBombAmmo = document.getElementById('hud-bomb-ammo')!;
  const hudBombTier = document.getElementById('hud-bomb-tier')!;
  const slotTeleport = document.getElementById('slot-teleport')!;
  const hudWarpStatus = document.getElementById('hud-warp-status')!;

  // Landscape Handheld Side-Wing elements
  const sideLeft = document.getElementById('side-left')!;
  const sideRight = document.getElementById('side-right')!;
  const steerPad = document.getElementById('steer-pad')!;
  const sideWave = document.getElementById('side-wave')!;
  const sideLives = document.getElementById('side-lives')!;
  const sideScore = document.getElementById('side-score')!;
  const sideBest = document.getElementById('side-best')!;
  const sideThreat = document.getElementById('side-threat')!;
  const sidePanelShield = document.getElementById('side-panel-shield')!;
  const sideShieldPct = document.getElementById('side-shield-pct')!;
  const sideShieldBar = document.getElementById('side-shield-bar') as HTMLElement;

  const padFire = document.getElementById('pad-fire')!;
  const sideBlasterMeta = document.getElementById('side-blaster-meta')!;
  const padLaser = document.getElementById('pad-laser')!;
  const sideLaserMeta = document.getElementById('side-laser-meta')!;
  const padSeeker = document.getElementById('pad-seeker')!;
  const sideSeekerMeta = document.getElementById('side-seeker-meta')!;
  const padBomb = document.getElementById('pad-bomb')!;
  const sideBombLabel = document.getElementById('side-bomb-label')!;
  const sideBombMeta = document.getElementById('side-bomb-meta')!;

  const sideBtnSound = document.getElementById('side-btn-sound')!;
  const sideIconSoundOn = document.getElementById('side-icon-sound-on')!;
  const sideIconSoundOff = document.getElementById('side-icon-sound-off')!;
  const sideBtnPause = document.getElementById('side-btn-pause')!;

  // Overlays & shared buttons
  const overlayTitle = document.getElementById('overlay-title')!;
  const overlayPause = document.getElementById('overlay-pause')!;
  const overlayGameover = document.getElementById('overlay-gameover')!;
  const gameoverScore = document.getElementById('gameover-score')!;
  const gameoverWaves = document.getElementById('gameover-waves')!;
  const gameoverKills = document.getElementById('gameover-kills')!;
  const gameoverBest = document.getElementById('gameover-best')!;
  const gameoverRecord = document.getElementById('gameover-record')!;

  const btnStart = document.getElementById('btn-start')!;
  const btnInstall = document.getElementById('btn-install')!;
  const iosInstallTip = document.getElementById('ios-install-tip')!;
  const versionTags = [
    document.getElementById('version-tag-title')!,
    document.getElementById('version-tag-pause')!,
  ];
  const refreshBtns = [
    document.getElementById('btn-refresh-title') as HTMLButtonElement,
    document.getElementById('btn-refresh-pause') as HTMLButtonElement,
  ];
  const btnResume = document.getElementById('btn-resume')!;
  const btnRestartPause = document.getElementById('btn-restart-pause')!;
  const btnPlayAgain = document.getElementById('btn-play-again')!;
  const btnSound = document.getElementById('btn-sound')!;
  const iconSoundOn = document.getElementById('icon-sound-on')!;
  const iconSoundOff = document.getElementById('icon-sound-off')!;
  const btnPause = document.getElementById('btn-pause')!;
  const btnFullscreen = document.getElementById('btn-fullscreen')!;
  const touchDeck = document.getElementById('touch-deck')!;

  setBootProgress(78, 'SYNCHRONIZING TELEMETRY & PWA CORE...');

  pwa.onChange((state) => {
    const showInstall = !state.isStandalone && (state.canInstallPrompt || state.isIOS);
    btnInstall.hidden = !showInstall;
    btnInstall.textContent = state.isIOS ? 'FULLSCREEN APP' : 'INSTALL APP';
    if (state.isStandalone) {
      iosInstallTip.hidden = true;
    }
    btnFullscreen.classList.toggle('is-active', state.isFullscreen);

    for (const tag of versionTags) {
      tag.textContent = state.build.label;
    }
    for (const btn of refreshBtns) {
      btn.classList.toggle('is-update-ready', state.updateAvailable);
      btn.classList.toggle('is-spinning', state.checkingUpdate);
      const labelEl = btn.querySelector('.refresh-label');
      if (labelEl) {
        labelEl.textContent = state.updateAvailable
          ? `UPDATE${state.remoteLabel ? ` · ${state.remoteLabel.split(' · ').pop()}` : ''}`
          : 'REFRESH';
      }
    }
  });

  btnInstall.addEventListener('click', () => {
    void pwa.triggerInstall().then((result) => {
      if (result === 'ios-guide') {
        iosInstallTip.hidden = !iosInstallTip.hidden;
      }
    });
  });

  for (const btn of refreshBtns) {
    btn.addEventListener('click', () => {
      void pwa.forceRefreshApp();
    });
  }

  function updateSoundButton(): void {
    iconSoundOn.hidden = !audio.enabled;
    iconSoundOff.hidden = audio.enabled;
    btnSound.classList.toggle('is-active', audio.enabled);
    sideIconSoundOn.hidden = !audio.enabled;
    sideIconSoundOff.hidden = audio.enabled;
    sideBtnSound.classList.toggle('is-active', audio.enabled);
  }

  function startNewRun(): void {
    audio.unlock();
    vfx.reset();
    runStartBest = bestScore;
    engine.start();
    syncHud(true);
  }

  const handleToggleSound = () => {
    audio.unlock();
    audio.toggle();
    updateSoundButton();
  };

  const handleTogglePause = () => {
    audio.unlock();
    if (engine.phase === 'playing' || engine.phase === 'paused') {
      engine.togglePause();
      syncHud(true);
    }
  };

  const input = new InputManager(engine, {
    onFirstInteraction: () => audio.unlock(),
    onToggleSound: handleToggleSound,
    onTogglePause: handleTogglePause,
  });

  input.bindTouchControls(touchDeck);
  input.bindTouchControls(sideLeft);
  input.bindTouchControls(sideRight);
  input.bindSteerPad(steerPad);

  // UI Button handlers
  btnStart.addEventListener('click', startNewRun);
  btnPlayAgain.addEventListener('click', startNewRun);
  btnRestartPause.addEventListener('click', startNewRun);
  btnResume.addEventListener('click', () => {
    audio.unlock();
    if (engine.phase === 'paused') {
      engine.togglePause();
      syncHud(true);
    }
  });

  btnSound.addEventListener('click', handleToggleSound);
  sideBtnSound.addEventListener('click', handleToggleSound);
  btnPause.addEventListener('click', handleTogglePause);
  sideBtnPause.addEventListener('click', handleTogglePause);

  btnFullscreen.addEventListener('click', () => {
    void pwa.toggleFullscreen(cabinet);
  });

  // High-DPI backing store resize observer
  function resizeCanvas(): void {
    const rect = stage.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.max(WORLD_W * 2, Math.round(rect.width * dpr));
    const targetH = Math.max(WORLD_H * 2, Math.round(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
  }

  const ro = new ResizeObserver(resizeCanvas);
  ro.observe(stage);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
  resizeCanvas();

  // Cached DOM state to minimize layout thrashing
  let lastPhase = '';
  let lastScore = -1;
  let lastBest = -1;
  let lastLevel = -1;
  let lastTracking = -1;
  let lastDepth = -1;
  let lastLives = -1;
  let lastShieldPct = -1;
  let lastShielding = false;

  function syncHud(force = false): void {
    if (engine.score > bestScore) {
      bestScore = engine.score;
      engine.highScore = bestScore;
      saveBestScore(bestScore);
    }

    if (force || engine.phase !== lastPhase) {
      lastPhase = engine.phase;
      pwa.setGameplayActive(engine.phase === 'playing');
      overlayTitle.hidden = engine.phase !== 'title';
      overlayPause.hidden = engine.phase !== 'paused';
      overlayGameover.hidden = engine.phase !== 'gameover';
      btnPause.classList.toggle('is-active', engine.phase === 'paused');
      sideBtnPause.classList.toggle('is-active', engine.phase === 'paused');

      if (engine.phase === 'gameover') {
        gameoverScore.textContent = engine.score.toLocaleString();
        gameoverWaves.textContent = String(engine.level);
        gameoverKills.textContent = String(engine.totalKills);
        gameoverBest.textContent = bestScore.toLocaleString();
        gameoverRecord.hidden = !(engine.score > runStartBest && engine.score > 0);
      }
    }

    if (force || engine.score !== lastScore) {
      lastScore = engine.score;
      const formatted = engine.score.toLocaleString();
      hudScore.textContent = formatted;
      sideScore.textContent = formatted;
    }

    if (force || bestScore !== lastBest) {
      lastBest = bestScore;
      const formatted = bestScore.toLocaleString();
      hudBest.textContent = formatted;
      sideBest.textContent = formatted;
    }

    if (force || engine.level !== lastLevel) {
      lastLevel = engine.level;
      const waveText = `WAVE ${engine.level + 1}`;
      hudWave.textContent = waveText;
      sideWave.textContent = waveText;
    }

    if (force || engine.tracking !== lastTracking || engine.depth !== lastDepth) {
      lastTracking = engine.tracking;
      lastDepth = engine.depth;
      if (engine.depth > 100) {
        const txt = `DEPTH +${engine.depth - 100}`;
        hudThreat.hidden = false;
        hudThreat.textContent = txt;
        sideThreat.hidden = false;
        sideThreat.textContent = txt;
      } else if (engine.tracking > 0) {
        const txt = `TRACKING L${engine.tracking}`;
        hudThreat.hidden = false;
        hudThreat.textContent = txt;
        sideThreat.hidden = false;
        sideThreat.textContent = txt;
      } else {
        hudThreat.hidden = true;
        sideThreat.hidden = true;
      }
    }

    const totalShips = engine.phase === 'gameover' ? 0 : engine.lives + 1;
    if (force || totalShips !== lastLives) {
      lastLives = totalShips;
      renderLifePips(hudLives, totalShips);
      renderLifePips(sideLives, totalShips);
    }

    const shieldPct = Math.round((engine.weapons.shield / SHIELD_MAX) * 100);
    const shielding = engine.isShielded();
    if (force || shieldPct !== lastShieldPct || shielding !== lastShielding) {
      lastShieldPct = shieldPct;
      lastShielding = shielding;
      const pctText = `${shieldPct}%`;
      const pctWidth = `${shieldPct}%`;
      hudShieldPct.textContent = pctText;
      hudShieldBar.style.width = pctWidth;
      sideShieldPct.textContent = pctText;
      sideShieldBar.style.width = pctWidth;

      panelShield.classList.toggle('is-shielding', shielding);
      panelShield.classList.toggle('is-low', shieldPct <= 25);
      sidePanelShield.classList.toggle('is-shielding', shielding);
      sidePanelShield.classList.toggle('is-low', shieldPct <= 25);

      slotBlaster.classList.toggle('is-locked', shielding);
      slotLaser.classList.toggle('is-locked', shielding);
      slotSeeker.classList.toggle('is-locked', shielding);
      slotBomb.classList.toggle('is-locked', shielding);
      padFire.classList.toggle('is-locked', shielding);
      padLaser.classList.toggle('is-locked', shielding);
      padSeeker.classList.toggle('is-locked', shielding);
      padBomb.classList.toggle('is-locked', shielding);
    }

    // Weapons telemetry (Desktop + Landscape Side Wings)
    const tier = engine.getBlasterTier();
    const blasterLabel = tier === 3 ? 'SPREAD' : tier === 2 ? 'TRIPLE' : 'SINGLE';
    hudBlasterTier.textContent = blasterLabel;
    sideBlasterMeta.textContent = blasterLabel;
    slotBlaster.classList.toggle('is-upgraded', tier > 1);

    const laserLvl = engine.getLaserLevel();
    hudLaserAmmo.textContent = String(engine.weapons.laser);
    hudLaserTier.textContent = `T${laserLvl}`;
    sideLaserMeta.textContent = `${engine.weapons.laser} · T${laserLvl}`;
    slotLaser.classList.toggle('is-empty', engine.weapons.laser === 0);
    slotLaser.classList.toggle('is-upgraded', laserLvl > 1);
    padLaser.classList.toggle('is-empty', engine.weapons.laser === 0);

    const seekerLvl = engine.getSeekerLevel();
    hudSeekerAmmo.textContent = String(engine.weapons.seeker);
    hudSeekerTier.textContent = `T${seekerLvl}`;
    sideSeekerMeta.textContent = `${engine.weapons.seeker} · T${seekerLvl}`;
    slotSeeker.classList.toggle('is-empty', engine.weapons.seeker === 0);
    slotSeeker.classList.toggle('is-upgraded', seekerLvl > 1);
    padSeeker.classList.toggle('is-empty', engine.weapons.seeker === 0);

    const bombArmed = engine.bomb.active && !engine.bomb.bursting;
    const bombLvl = engine.getBombLevel();
    hudBombAmmo.textContent = bombArmed ? 'ARMED' : String(engine.weapons.bomb);
    hudBombTier.textContent = bombArmed ? 'PRESS D' : `T${bombLvl}`;
    sideBombLabel.textContent = bombArmed ? 'DETONATE' : 'CLUSTER';
    sideBombMeta.textContent = bombArmed ? 'TAP NOW' : `${engine.weapons.bomb} · T${bombLvl}`;
    slotBomb.classList.toggle('is-empty', engine.weapons.bomb === 0 && !engine.bomb.active);
    slotBomb.classList.toggle('is-armed', bombArmed);
    slotBomb.classList.toggle('is-upgraded', bombLvl > 1);
    padBomb.classList.toggle('is-empty', engine.weapons.bomb === 0 && !engine.bomb.active);
    padBomb.classList.toggle('is-armed', bombArmed);

    hudWarpStatus.textContent = engine.teleport.active ? 'WARP' : 'READY';
    slotTeleport.classList.toggle('is-armed', engine.teleport.active);
  }

  updateSoundButton();
  syncHud(true);

  // Preload photorealistic ship sprites & Earth backdrop while updating boot progress bar
  void loadGameSprites((loaded, total) => {
    const pct = 78 + Math.round((loaded / total) * 20);
    setBootProgress(pct, `LOADING SPACECRAFT HULLS (${loaded}/${total})...`);
  }).then((sprites) => {
    renderer.setSprites(sprites);
    renderer.render(ctx, engine, vfx, 1, 0);
    dismissBootScreen();
  });

  // Main fixed-timestep simulation + smooth display-rate rendering loop
  let lastTime = performance.now();
  let accumulator = 0;

  function loop(now: number): void {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const frameDt = Math.min(rawDt, 0.1);

    input.pollGamepad();

    accumulator += frameDt * 1000;
    let stepped = false;

    while (accumulator >= STEP_MS) {
      engine.step();
      accumulator -= STEP_MS;
      stepped = true;

      const events = engine.drainEvents();
      for (const ev of events) {
        if (ev.type === 'teleportIn') {
          vfx.addWarpTrail(engine.teleport.originX + 20, ev.x, ev.y);
        }
        vfx.handleEvent(ev);
        audio.handleEvent(ev);
      }
    }

    // Continuous 60fps missile exhaust smoke while seeker is flying
    if (engine.phase === 'playing' && engine.seeker.active) {
      vfx.emitSeekerExhaust(engine.seeker.x, engine.seeker.y);
    }

    if (engine.phase !== 'paused') {
      vfx.update(frameDt);
    }

    if (stepped) {
      syncHud(false);
    }

    const alpha = engine.phase === 'paused' ? 1 : Math.min(1, accumulator / STEP_MS);
    renderer.render(ctx!, engine, vfx, alpha, engine.phase === 'paused' ? 0 : frameDt);

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

bootstrap();
