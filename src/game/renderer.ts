import { PLAYER_Y, SHIELD_MAX, WORLD_H, WORLD_W } from './constants';
import type { GameSprites } from './assets';
import type { Alien, AlienInvasionEngine } from './engine';
import type { VfxSystem } from './vfx';

interface BgStar {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  tint: string;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * High-DPI cinematic Star Wars / ILM-inspired renderer over the canonical 400 x 350
 * playfield. Uses photorealistic studio-lit spacecraft sprites layered with dynamic
 * 60-120fps additive engine plumes, turbolaser bloom, deflector shields, and Earth horizon.
 */
export class ArcadeRenderer {
  private readonly bgStars: BgStar[];
  private sprites: GameSprites | null = null;
  private time = 0;
  private smoothTilt = 0;
  private smoothParallax = 0;

  constructor() {
    const tints = ['#ffffff', '#e0f2fe', '#fef3c7', '#cbd5e1'];
    this.bgStars = Array.from({ length: 68 }, (_, i) => ({
      x: (i * 73.13 + 17) % WORLD_W,
      y: (i * 41.79 + 9) % (WORLD_H - 64),
      r: 0.35 + (i % 4) * 0.22,
      alpha: 0.22 + ((i * 19) % 10) * 0.055,
      phase: i * 1.17,
      tint: tints[i % tints.length],
    }));
  }

  setSprites(sprites: GameSprites): void {
    this.sprites = sprites;
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    vfx: VfxSystem,
    alpha: number,
    dt: number,
  ): void {
    this.time += dt;

    // Smooth visual banking & subtle backdrop parallax (purely cosmetic; zero sim impact)
    const targetTilt = engine.dying ? 0 : engine.moveDir;
    const tiltBlend = Math.min(1, dt * 14);
    this.smoothTilt += (targetTilt - this.smoothTilt) * tiltBlend;

    const pxNorm = (lerp(engine.prevX, engine.x, alpha) - 180) / 180;
    this.smoothParallax += (pxNorm - this.smoothParallax) * Math.min(1, dt * 6);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Scale logical 400x350 playfield to current canvas backing store
    const scaleX = ctx.canvas.width / WORLD_W;
    const scaleY = ctx.canvas.height / WORLD_H;
    ctx.scale(scaleX, scaleY);

    // Subtle micro screen-shake
    if (vfx.shakeIntensity > 0.1) {
      const sx = (Math.random() - 0.5) * vfx.shakeIntensity;
      const sy = (Math.random() - 0.5) * vfx.shakeIntensity;
      ctx.translate(sx, sy);
    }

    this.drawSpaceBackdrop(ctx, engine, alpha);

    if (engine.phase !== 'title') {
      this.drawWarpTrails(ctx, vfx);
      this.drawPickup(ctx, engine, alpha);
      this.drawLaser(ctx, engine, alpha);
      this.drawBlasterShots(ctx, engine, alpha);
      this.drawSeeker(ctx, engine, alpha);
      this.drawClusterBomb(ctx, engine, alpha);
      this.drawEnemyShots(ctx, engine, alpha);
      this.drawAliens(ctx, engine, alpha);
      this.drawPlayer(ctx, engine, vfx, alpha);
      this.drawVfx(ctx, vfx);
      this.drawInCanvasBanner(ctx, engine);
    } else {
      this.drawAttractShowcase(ctx);
    }

    // Impact screen flash
    if (vfx.flashAlpha > 0.005) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = vfx.flashAlpha;
      ctx.fillStyle = vfx.flashColor;
      ctx.fillRect(-10, -10, WORLD_W + 20, WORLD_H + 20);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawSpaceBackdrop(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    alpha: number,
  ): void {
    const earthImg = this.sprites?.earthBackdrop ?? null;

    if (earthImg) {
      // Subtle horizontal orbital parallax (+/- 5px) keeping edges covered
      const ox = -6 - this.smoothParallax * 5;
      ctx.drawImage(earthImg, ox, -4, WORLD_W + 12, WORLD_H + 8);
      // Slight atmospheric vignette for high projectile & ship readability
      const vig = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      vig.addColorStop(0, 'rgba(2, 4, 10, 0.34)');
      vig.addColorStop(0.68, 'rgba(2, 4, 10, 0.08)');
      vig.addColorStop(1, 'rgba(2, 8, 18, 0.18)');
      ctx.fillStyle = vig;
      ctx.fillRect(-10, -10, WORLD_W + 20, WORLD_H + 20);
    } else {
      const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
      sky.addColorStop(0, '#02040a');
      sky.addColorStop(0.75, '#071020');
      sky.addColorStop(1, '#0e2948');
      ctx.fillStyle = sky;
      ctx.fillRect(-10, -10, WORLD_W + 20, WORLD_H + 20);
    }

    // Subtle twinkling deep-field stars in upper void
    for (const st of this.bgStars) {
      const twinkle = 0.6 + 0.4 * Math.sin(this.time * 2.2 + st.phase);
      ctx.globalAlpha = st.alpha * twinkle;
      ctx.fillStyle = st.tint;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parallax scrolling foreground star streaks synced with simulation
    for (const s of engine.stars) {
      const y = s.y < s.prevY ? s.y : lerp(s.prevY, s.y, alpha);
      const streak = s.speed * 1.45;
      ctx.globalAlpha = 0.26 + s.depth * 0.48;
      ctx.strokeStyle = s.speed >= 4 ? '#bae6fd' : '#e2e8f0';
      ctx.lineWidth = s.speed >= 4 ? 1.05 : 0.7;
      ctx.beginPath();
      ctx.moveTo(s.x, y - streak);
      ctx.lineTo(s.x, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawAttractShowcase(ctx: CanvasRenderingContext2D): void {
    const t = this.time;
    const positions = [
      { x: 64 + Math.sin(t * 1.0) * 16, y: 66 + Math.cos(t * 1.3) * 7, type: 0 as const, bank: Math.cos(t * 1.0) * 0.4 },
      { x: 180 + Math.cos(t * 0.9) * 20, y: 48 + Math.sin(t * 1.2) * 6, type: 1 as const, bank: -Math.sin(t * 0.9) * 0.5 },
      { x: 296 + Math.sin(t * 1.1 + 1) * 16, y: 66 + Math.cos(t * 1.0 + 1) * 7, type: 2 as const, bank: Math.cos(t * 1.1 + 1) * 0.35 },
    ];
    for (const p of positions) {
      this.drawAlienSprite(ctx, p.x, p.y, p.type, Math.floor(t * 5) % 4, p.bank);
    }
    const px = 180 + Math.sin(t * 0.75) * 34;
    const pTilt = Math.cos(t * 0.75) * 0.45;
    this.drawPlayerShipSprite(ctx, px, PLAYER_Y, pTilt, 2, false, false);
  }

  private drawWarpTrails(ctx: CanvasRenderingContext2D, vfx: VfxSystem): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const wt of vfx.warpTrails) {
      const ratio = wt.life / wt.maxLife;
      const grad = ctx.createLinearGradient(wt.fromX, wt.y, wt.toX, wt.y);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.5, `rgba(125, 211, 252, ${ratio * 0.65})`);
      grad.addColorStop(1, `rgba(255, 255, 255, ${ratio * 0.95})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 7 * ratio;
      ctx.beginPath();
      ctx.moveTo(wt.fromX, wt.y);
      ctx.lineTo(wt.toX, wt.y);
      ctx.stroke();

      // Secondary crisp hyperspace filament
      ctx.strokeStyle = `rgba(224, 242, 254, ${ratio * 0.85})`;
      ctx.lineWidth = 1.6 * ratio;
      ctx.beginPath();
      ctx.moveTo(wt.fromX, wt.y);
      ctx.lineTo(wt.toX, wt.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    vfx: VfxSystem,
    alpha: number,
  ): void {
    if (engine.dying) return;

    const px = lerp(engine.prevX, engine.x, alpha);
    const tier = engine.getBlasterTier();
    const shielded = engine.isShielded();
    const invinc = engine.invincible > 0;

    ctx.save();

    // Hyperspace teleport phase-dissolve animation
    if (engine.teleport.active) {
      const phase = engine.teleport.frame / 3;
      const sx = Math.max(0.08, 1 - phase * 0.85);
      const sy = 1 + phase * 0.65;
      const cx = px + 20;
      const cy = PLAYER_Y + 20;

      ctx.globalAlpha = Math.max(0.18, 1 - phase * 0.75);
      ctx.translate(cx, cy);
      ctx.scale(sx, sy);
      ctx.translate(-cx, -cy);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const beam = ctx.createLinearGradient(cx - 16, cy - 42, cx + 16, cy + 42);
      beam.addColorStop(0, 'rgba(56, 189, 248, 0)');
      beam.addColorStop(0.5, `rgba(186, 230, 253, ${0.6 * phase})`);
      beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(cx - 14, cy - 42, 28, 84);
      ctx.restore();
    }

    this.drawPlayerShipSprite(ctx, px, PLAYER_Y, this.smoothTilt, tier, shielded, invinc);

    // Invincibility holographic pulse ring
    if (invinc && !engine.teleport.active) {
      const cx = px + 20;
      const cy = PLAYER_Y + 20;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 18);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.38 + pulse * 0.45})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.lineDashOffset = -this.time * 34;
      ctx.beginPath();
      ctx.arc(cx, cy, 26.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Deflector Shield Energy Dome
    if (shielded) {
      const cx = px + 20;
      const cy = PLAYER_Y + 19;
      const charge = engine.weapons.shield / SHIELD_MAX;
      const low = charge < 0.25;
      const baseColor = low ? '248, 113, 113' : '56, 189, 248';
      const ripple = vfx.shieldPulse;
      const shimmer = 0.82 + 0.18 * Math.sin(this.time * 24);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const domeGrad = ctx.createRadialGradient(cx, cy - 5, 5, cx, cy, 29);
      domeGrad.addColorStop(0, `rgba(${baseColor}, ${0.05 + ripple * 0.18})`);
      domeGrad.addColorStop(0.68, `rgba(${baseColor}, ${(0.18 + ripple * 0.28) * shimmer})`);
      domeGrad.addColorStop(0.93, `rgba(${baseColor}, ${(0.62 + ripple * 0.35) * shimmer})`);
      domeGrad.addColorStop(1, `rgba(${baseColor}, 0)`);
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 29, 0, Math.PI * 2);
      ctx.fill();

      // Rotating hexagonal deflector matrix
      ctx.strokeStyle = `rgba(${low ? '254, 202, 202' : '186, 230, 253'}, ${(0.68 + ripple * 0.32) * shimmer})`;
      ctx.lineWidth = 1.5 + ripple * 1.4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + this.time * 1.8;
        const hx = cx + Math.cos(a) * 26.5;
        const hy = cy + Math.sin(a) * 26.5;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();

      // Charge arc indicator around dome perimeter
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = low ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(cx, cy, 30.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPlayerShipSprite(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tiltFactor: number,
    tier: 1 | 2 | 3,
    shielded: boolean,
    invinc: boolean,
  ): void {
    const cx = x + 20;
    const cy = y + 20;
    const bankAngle = tiltFactor * 0.1;
    const bankScaleX = 1 - Math.abs(tiltFactor) * 0.07;
    const flicker = 0.85 + 0.15 * Math.sin(this.time * 62) + Math.abs(tiltFactor) * 0.25;
    const flameLen = 11 * flicker;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(bankAngle);
    ctx.scale(bankScaleX, 1);

    // 1. Volumetric Twin Ion Engine Afterburners (drawn behind exhaust nozzles)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const ex of [-5.8, 5.8]) {
      // Soft radial engine bloom
      const bloom = ctx.createRadialGradient(ex, 19.5, 1, ex, 21.5, 12 * flicker);
      bloom.addColorStop(0, 'rgba(224, 242, 254, 0.95)');
      bloom.addColorStop(0.35, 'rgba(56, 189, 248, 0.65)');
      bloom.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(ex, 21, 12 * flicker, 0, Math.PI * 2);
      ctx.fill();

      // Focused blue-white Mach diamond exhaust cone
      const cone = ctx.createLinearGradient(ex, 18, ex, 19 + flameLen);
      cone.addColorStop(0, '#ffffff');
      cone.addColorStop(0.38, '#7dd3fc');
      cone.addColorStop(0.78, 'rgba(14, 165, 233, 0.65)');
      cone.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(ex - 2.9, 18);
      ctx.lineTo(ex + 2.9, 18);
      ctx.lineTo(ex, 19.5 + flameLen);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 2. Photorealistic ILM Starfighter Sprite
    const img = this.sprites?.player ?? null;
    if (img) {
      // Subtle ambient space drop-glow so hull pops crisply over Earth clouds
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
      const drawSize = 48;
      ctx.drawImage(img, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    } else {
      // Fallback silhouette while sprite loads
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(0, -19);
      ctx.lineTo(18, 12);
      ctx.lineTo(-18, 12);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Live Weapon Charge Emitters on Wingtip Cannons (visually communicates Blaster Tier!)
    if (!shielded) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.75 + 0.25 * Math.sin(this.time * 18);

      // Wingtip laser cannon charge tips for Triple / Spreader
      if (tier >= 2) {
        const tipColor = tier === 3 ? '250, 204, 21' : '74, 222, 128';
        for (const wx of [-17.5, 17.5]) {
          const g = ctx.createRadialGradient(wx, -6.5, 0.5, wx, -6.5, 5.5);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.45, `rgba(${tipColor}, ${0.85 * pulse})`);
          g.addColorStop(1, `rgba(${tipColor}, 0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(wx, -6.5, 5.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Extra golden overcharge glint on forward nose prongs for 5-Shot Spreader
      if (tier === 3) {
        for (const nx of [-3.2, 3.2]) {
          const g = ctx.createRadialGradient(nx, -20, 0.5, nx, -20, 5);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.5, `rgba(250, 204, 21, ${0.9 * pulse})`);
          g.addColorStop(1, 'rgba(250, 204, 21, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(nx, -20, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Subtle golden invincibility rim tint on canopy
    if (invinc) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const invGlow = ctx.createRadialGradient(0, -3, 1, 0, -3, 12);
      invGlow.addColorStop(0, 'rgba(254, 240, 138, 0.35)');
      invGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = invGlow;
      ctx.beginPath();
      ctx.arc(0, -3, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawAliens(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    alpha: number,
  ): void {
    const lockedTarget = engine.seeker.active ? engine.seeker.target : -1;

    for (let i = 0; i < engine.aliens.length; i++) {
      const a = engine.aliens[i];
      if (a.dead) continue;

      if (a.exploding) {
        this.drawAlienExplosionFlash(ctx, a);
        continue;
      }

      const ax = lerp(a.prevX, a.x, alpha);
      const ay = lerp(a.prevY, a.y, alpha);
      const bank = (a.vx * a.dx) / 10;

      this.drawAlienSprite(ctx, ax, ay, a.type, a.frame, bank);

      if (i === lockedTarget) {
        this.drawTargetReticle(ctx, ax + 20, ay + 20);
      }
    }
  }

  private drawAlienExplosionFlash(ctx: CanvasRenderingContext2D, a: Alien): void {
    const progress = a.explosion / 24;
    if (progress > 0.55) return;
    const r = 12 + progress * 46;
    const opacity = (1 - progress / 0.55) * 0.95;
    const cx = a.x + 20;
    const cy = a.y + 20;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    // Planck-blackbody pyrotechnic flash: white-hot core -> molten gold -> deep crimson ember
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
    grad.addColorStop(0.28, `rgba(254, 240, 138, ${opacity * 0.9})`);
    grad.addColorStop(0.58, `rgba(249, 115, 22, ${opacity * 0.7})`);
    grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawAlienSprite(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    type: 0 | 1 | 2,
    frame: number,
    bank = 0,
  ): void {
    const cx = x + 20;
    const cy = y + 20;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 9 + frame * 1.4);
    const sprite = this.sprites?.aliens[type] ?? null;

    ctx.save();
    ctx.translate(cx, cy);

    // Subtle organic banking tilt in flight direction (preserves menacing top-down silhouette)
    const tilt = type === 1 ? -bank * 0.14 : -bank * 0.06;
    const scaleX = 1 - Math.abs(bank) * (type === 1 ? 0.07 : 0.03);
    ctx.rotate(tilt);
    ctx.scale(scaleX, 1);

    // Subtle rear engine glow for TIE-style Viper & Cruiser
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (type === 1) {
      const eng = ctx.createRadialGradient(0, -16, 1, 0, -17, 9);
      eng.addColorStop(0, `rgba(255, 220, 220, ${0.55 + pulse * 0.25})`);
      eng.addColorStop(0.45, `rgba(239, 68, 68, ${0.4 + pulse * 0.2})`);
      eng.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = eng;
      ctx.beginPath();
      ctx.arc(0, -17, 9, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 2) {
      const eng = ctx.createRadialGradient(0, -18, 1, 0, -19, 10);
      eng.addColorStop(0, `rgba(167, 243, 208, ${0.5 + pulse * 0.25})`);
      eng.addColorStop(0.5, `rgba(16, 185, 129, ${0.35 + pulse * 0.2})`);
      eng.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = eng;
      ctx.beginPath();
      ctx.arc(0, -19, 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (sprite) {
      const drawSize = type === 2 ? 48 : 45;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetY = 3;
      ctx.drawImage(sprite, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    } else {
      ctx.fillStyle = type === 0 ? '#f59e0b' : type === 1 ? '#ef4444' : '#10b981';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Live additive-blended reactor/optic emissives so every ship feels powered & alive
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (type === 0) {
      // Saucer molten amber central reactor pulse
      const core = ctx.createRadialGradient(0, 0, 0.5, 0, 0, 9.5 + pulse * 2.5);
      core.addColorStop(0, `rgba(255, 251, 235, ${0.55 + pulse * 0.35})`);
      core.addColorStop(0.45, `rgba(245, 158, 11, ${0.42 + pulse * 0.25})`);
      core.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 1) {
      // Viper crimson cockpit optic + dual forward fang laser tips
      const eye = ctx.createRadialGradient(0, 1.5, 0.5, 0, 1.5, 7.5 + pulse * 2);
      eye.addColorStop(0, `rgba(254, 202, 202, ${0.5 + pulse * 0.35})`);
      eye.addColorStop(0.5, `rgba(239, 68, 68, ${0.45 + pulse * 0.25})`);
      eye.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = eye;
      ctx.beginPath();
      ctx.arc(0, 1.5, 9.5, 0, Math.PI * 2);
      ctx.fill();

      for (const fx of [-13.5, 13.5]) {
        const tip = ctx.createRadialGradient(fx, 19, 0.5, fx, 19, 4.5);
        tip.addColorStop(0, '#ffffff');
        tip.addColorStop(0.45, `rgba(239, 68, 68, ${0.75 + pulse * 0.25})`);
        tip.addColorStop(1, 'rgba(239, 68, 68, 0)');
        ctx.fillStyle = tip;
        ctx.beginPath();
        ctx.arc(fx, 19, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Dreadnought emerald-teal central plasma reactor & side vents
      const core = ctx.createRadialGradient(0, -4, 0.5, 0, -4, 9.5 + pulse * 2.5);
      core.addColorStop(0, `rgba(236, 253, 245, ${0.55 + pulse * 0.35})`);
      core.addColorStop(0.45, `rgba(45, 212, 191, ${0.48 + pulse * 0.25})`);
      core.addColorStop(1, 'rgba(16, 185, 129, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, -4, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();
  }

  private drawTargetReticle(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    const r = 24 + Math.sin(this.time * 16) * 2.2;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 2.6);
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.92)';
    ctx.lineWidth = 1.5;

    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(r - 6, -r);
      ctx.lineTo(r, -r);
      ctx.lineTo(r, -r + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBlasterShots(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    alpha: number,
  ): void {
    const tier = engine.getBlasterTier();
    const haloColor =
      tier === 3
        ? 'rgba(250, 204, 21, 0.85)'
        : tier === 2
          ? 'rgba(34, 197, 94, 0.88)'
          : 'rgba(56, 189, 248, 0.9)';

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (const s of engine.shots) {
      if (!s.active) continue;
      const sx = lerp(s.prevX, s.x, alpha);
      const sy = lerp(s.prevY, s.y, alpha);

      // Outer Star Wars laser bolt plasma bloom
      const outer = ctx.createLinearGradient(sx, sy - 8, sx, sy + 14);
      outer.addColorStop(0, haloColor);
      outer.addColorStop(0.5, haloColor);
      outer.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.strokeStyle = outer;
      ctx.lineWidth = tier === 3 ? 6.5 : 5.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6);
      ctx.lineTo(sx, sy + 13);
      ctx.stroke();

      // White-hot inner plasma core rod
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 6);
      ctx.lineTo(sx, sy + 7);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawLaser(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    alpha: number,
  ): void {
    if (!engine.laser.active) return;

    const l = engine.laser;
    const yTop = lerp(l.prevY, l.y, alpha);
    const yBottom = l.attached ? PLAYER_Y : yTop + l.length;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    // Wide volumetric outer turbolaser sheath
    ctx.strokeStyle = 'rgba(14, 165, 233, 0.38)';
    ctx.lineWidth = 15;
    ctx.beginPath();
    ctx.moveTo(l.x, yTop);
    ctx.lineTo(l.x, yBottom);
    ctx.stroke();

    // High-intensity cyan plasma tube
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(l.x, yTop);
    ctx.lineTo(l.x, yBottom);
    ctx.stroke();

    // Incandescent white-hot center lance
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(l.x, yTop);
    ctx.lineTo(l.x, yBottom);
    ctx.stroke();

    // Energy plasma rings crackling up the beam
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.lineWidth = 1.3;
    for (let ny = yTop + 7; ny < yBottom - 4; ny += 15) {
      const w = 5.5 + Math.sin(this.time * 48 + ny * 0.22) * 2.2;
      ctx.beginPath();
      ctx.moveTo(l.x - w, ny);
      ctx.lineTo(l.x + w, ny);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawSeeker(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    alpha: number,
  ): void {
    if (!engine.seeker.active) return;
    const s = engine.seeker;
    const sx = lerp(s.prevX, s.x, alpha);
    const sy = lerp(s.prevY, s.y, alpha);
    const dx = s.x - s.prevX;
    const angle = Math.atan2(dx, 12) * 0.72;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);

    // Proton torpedo blazing thruster glow
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 7, 1, 0, 9, 12);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.4, 'rgba(251, 146, 60, 0.85)');
    glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 8, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Metallic concussion missile fins & hull
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(-6, 6.5);
    ctx.lineTo(-2, 0.5);
    ctx.lineTo(2, 0.5);
    ctx.lineTo(6, 6.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(3, -1);
    ctx.lineTo(2.4, 6);
    ctx.lineTo(-2.4, 6);
    ctx.lineTo(-3, -1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(2.6, -3);
    ctx.lineTo(-2.6, -3);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawClusterBomb(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    alpha: number,
  ): void {
    if (!engine.bomb.active) return;
    const b = engine.bomb;

    ctx.save();
    if (!b.bursting) {
      const by = lerp(b.prevY, b.y, alpha);
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 26);

      // Thermal detonator armed field ring
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.34 + pulse * 0.3})`;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(b.x, by, 14 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Volumetric core glow
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const aura = ctx.createRadialGradient(b.x, by, 1, b.x, by, 15);
      aura.addColorStop(0, '#ffffff');
      aura.addColorStop(0.4, 'rgba(250, 204, 21, 0.85)');
      aura.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(b.x, by, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Metallic detonator casing
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(b.x, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(b.x, by, 2.2, 0, Math.PI * 2);
      ctx.fill();

      if (b.released) {
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(254, 240, 138, 0.95)';
        ctx.textAlign = 'center';
        ctx.fillText('D', b.x, by - 12);
      }
    } else {
      // Seismic Charge / Thermal Detonator expanding shockwave
      const d = lerp(b.prevDiameter, b.diameter, alpha);
      const r = d / 2;
      const lifeRatio = Math.max(0, 1 - d / (b.max + 5));

      ctx.globalCompositeOperation = 'lighter';
      const blast = ctx.createRadialGradient(b.x, b.y, r * 0.1, b.x, b.y, r);
      blast.addColorStop(0, `rgba(255, 255, 255, ${0.52 * lifeRatio})`);
      blast.addColorStop(0.4, `rgba(250, 204, 21, ${0.42 * lifeRatio})`);
      blast.addColorStop(0.76, `rgba(249, 115, 22, ${0.52 * lifeRatio})`);
      blast.addColorStop(0.95, `rgba(56, 189, 248, ${0.48 * lifeRatio})`);
      blast.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = blast;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Razor-bright shockwave edge ring (matches exact hit radius!)
      ctx.strokeStyle = b.flash ? '#ffffff' : '#fde047';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Inner cyan seismic harmonic ring
      ctx.strokeStyle = `rgba(125, 211, 252, ${0.75 * lifeRatio})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.78, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawEnemyShots(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    alpha: number,
  ): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';

    for (const a of engine.aliens) {
      if (!a.firing) continue;
      const sx = lerp(a.prevShotX, a.shotX, alpha);
      const sy = lerp(a.prevShotY, a.shotY, alpha);
      const homing = engine.tracking > 0 && !a.lostTrack;

      const tailLen = homing ? 16 : 11;
      // Outer Imperial Crimson / Amber turbolaser halo
      const halo = ctx.createLinearGradient(sx, sy - tailLen, sx, sy + 4);
      halo.addColorStop(0, 'rgba(239, 68, 68, 0)');
      halo.addColorStop(0.55, homing ? 'rgba(239, 68, 68, 0.9)' : 'rgba(249, 115, 22, 0.75)');
      halo.addColorStop(1, homing ? '#fca5a5' : '#fde68a');

      ctx.strokeStyle = halo;
      ctx.lineWidth = homing ? 5.6 : 4.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy - tailLen);
      ctx.lineTo(sx, sy + 2);
      ctx.stroke();

      // White-hot bolt core
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = homing ? 1.8 : 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy - tailLen * 0.5);
      ctx.lineTo(sx, sy + 2.5);
      ctx.stroke();

      if (homing) {
        ctx.strokeStyle = 'rgba(252, 165, 165, 0.92)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(sx - 4.2, sy - 2);
        ctx.lineTo(sx, sy + 5);
        ctx.lineTo(sx + 4.2, sy - 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawPickup(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    alpha: number,
  ): void {
    if (!engine.pickup.active) return;
    const p = engine.pickup;
    const cx = p.x + 10;
    const cy = lerp(p.prevY, p.y, alpha) + 10;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 14);

    ctx.save();
    ctx.translate(cx, cy);

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 19);
    glow.addColorStop(0, `rgba(74, 222, 128, ${0.55 + pulse * 0.3})`);
    glow.addColorStop(0.5, `rgba(56, 189, 248, ${0.28 + pulse * 0.15})`);
    glow.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Metallic armored octagonal Rebel supply crate
    ctx.rotate(this.time * 2.5);
    const crateGrad = ctx.createLinearGradient(-9, -9, 9, 9);
    crateGrad.addColorStop(0, '#475569');
    crateGrad.addColorStop(0.5, '#1e293b');
    crateGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = crateGrad;
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const r = 8.6;
      if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
      else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing kyber/energy core
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8 + pulse * 0.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawVfx(ctx: CanvasRenderingContext2D, vfx: VfxSystem): void {
    ctx.save();

    // Shockwaves (additive)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of vfx.shockwaves) {
      const ratio = s.life / s.maxLife;
      ctx.globalAlpha = ratio * 0.9;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth * ratio;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Smoke first (normal alpha), then sparks/shards (additive for cinematic fire glow)
    for (const p of vfx.particles) {
      if (p.kind !== 'smoke') continue;
      const ratio = p.life / p.maxLife;
      ctx.globalAlpha = ratio * 0.48;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1.7 - ratio * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const p of vfx.particles) {
      if (p.kind === 'smoke') continue;
      const ratio = p.life / p.maxLife;
      ctx.globalAlpha = ratio;
      ctx.fillStyle = p.color;

      if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
        ctx.restore();
      } else if (p.kind === 'warp') {
        ctx.fillRect(p.x - 1, p.y - p.size * 2, 2, p.size * 4);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * ratio, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.globalAlpha = 1;
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    for (const ft of vfx.floatingTexts) {
      const ratio = ft.life / ft.maxLife;
      ctx.globalAlpha = Math.min(1, ratio * 1.6);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }

    ctx.restore();
  }

  private drawInCanvasBanner(ctx: CanvasRenderingContext2D, engine: AlienInvasionEngine): void {
    if (!engine.message.active || !engine.message.text) return;

    const m = engine.message;
    const fadeOut = m.duration - m.tick < 12 ? (m.duration - m.tick) / 12 : 1;
    const accent =
      m.tone === 'upgrade'
        ? '#facc15'
        : m.tone === 'warning'
          ? '#f87171'
          : m.tone === 'ammo'
            ? '#4ade80'
            : '#7dd3fc';

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, fadeOut));
    ctx.font = '600 10.5px "Space Grotesk", system-ui, sans-serif';
    const textWidth = ctx.measureText(m.text).width;
    const padX = 12;
    const boxW = textWidth + padX * 2;
    const boxX = (WORLD_W - boxW) / 2;
    const boxY = 8;

    ctx.fillStyle = 'rgba(4, 8, 18, 0.82)';
    ctx.beginPath();
    ctx.roundRect(boxX, boxY, boxW, 20, 4);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.fillRect(boxX, boxY + 3, 2.5, 14);

    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(m.text, WORLD_W / 2 + 1, boxY + 10.5);
    ctx.restore();
  }
}
