import { PLAYER_Y, SHIELD_MAX, WORLD_H, WORLD_W } from './constants';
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
 * High-DPI HD arcade renderer over the canonical 400 x 350 logical playfield.
 * Uses smooth sub-tick interpolation while preserving exact 1999 simulation hitboxes.
 */
export class ArcadeRenderer {
  private readonly bgStars: BgStar[];
  private time = 0;

  constructor() {
    const tints = ['#e2e8f0', '#bae6fd', '#fde68a', '#cbd5e1'];
    this.bgStars = Array.from({ length: 72 }, (_, i) => ({
      x: ((i * 73.13 + 17) % WORLD_W),
      y: ((i * 41.79 + 9) % (WORLD_H - 34)),
      r: 0.45 + (i % 4) * 0.28,
      alpha: 0.25 + ((i * 19) % 10) * 0.06,
      phase: i * 1.17,
      tint: tints[i % tints.length],
    }));
  }

  render(
    ctx: CanvasRenderingContext2D,
    engine: AlienInvasionEngine,
    vfx: VfxSystem,
    alpha: number,
    dt: number,
  ): void {
    this.time += dt;

    ctx.save();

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
    this.drawEarthHorizon(ctx);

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
      // Attract mode showcase: floating alien silhouettes above Earth
      this.drawAttractShowcase(ctx);
    }

    // Impact screen flash
    if (vfx.flashAlpha > 0.005) {
      ctx.save();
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
    // Deep orbital space gradient
    const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
    sky.addColorStop(0, '#03060d');
    sky.addColorStop(0.55, '#070e1c');
    sky.addColorStop(0.88, '#0b182e');
    sky.addColorStop(1, '#102542');
    ctx.fillStyle = sky;
    ctx.fillRect(-10, -10, WORLD_W + 20, WORLD_H + 20);

    // Subtle distant stellar nebula clouds (muted steel-blue & warm dust, never garish)
    const neb1 = ctx.createRadialGradient(88, 92, 10, 88, 92, 150);
    neb1.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
    neb1.addColorStop(0.6, 'rgba(30, 64, 175, 0.035)');
    neb1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    const neb2 = ctx.createRadialGradient(325, 165, 8, 325, 165, 125);
    neb2.addColorStop(0, 'rgba(245, 158, 11, 0.05)');
    neb2.addColorStop(0.55, 'rgba(14, 116, 144, 0.03)');
    neb2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Static twinkling deep-field stars
    for (const st of this.bgStars) {
      const twinkle = 0.65 + 0.35 * Math.sin(this.time * 2.1 + st.phase);
      ctx.globalAlpha = st.alpha * twinkle;
      ctx.fillStyle = st.tint;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Parallax scrolling foreground stars synced with simulation
    for (const s of engine.stars) {
      const y = s.y < s.prevY ? s.y : lerp(s.prevY, s.y, alpha);
      const streak = s.speed * 1.35;
      ctx.globalAlpha = 0.35 + s.depth * 0.55;
      ctx.strokeStyle = s.speed >= 4 ? '#bae6fd' : '#e2e8f0';
      ctx.lineWidth = s.speed >= 4 ? 1.15 : 0.8;
      ctx.beginPath();
      ctx.moveTo(s.x, y - streak);
      ctx.lineTo(s.x, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawEarthHorizon(ctx: CanvasRenderingContext2D): void {
    const cx = WORLD_W / 2;
    const cy = WORLD_H + 292;
    const radius = 315;

    ctx.save();

    // Atmospheric outer Fresnel halo
    const halo = ctx.createRadialGradient(cx, cy, radius - 6, cx, cy, radius + 34);
    halo.addColorStop(0, 'rgba(56, 189, 248, 0.48)');
    halo.addColorStop(0.35, 'rgba(14, 165, 233, 0.22)');
    halo.addColorStop(0.7, 'rgba(2, 132, 199, 0.06)');
    halo.addColorStop(1, 'rgba(2, 132, 199, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 34, Math.PI * 1.12, Math.PI * 1.88);
    ctx.fill();

    // Planet body
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.clip();

    const ocean = ctx.createLinearGradient(0, WORLD_H - 26, 0, WORLD_H + 4);
    ocean.addColorStop(0, '#0ea5e9');
    ocean.addColorStop(0.35, '#0369a1');
    ocean.addColorStop(1, '#082f49');
    ctx.fillStyle = ocean;
    ctx.fillRect(0, WORLD_H - 32, WORLD_W, 40);

    // Subtle sunlit cloud wisps & landmasses drifting gently across the limb
    const drift = (this.time * 2.4) % 440;
    ctx.fillStyle = 'rgba(224, 242, 254, 0.28)';
    for (let i = 0; i < 6; i++) {
      const wx = ((i * 86 + drift) % 460) - 30;
      const wy = WORLD_H - 12 + (i % 3) * 4;
      ctx.beginPath();
      ctx.ellipse(wx, wy, 26 + (i % 2) * 14, 3.2, -0.04, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bright atmospheric limb rim
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 0.5, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();

    ctx.restore();
  }

  private drawAttractShowcase(ctx: CanvasRenderingContext2D): void {
    const t = this.time;
    const positions = [
      { x: 78 + Math.sin(t * 1.1) * 18, y: 74 + Math.cos(t * 1.4) * 8, type: 0 as const },
      { x: 180 + Math.cos(t * 0.9) * 22, y: 58 + Math.sin(t * 1.3) * 7, type: 1 as const },
      { x: 282 + Math.sin(t * 1.2 + 1) * 18, y: 74 + Math.cos(t * 1.1 + 1) * 8, type: 2 as const },
    ];
    for (const p of positions) {
      this.drawAlienSprite(ctx, p.x, p.y, p.type, Math.floor(t * 5) % 4);
    }
    this.drawPlayerShipSprite(ctx, 180 + Math.sin(t * 0.75) * 32, PLAYER_Y, 0, 1, false, false);
  }

  private drawWarpTrails(ctx: CanvasRenderingContext2D, vfx: VfxSystem): void {
    for (const wt of vfx.warpTrails) {
      const ratio = wt.life / wt.maxLife;
      ctx.save();
      const grad = ctx.createLinearGradient(wt.fromX, wt.y, wt.toX, wt.y);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      grad.addColorStop(0.5, `rgba(125, 211, 252, ${ratio * 0.55})`);
      grad.addColorStop(1, `rgba(224, 242, 254, ${ratio * 0.85})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = 6 * ratio;
      ctx.beginPath();
      ctx.moveTo(wt.fromX, wt.y);
      ctx.lineTo(wt.toX, wt.y);
      ctx.stroke();
      ctx.restore();
    }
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

    // Teleport phase-dissolve animation
    if (engine.teleport.active) {
      const phase = engine.teleport.frame / 3;
      const scaleX = Math.max(0.08, 1 - phase * 0.85);
      const scaleY = 1 + phase * 0.55;
      const cx = px + 20;
      const cy = PLAYER_Y + 20;

      ctx.globalAlpha = Math.max(0.18, 1 - phase * 0.75);
      ctx.translate(cx, cy);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-cx, -cy);

      // Vertical warp beam column
      const beam = ctx.createLinearGradient(cx - 14, cy - 36, cx + 14, cy + 36);
      beam.addColorStop(0, 'rgba(56, 189, 248, 0)');
      beam.addColorStop(0.5, `rgba(125, 211, 252, ${0.45 * phase})`);
      beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(cx - 12, cy - 36, 24, 72);
    }

    this.drawPlayerShipSprite(ctx, px, PLAYER_Y, engine.moveDir, tier, shielded, invinc);

    // Invincibility holographic pulse ring
    if (invinc && !engine.teleport.active) {
      const cx = px + 20;
      const cy = PLAYER_Y + 20;
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 18);
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.35 + pulse * 0.45})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.lineDashOffset = -this.time * 32;
      ctx.beginPath();
      ctx.arc(cx, cy, 24.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Shield Energy Dome
    if (shielded) {
      const cx = px + 20;
      const cy = PLAYER_Y + 19;
      const charge = engine.weapons.shield / SHIELD_MAX;
      const low = charge < 0.25;
      const baseColor = low ? '248, 113, 113' : '56, 189, 248';
      const ripple = vfx.shieldPulse;
      const shimmer = 0.8 + 0.2 * Math.sin(this.time * 22);

      ctx.save();
      const domeGrad = ctx.createRadialGradient(cx, cy - 4, 6, cx, cy, 27);
      domeGrad.addColorStop(0, `rgba(${baseColor}, ${0.06 + ripple * 0.16})`);
      domeGrad.addColorStop(0.72, `rgba(${baseColor}, ${(0.18 + ripple * 0.24) * shimmer})`);
      domeGrad.addColorStop(1, `rgba(${baseColor}, ${(0.58 + ripple * 0.35) * shimmer})`);
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, 26.5, 0, Math.PI * 2);
      ctx.fill();

      // Hexagonal energy rim
      ctx.strokeStyle = `rgba(${low ? '254, 202, 202' : '186, 230, 253'}, ${(0.72 + ripple * 0.28) * shimmer})`;
      ctx.lineWidth = 1.7 + ripple * 1.4;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i + this.time * 1.6;
        const hx = cx + Math.cos(a) * 26;
        const hy = cy + Math.sin(a) * 26;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();

      // Charge arc indicator around dome perimeter
      ctx.strokeStyle = low ? '#ef4444' : '#38bdf8';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(cx, cy, 29.2, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * charge);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawPlayerShipSprite(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    moveDir: number,
    tier: 1 | 2 | 3,
    shielded: boolean,
    invinc: boolean,
  ): void {
    const cx = x + 20;
    const cy = y + 20;
    const tilt = moveDir * 0.08;
    const flameLen = 7 + Math.sin(this.time * 48) * 3.2 + (moveDir !== 0 ? 2.5 : 0);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(tilt);

    // Dual ion thruster plumes
    for (const offset of [-6.5, 6.5]) {
      const thrustGrad = ctx.createLinearGradient(offset, 14, offset, 15 + flameLen);
      thrustGrad.addColorStop(0, '#ffffff');
      thrustGrad.addColorStop(0.35, '#38bdf8');
      thrustGrad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = thrustGrad;
      ctx.beginPath();
      ctx.moveTo(offset - 2.6, 13.5);
      ctx.lineTo(offset + 2.6, 13.5);
      ctx.lineTo(offset, 15 + flameLen);
      ctx.closePath();
      ctx.fill();
    }

    // Swept delta wings (dark titanium underplate)
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(19, 10);
    ctx.lineTo(17, 15);
    ctx.lineTo(8, 12);
    ctx.lineTo(0, 15);
    ctx.lineTo(-8, 12);
    ctx.lineTo(-17, 15);
    ctx.lineTo(-19, 10);
    ctx.closePath();
    ctx.fill();

    // Wing armored highlights
    const wingGrad = ctx.createLinearGradient(-18, -10, 18, 14);
    wingGrad.addColorStop(0, '#cbd5e1');
    wingGrad.addColorStop(0.5, '#94a3b8');
    wingGrad.addColorStop(1, '#475569');
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(16, 8);
    ctx.lineTo(10, 11);
    ctx.lineTo(0, 5);
    ctx.lineTo(-10, 11);
    ctx.lineTo(-16, 8);
    ctx.closePath();
    ctx.fill();

    // Central fuselage spine
    const bodyGrad = ctx.createLinearGradient(0, -19, 0, 15);
    bodyGrad.addColorStop(0, '#f8fafc');
    bodyGrad.addColorStop(0.55, '#cbd5e1');
    bodyGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -19.5);
    ctx.lineTo(5.5, -5);
    ctx.lineTo(7, 12);
    ctx.lineTo(0, 15);
    ctx.lineTo(-7, 12);
    ctx.lineTo(-5.5, -5);
    ctx.closePath();
    ctx.fill();

    // Wingtip cannon hardpoints (glowing dynamically when Triple / Spreader active)
    const cannonColor = shielded
      ? '#64748b'
      : tier === 3
        ? '#facc15'
        : tier === 2
          ? '#4ade80'
          : '#38bdf8';

    // Nose cannon emitter
    ctx.fillStyle = cannonColor;
    ctx.fillRect(-1.3, -20.5, 2.6, 4.5);

    // Wing pods (Triple = inner tips, Spreader = extended outer fins)
    if (tier >= 2) {
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-17.5, 2, 2.8, 9);
      ctx.fillRect(14.7, 2, 2.8, 9);
      ctx.fillStyle = cannonColor;
      ctx.fillRect(-17.3, 0.5, 2.4, 3.2);
      ctx.fillRect(14.9, 0.5, 2.4, 3.2);
    }
    if (tier === 3) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.moveTo(-19, 6);
      ctx.lineTo(-22, 11);
      ctx.lineTo(-17.5, 11.5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(19, 6);
      ctx.lineTo(22, 11);
      ctx.lineTo(17.5, 11.5);
      ctx.closePath();
      ctx.fill();
    }

    // Glass cockpit canopy
    const canopyGrad = ctx.createLinearGradient(0, -10, 0, 2);
    canopyGrad.addColorStop(0, invinc ? '#fef08a' : '#e0f2fe');
    canopyGrad.addColorStop(0.5, invinc ? '#f59e0b' : '#38bdf8');
    canopyGrad.addColorStop(1, '#0369a1');
    ctx.fillStyle = canopyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -3.5, 3.1, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Canopy specular glint
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.beginPath();
    ctx.ellipse(-1, -5.8, 0.9, 2.2, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Panel trim lines
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-5.5, 2);
    ctx.lineTo(-14, 9);
    ctx.moveTo(5.5, 2);
    ctx.lineTo(14, 9);
    ctx.stroke();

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

      this.drawAlienSprite(ctx, ax, ay, a.type, a.frame);

      // Heat Seeker target-lock reticle
      if (i === lockedTarget) {
        this.drawTargetReticle(ctx, ax + 20, ay + 20);
      }
    }
  }

  private drawAlienExplosionFlash(ctx: CanvasRenderingContext2D, a: Alien): void {
    const progress = a.explosion / 24;
    if (progress > 0.45) return;
    const r = 10 + progress * 38;
    const opacity = (1 - progress / 0.45) * 0.85;
    const cx = a.x + 20;
    const cy = a.y + 20;

    ctx.save();
    const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    grad.addColorStop(0, `rgba(255, 255, 255, ${opacity})`);
    grad.addColorStop(0.45, `rgba(251, 146, 60, ${opacity * 0.75})`);
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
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
  ): void {
    const cx = x + 20;
    const cy = y + 20;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 10 + frame * 1.5);

    ctx.save();
    ctx.translate(cx, cy);

    if (type === 0) {
      // TYPE 0: Orbital Saucer Striker — metallic disc, rotating energy nodes, amber plasma core
      // Under-glow
      const glow = ctx.createRadialGradient(0, 5, 2, 0, 5, 18);
      glow.addColorStop(0, `rgba(245, 158, 11, ${0.32 + pulse * 0.18})`);
      glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 5, 18, 0, Math.PI * 2);
      ctx.fill();

      // Lower hull ring
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(0, 4, 17, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      // Main armored saucer body
      const hullGrad = ctx.createLinearGradient(-18, -6, 18, 8);
      hullGrad.addColorStop(0, '#94a3b8');
      hullGrad.addColorStop(0.5, '#e2e8f0');
      hullGrad.addColorStop(1, '#475569');
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0.5, 18.5, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Upper dome
      const domeGrad = ctx.createRadialGradient(-2, -6, 1, 0, -4, 10);
      domeGrad.addColorStop(0, '#fef08a');
      domeGrad.addColorStop(0.5, '#f59e0b');
      domeGrad.addColorStop(1, '#92400e');
      ctx.fillStyle = domeGrad;
      ctx.beginPath();
      ctx.ellipse(0, -3.5, 8.5, 6.2, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Rotating perimeter sensor lights
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI + this.time * 3.5;
        const lx = Math.cos(ang) * 14.2;
        const ly = 0.8 + Math.sin(ang) * 3.6;
        ctx.fillStyle = i % 2 === frame % 2 ? '#38bdf8' : '#fde047';
        ctx.beginPath();
        ctx.arc(lx, ly, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ventral cannon tip
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(0, 8.5, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 1) {
      // TYPE 1: Crimson Viper — aggressive swept-forward bio-mechanical interceptor
      const wingSpread = Math.sin(this.time * 8 + frame) * 1.4;

      // Swept forward blade wings
      const wingGrad = ctx.createLinearGradient(0, -14, 0, 15);
      wingGrad.addColorStop(0, '#991b1b');
      wingGrad.addColorStop(0.5, '#dc2626');
      wingGrad.addColorStop(1, '#450a0a');
      ctx.fillStyle = wingGrad;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(18 + wingSpread, -3);
      ctx.lineTo(14, 14);
      ctx.lineTo(6, 5);
      ctx.lineTo(0, 13);
      ctx.lineTo(-6, 5);
      ctx.lineTo(-14, 14);
      ctx.lineTo(-18 - wingSpread, -3);
      ctx.closePath();
      ctx.fill();

      // Metallic ridge armor
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(7, -2);
      ctx.lineTo(4, 9);
      ctx.lineTo(0, 12);
      ctx.lineTo(-4, 9);
      ctx.lineTo(-7, -2);
      ctx.closePath();
      ctx.fill();

      // Crimson optical visor
      ctx.fillStyle = '#fef08a';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.ellipse(0, 0.5, 4.5, 2.6 + pulse * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Twin wingtip plasma nodes
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(-13.5, 12.5, 2.1, 0, Math.PI * 2);
      ctx.arc(13.5, 12.5, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // TYPE 2: Emerald Dreadnought — heavy horned alien war-cruiser with rotating reactor eye
      // Outer carapace fins
      const hull = ctx.createLinearGradient(0, -15, 0, 15);
      hull.addColorStop(0, '#065f46');
      hull.addColorStop(0.5, '#10b981');
      hull.addColorStop(1, '#064e3b');
      ctx.fillStyle = hull;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(12, -10);
      ctx.lineTo(18.5, 3);
      ctx.lineTo(11, 14);
      ctx.lineTo(6, 7);
      ctx.lineTo(0, 14);
      ctx.lineTo(-6, 7);
      ctx.lineTo(-11, 14);
      ctx.lineTo(-18.5, 3);
      ctx.lineTo(-12, -10);
      ctx.closePath();
      ctx.fill();

      // Inner dark alloy core frame
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.arc(0, -1, 8.5, 0, Math.PI * 2);
      ctx.fill();

      // Pulsing emerald reactor eye
      const eyeGrad = ctx.createRadialGradient(0, -1, 1, 0, -1, 6.8);
      eyeGrad.addColorStop(0, '#ffffff');
      eyeGrad.addColorStop(0.45, '#4ade80');
      eyeGrad.addColorStop(1, '#15803d');
      ctx.fillStyle = eyeGrad;
      ctx.beginPath();
      ctx.arc(0, -1, 5.2 + pulse * 1.1, 0, Math.PI * 2);
      ctx.fill();

      // Rotating reactor shutter prongs
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3 + this.time * 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * 4, -1 + Math.sin(ang) * 4);
        ctx.lineTo(Math.cos(ang) * 8.5, -1 + Math.sin(ang) * 8.5);
        ctx.stroke();
      }

      // Horn glow tips
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(-11, 13.5, 1.9, 0, Math.PI * 2);
      ctx.arc(11, 13.5, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawTargetReticle(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
    const r = 22 + Math.sin(this.time * 16) * 2.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 2.4);
    ctx.strokeStyle = 'rgba(251, 146, 60, 0.9)';
    ctx.lineWidth = 1.4;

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
    const coreColor = tier === 3 ? '#fef9c3' : tier === 2 ? '#dcfce7' : '#e0f2fe';
    const glowColor = tier === 3 ? '#facc15' : tier === 2 ? '#22c55e' : '#38bdf8';

    ctx.save();
    for (const s of engine.shots) {
      if (!s.active) continue;
      const sx = lerp(s.prevX, s.x, alpha);
      const sy = lerp(s.prevY, s.y, alpha);

      const trail = ctx.createLinearGradient(sx, sy - 6, sx, sy + 13);
      trail.addColorStop(0, coreColor);
      trail.addColorStop(0.45, glowColor);
      trail.addColorStop(1, 'rgba(56, 189, 248, 0)');

      ctx.strokeStyle = trail;
      ctx.lineWidth = tier === 3 ? 3.4 : 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 5);
      ctx.lineTo(sx, sy + 12);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy - 3, 1.7, 0, Math.PI * 2);
      ctx.fill();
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
    // Outer plasma glow sheath
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(l.x, yTop);
    ctx.lineTo(l.x, yBottom);
    ctx.stroke();

    // Inner cyan beam
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(l.x, yTop);
    ctx.lineTo(l.x, yBottom);
    ctx.stroke();

    // White-hot core
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(l.x, yTop);
    ctx.lineTo(l.x, yBottom);
    ctx.stroke();

    // Energy ring nodes along beam
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
    ctx.lineWidth = 1.2;
    for (let ny = yTop + 8; ny < yBottom - 4; ny += 16) {
      const w = 4.5 + Math.sin(this.time * 40 + ny * 0.2) * 1.8;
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
    const angle = Math.atan2(dx, 12) * 0.7;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(angle);

    // Exhaust glow
    const flame = ctx.createLinearGradient(0, 5, 0, 17);
    flame.addColorStop(0, '#ffffff');
    flame.addColorStop(0.4, '#fb923c');
    flame.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-2.5, 5);
    ctx.lineTo(2.5, 5);
    ctx.lineTo(0, 16 + Math.sin(this.time * 55) * 3);
    ctx.closePath();
    ctx.fill();

    // Missile fins
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.moveTo(-5.5, 6);
    ctx.lineTo(-2, 1);
    ctx.lineTo(2, 1);
    ctx.lineTo(5.5, 6);
    ctx.closePath();
    ctx.fill();

    // Missile fuselage
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(3, -1);
    ctx.lineTo(2.5, 6);
    ctx.lineTo(-2.5, 6);
    ctx.lineTo(-3, -1);
    ctx.closePath();
    ctx.fill();

    // Red warhead nose
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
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
      const pulse = 0.5 + 0.5 * Math.sin(this.time * 24);

      // Armed blast radius preview halo
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.28 + pulse * 0.25})`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(b.x, by, 13 + pulse * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Warhead core
      const orb = ctx.createRadialGradient(b.x - 1, by - 1, 1, b.x, by, 7);
      orb.addColorStop(0, '#ffffff');
      orb.addColorStop(0.5, '#facc15');
      orb.addColorStop(1, '#ea580c');
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(b.x, by, 6.2, 0, Math.PI * 2);
      ctx.fill();

      // Subtle detonate cue once D is released
      if (b.released) {
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
        ctx.textAlign = 'center';
        ctx.fillText('D', b.x, by - 11);
      }
    } else {
      const d = lerp(b.prevDiameter, b.diameter, alpha);
      const r = d / 2;
      const lifeRatio = Math.max(0, 1 - d / (b.max + 5));

      // Outer incandescent plasma shockwave fill
      const blast = ctx.createRadialGradient(b.x, b.y, r * 0.15, b.x, b.y, r);
      blast.addColorStop(0, `rgba(255, 255, 255, ${0.42 * lifeRatio})`);
      blast.addColorStop(0.45, `rgba(250, 204, 21, ${0.38 * lifeRatio})`);
      blast.addColorStop(0.78, `rgba(249, 115, 22, ${0.45 * lifeRatio})`);
      blast.addColorStop(1, 'rgba(239, 68, 68, 0.1)');
      ctx.fillStyle = blast;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.fill();

      // Bright perimeter pressure ring (visually clarifies exact hit boundary)
      ctx.strokeStyle = b.flash ? '#fef08a' : '#fb923c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
      ctx.stroke();

      // Inner secondary pressure ring
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.7 * lifeRatio})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(b.x, b.y, r * 0.72, 0, Math.PI * 2);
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
    for (const a of engine.aliens) {
      if (!a.firing) continue;
      const sx = lerp(a.prevShotX, a.shotX, alpha);
      const sy = lerp(a.prevShotY, a.shotY, alpha);
      const homing = engine.tracking > 0 && !a.lostTrack;

      // Glowing tail
      const tailLen = homing ? 14 : 10;
      const grad = ctx.createLinearGradient(sx, sy - tailLen, sx, sy + 4);
      grad.addColorStop(0, 'rgba(239, 68, 68, 0)');
      grad.addColorStop(0.6, homing ? 'rgba(239, 68, 68, 0.85)' : 'rgba(251, 146, 60, 0.65)');
      grad.addColorStop(1, homing ? '#fecaca' : '#fde68a');

      ctx.strokeStyle = grad;
      ctx.lineWidth = homing ? 3.2 : 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy - tailLen);
      ctx.lineTo(sx, sy + 2);
      ctx.stroke();

      // Core plasma orb
      ctx.fillStyle = homing ? '#ffffff' : '#fef08a';
      ctx.beginPath();
      ctx.arc(sx, sy + 1, homing ? 2.8 : 2.1, 0, Math.PI * 2);
      ctx.fill();

      // Homing chevron indicator when actively tracking player
      if (homing) {
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(sx - 4, sy - 2);
        ctx.lineTo(sx, sy + 4.5);
        ctx.lineTo(sx + 4, sy - 2);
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

    // Beacon glow
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 17);
    glow.addColorStop(0, `rgba(74, 222, 128, ${0.42 + pulse * 0.25})`);
    glow.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();

    // Rotating octagonal supply pod
    ctx.rotate(this.time * 2.8);
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const r = 8.5;
      if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
      else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner bright star core
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2 + pulse * 0.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawVfx(ctx: CanvasRenderingContext2D, vfx: VfxSystem): void {
    ctx.save();

    for (const s of vfx.shockwaves) {
      const ratio = s.life / s.maxLife;
      ctx.globalAlpha = ratio * 0.85;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth * ratio;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const p of vfx.particles) {
      const ratio = p.life / p.maxLife;
      ctx.globalAlpha = p.kind === 'smoke' ? ratio * 0.4 : ratio;
      ctx.fillStyle = p.color;

      if (p.kind === 'shard') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
        ctx.restore();
      } else if (p.kind === 'warp') {
        ctx.fillRect(p.x - 0.9, p.y - p.size * 1.8, 1.8, p.size * 3.6);
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.5 - ratio * 0.5 : ratio), 0, Math.PI * 2);
        ctx.fill();
      }
    }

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

    ctx.fillStyle = 'rgba(5, 10, 20, 0.78)';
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
