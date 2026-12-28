import type { AlienType, GameEvent } from './engine';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  drag: number;
  kind: 'spark' | 'smoke' | 'shard' | 'ring' | 'warp';
  angle: number;
  spin: number;
}

export interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface WarpTrail {
  fromX: number;
  toX: number;
  y: number;
  life: number;
  maxLife: number;
}

const ALIEN_COLORS: Record<AlienType, [string, string, string]> = {
  0: ['#fde047', '#f59e0b', '#38bdf8'],
  1: ['#fda4af', '#ef4444', '#f97316'],
  2: ['#86efac', '#22c55e', '#38bdf8'],
};

/**
 * Display-rate (60-120Hz) visual effects layer decoupled from canonical 25Hz simulation.
 */
export class VfxSystem {
  particles: Particle[] = [];
  shockwaves: Shockwave[] = [];
  floatingTexts: FloatingText[] = [];
  warpTrails: WarpTrail[] = [];

  shakeIntensity = 0;
  flashAlpha = 0;
  flashColor = '#ffffff';
  shieldPulse = 0;

  reset(): void {
    this.particles = [];
    this.shockwaves = [];
    this.floatingTexts = [];
    this.warpTrails = [];
    this.shakeIntensity = 0;
    this.flashAlpha = 0;
    this.shieldPulse = 0;
  }

  addShake(amount: number): void {
    this.shakeIntensity = Math.min(10, Math.max(this.shakeIntensity, amount));
  }

  addFlash(color: string, alpha: number): void {
    this.flashColor = color;
    this.flashAlpha = Math.max(this.flashAlpha, alpha);
  }

  emitSeekerExhaust(x: number, y: number): void {
    if (this.particles.length > 360) return;
    this.particles.push({
      x: x + (Math.random() - 0.5) * 3,
      y: y + 6,
      vx: (Math.random() - 0.5) * 18,
      vy: 30 + Math.random() * 25,
      size: 2.2 + Math.random() * 2.2,
      life: 0.24 + Math.random() * 0.14,
      maxLife: 0.38,
      color: Math.random() > 0.35 ? '#fb923c' : '#cbd5e1',
      drag: 0.94,
      kind: Math.random() > 0.5 ? 'smoke' : 'spark',
      angle: 0,
      spin: 0,
    });
  }

  handleEvent(ev: GameEvent): void {
    switch (ev.type) {
      case 'blaster':
        this.spawnMuzzleFlash(ev.x, ev.y, ev.tier === 3 ? '#fef08a' : ev.tier === 2 ? '#4ade80' : '#38bdf8');
        break;

      case 'laser':
        this.addShake(2.2);
        this.spawnMuzzleFlash(ev.x, ev.y, '#67e8f9', 10);
        break;

      case 'seeker':
        this.spawnMuzzleFlash(ev.x, ev.y, '#fb923c', 8);
        break;

      case 'bombLaunch':
        this.spawnMuzzleFlash(ev.x, ev.y, '#facc15', 8);
        break;

      case 'bombDetonate':
        this.addShake(6.5);
        this.addFlash('#fef08a', 0.22);
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 8,
          maxRadius: ev.maxDiameter * 0.62,
          life: 0.55,
          maxLife: 0.55,
          color: '#facc15',
          lineWidth: 3.5,
        });
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 4,
          maxRadius: ev.maxDiameter * 0.45,
          life: 0.4,
          maxLife: 0.4,
          color: '#ffffff',
          lineWidth: 2,
        });
        this.spawnBurst(ev.x, ev.y, 28, ['#ffffff', '#fef08a', '#fb923c', '#ef4444'], 140);
        break;

      case 'alienExplode': {
        const palette = ALIEN_COLORS[ev.alienType];
        this.addShake(3.2);
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 4,
          maxRadius: 34,
          life: 0.34,
          maxLife: 0.34,
          color: palette[0],
          lineWidth: 2.2,
        });
        this.spawnBurst(ev.x, ev.y, 24, ['#ffffff', palette[0], palette[1], palette[2]], 115);
        this.floatingTexts.push({
          x: ev.x,
          y: ev.y - 6,
          vy: -26,
          text: `+${ev.points}`,
          color: palette[0],
          life: 0.72,
          maxLife: 0.72,
        });
        break;
      }

      case 'playerExplode':
        this.addShake(8.5);
        this.addFlash('#ef4444', 0.32);
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 6,
          maxRadius: 68,
          life: 0.65,
          maxLife: 0.65,
          color: '#fb923c',
          lineWidth: 3.5,
        });
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 4,
          maxRadius: 46,
          life: 0.45,
          maxLife: 0.45,
          color: '#38bdf8',
          lineWidth: 2.2,
        });
        this.spawnBurst(ev.x, ev.y, 44, ['#ffffff', '#38bdf8', '#fb923c', '#ef4444'], 165);
        break;

      case 'pickup':
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 5,
          maxRadius: ev.isUpgrade ? 46 : 32,
          life: 0.42,
          maxLife: 0.42,
          color: ev.isUpgrade ? '#fde047' : '#4ade80',
          lineWidth: 2.2,
        });
        this.spawnBurst(
          ev.x,
          ev.y,
          ev.isUpgrade ? 22 : 14,
          ev.isUpgrade ? ['#ffffff', '#fde047', '#38bdf8'] : ['#ffffff', '#4ade80', '#38bdf8'],
          90,
        );
        break;

      case 'shieldAbsorb':
        this.shieldPulse = 1;
        this.spawnBurst(ev.x, ev.y, 10, ['#ffffff', '#7dd3fc', '#38bdf8'], 75);
        break;

      case 'teleportOut':
        this.spawnWarpSparks(ev.x, ev.y);
        break;

      case 'teleportIn':
        this.spawnWarpSparks(ev.x, ev.y);
        this.shockwaves.push({
          x: ev.x,
          y: ev.y,
          radius: 3,
          maxRadius: 36,
          life: 0.3,
          maxLife: 0.3,
          color: '#38bdf8',
          lineWidth: 2,
        });
        if (ev.brokeLockCount > 0) {
          this.floatingTexts.push({
            x: ev.x,
            y: ev.y - 24,
            vy: -22,
            text: 'LOCK BROKEN',
            color: '#7dd3fc',
            life: 0.65,
            maxLife: 0.65,
          });
        }
        break;

      case 'waveClear':
        if (ev.trackingUp || ev.depthUp) {
          this.addFlash('#f97316', 0.16);
        }
        break;

      case 'gameOver':
        break;
    }
  }

  addWarpTrail(fromX: number, toX: number, y: number): void {
    this.warpTrails.push({
      fromX,
      toX,
      y,
      life: 0.32,
      maxLife: 0.32,
    });
  }

  private spawnMuzzleFlash(x: number, y: number, color: string, count = 5): void {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
      const spd = 25 + Math.random() * 55;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 1.5 + Math.random() * 1.8,
        life: 0.12 + Math.random() * 0.1,
        maxLife: 0.22,
        color,
        drag: 0.9,
        kind: 'spark',
        angle: 0,
        spin: 0,
      });
    }
  }

  private spawnWarpSparks(x: number, y: number): void {
    for (let i = 0; i < 16; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 32,
        y: y + (Math.random() - 0.5) * 26,
        vx: (Math.random() - 0.5) * 35,
        vy: -55 + (Math.random() - 0.5) * 50,
        size: 1.5 + Math.random() * 2.2,
        life: 0.26 + Math.random() * 0.16,
        maxLife: 0.42,
        color: Math.random() > 0.3 ? '#38bdf8' : '#e0f2fe',
        drag: 0.92,
        kind: 'warp',
        angle: 0,
        spin: 0,
      });
    }
  }

  private spawnBurst(x: number, y: number, count: number, palette: string[], maxSpeed: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 22 + Math.random() * maxSpeed;
      const isShard = i % 4 === 0;
      const isSmoke = i % 5 === 0;
      const life = isSmoke ? 0.45 + Math.random() * 0.28 : 0.28 + Math.random() * 0.34;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: isSmoke ? 4 + Math.random() * 4 : isShard ? 2.4 + Math.random() * 2.2 : 1.5 + Math.random() * 2.2,
        life,
        maxLife: life,
        color: isSmoke ? '#475569' : palette[i % palette.length],
        drag: isSmoke ? 0.93 : 0.95,
        kind: isSmoke ? 'smoke' : isShard ? 'shard' : 'spark',
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 14,
      });
    }
  }

  update(dt: number): void {
    const clampedDt = Math.min(dt, 0.05);

    this.shakeIntensity = Math.max(0, this.shakeIntensity - clampedDt * 24);
    this.flashAlpha = Math.max(0, this.flashAlpha - clampedDt * 1.4);
    this.shieldPulse = Math.max(0, this.shieldPulse - clampedDt * 3.8);

    const dragPow = clampedDt * 60;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= clampedDt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const d = Math.pow(p.drag, dragPow);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * clampedDt;
      p.y += p.vy * clampedDt;
      p.angle += p.spin * clampedDt;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.life -= clampedDt;
      if (s.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - s.life / s.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      s.radius = s.maxRadius * eased;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= clampedDt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y += ft.vy * clampedDt;
    }

    for (let i = this.warpTrails.length - 1; i >= 0; i--) {
      const wt = this.warpTrails[i];
      wt.life -= clampedDt;
      if (wt.life <= 0) {
        this.warpTrails.splice(i, 1);
      }
    }
  }
}
