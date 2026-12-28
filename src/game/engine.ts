import {
  ALIEN_COUNT,
  ALIEN_ENTRY_SPEED,
  ALIEN_H,
  ALIEN_MAX_X,
  ALIEN_MIN_X,
  ALIEN_MIN_Y,
  ALIEN_SHOT_MAX_Y,
  ALIEN_SHOT_SPEED,
  ALIEN_W,
  BLASTER_SPEED,
  BOMB_BASE_MAX,
  BOMB_EXPAND_SPEED,
  BOMB_SPEED,
  BOMB_UPGRADE_STEP,
  DEATH_FRAMES,
  DEBRIS_COUNT,
  DEPTH_STEP,
  EXPLOSION_TICKS,
  INITIAL_BOMB_AMMO,
  INITIAL_DEPTH,
  INITIAL_LASER_AMMO,
  INITIAL_LIVES,
  INITIAL_SEEKER_AMMO,
  INVINCIBLE_TICKS,
  KEY,
  LASER_BASE_LENGTH,
  LASER_SPEED,
  LASER_UPGRADE_STEP,
  MAX_DEPTH,
  MAX_TRACKING,
  PICKUP_SIZE,
  PICKUP_SPEED_Y,
  PLAYER_H,
  PLAYER_MAX_X,
  PLAYER_MIN_X,
  PLAYER_SPEED,
  PLAYER_START_X,
  PLAYER_W,
  PLAYER_Y,
  SEEKER_BASE_TURN,
  SEEKER_SPEED_Y,
  SHIELD_DRAIN_PER_TICK,
  SHIELD_MAX,
  STAR_COUNT,
  TELEPORT_LEFT_X,
  TELEPORT_MID_X,
  TELEPORT_PHASE_TICKS,
  TELEPORT_RIGHT_X,
  TRACKING_MILESTONES,
  WORLD_H,
  WORLD_W,
} from './constants';

export type AlienType = 0 | 1 | 2;

export interface DebrisParticle {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
}

export interface BlasterShot {
  active: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
}

export interface Alien {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  dx: number;
  dy: number;
  frame: number;
  anim: number;
  type: AlienType;
  dead: boolean;
  exploding: boolean;
  explosion: number;
  firing: boolean;
  lostTrack: boolean;
  shotX: number;
  shotY: number;
  prevShotX: number;
  prevShotY: number;
  shotSpeed: number;
}

export interface Star {
  x: number;
  y: number;
  prevY: number;
  speed: number;
  depth: number;
  twinklePhase: number;
}

export interface ClusterBomb {
  active: boolean;
  bursting: boolean;
  x: number;
  y: number;
  prevY: number;
  diameter: number;
  prevDiameter: number;
  flash: number;
  max: number;
  released: boolean;
}

export interface HeatSeeker {
  active: boolean;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  speed: number;
  target: number;
}

export interface Pickup {
  active: boolean;
  x: number;
  y: number;
  prevY: number;
}

export interface LaserBeam {
  active: boolean;
  attached: boolean;
  x: number;
  y: number;
  prevY: number;
  length: number;
}

export interface TeleportState {
  active: boolean;
  outgoing: boolean;
  tick: number;
  frame: number;
  ready: boolean;
  originX: number;
  destX: number;
}

export interface WeaponLoadout {
  triple: boolean;
  spread: boolean;
  laser: number;
  bomb: number;
  seeker: number;
  shield: number;
}

export interface BannerMessage {
  active: boolean;
  tick: number;
  duration: number;
  text: string;
  tone: 'info' | 'upgrade' | 'warning' | 'ammo';
  flash: number;
}

export type GameEvent =
  | { type: 'blaster'; tier: 1 | 2 | 3; x: number; y: number }
  | { type: 'laser'; x: number; y: number }
  | { type: 'seeker'; x: number; y: number }
  | { type: 'bombLaunch'; x: number; y: number }
  | { type: 'bombDetonate'; x: number; y: number; maxDiameter: number }
  | { type: 'alienExplode'; x: number; y: number; alienType: AlienType; points: number }
  | { type: 'playerExplode'; x: number; y: number }
  | { type: 'pickup'; x: number; y: number; label: string; isUpgrade: boolean }
  | { type: 'shieldAbsorb'; x: number; y: number }
  | { type: 'teleportOut'; x: number; y: number }
  | { type: 'teleportIn'; x: number; y: number; brokeLockCount: number }
  | { type: 'waveClear'; level: number; trackingUp: boolean; depthUp: boolean }
  | { type: 'gameOver'; score: number; level: number };

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

function createDebris(): DebrisParticle {
  return { x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0 };
}

function createShot(): BlasterShot {
  return { active: false, x: 0, y: 0, prevX: 0, prevY: 0 };
}

function createAlien(): Alien {
  return {
    x: 0,
    y: 0,
    prevX: 0,
    prevY: 0,
    vx: 1,
    vy: 1,
    dx: 1,
    dy: 1,
    frame: 0,
    anim: 0,
    type: 0,
    dead: false,
    exploding: false,
    explosion: 0,
    firing: false,
    lostTrack: false,
    shotX: 0,
    shotY: 0,
    prevShotX: 0,
    prevShotY: 0,
    shotSpeed: ALIEN_SHOT_SPEED,
  };
}

/**
 * Deterministic gameplay simulation implementing Ben Librojo's 1999 JavaGamePlay.com
 * Alien Invasion rules, difficulty progression, weapon upgrades, and drop tables.
 */
export class AlienInvasionEngine {
  readonly random: () => number;

  readonly playerDebris: DebrisParticle[];
  readonly alienDebris: DebrisParticle[];
  readonly aliens: Alien[];
  readonly stars: Star[];
  readonly shots: BlasterShot[];

  readonly bomb: ClusterBomb;
  readonly seeker: HeatSeeker;
  readonly pickup: Pickup;
  readonly laser: LaserBeam;
  readonly teleport: TeleportState;
  readonly weapons: WeaponLoadout;
  readonly message: BannerMessage;

  readonly keys: boolean[];
  private readonly latchedPresses: boolean[];

  events: GameEvent[] = [];

  x = PLAYER_START_X;
  prevX = PLAYER_START_X;
  moveDir = 0;

  shieldFlash = 0;
  invincible = 0;
  invincibleFrame = 0;

  dying = false;
  deathFrame = 0;
  deathTick = 0;

  score = 0;
  highScore = 0;
  level = 0;
  lives = INITIAL_LIVES;
  killed = 0;
  totalKills = 0;

  phase: GamePhase = 'title';
  attractTick = 0;
  restartDelay = 0;

  waitingWave = false;
  entering = false;
  entryRemaining = 0;

  ceiling = 150;
  tracking = 0;
  depth = INITIAL_DEPTH;
  waveType: AlienType = 0;
  formation = true;

  tickCount = 0;

  constructor(random: () => number = Math.random) {
    this.random = random;
    this.playerDebris = Array.from({ length: DEBRIS_COUNT }, createDebris);
    this.alienDebris = Array.from({ length: DEBRIS_COUNT }, createDebris);
    this.aliens = Array.from({ length: ALIEN_COUNT }, createAlien);
    this.shots = Array.from({ length: 5 }, createShot);
    this.stars = Array.from({ length: STAR_COUNT }, () => ({
      x: Math.trunc(this.random() * WORLD_W),
      y: Math.trunc(this.random() * WORLD_H),
      prevY: 0,
      speed: Math.trunc(this.random() * 5) + 1,
      depth: 0.35 + this.random() * 0.65,
      twinklePhase: this.random() * Math.PI * 2,
    }));
    for (const s of this.stars) s.prevY = s.y;

    this.bomb = {
      active: false,
      bursting: false,
      x: 0,
      y: 0,
      prevY: 0,
      diameter: 0,
      prevDiameter: 0,
      flash: 0,
      max: BOMB_BASE_MAX,
      released: false,
    };

    this.seeker = {
      active: false,
      x: 0,
      y: 0,
      prevX: 0,
      prevY: 0,
      speed: SEEKER_BASE_TURN,
      target: -1,
    };

    this.pickup = {
      active: false,
      x: 0,
      y: 0,
      prevY: 0,
    };

    this.laser = {
      active: false,
      attached: false,
      x: 0,
      y: 0,
      prevY: 0,
      length: LASER_BASE_LENGTH,
    };

    this.teleport = {
      active: false,
      outgoing: true,
      tick: 0,
      frame: 0,
      ready: true,
      originX: PLAYER_START_X,
      destX: PLAYER_START_X,
    };

    this.weapons = {
      triple: false,
      spread: false,
      laser: INITIAL_LASER_AMMO,
      bomb: INITIAL_BOMB_AMMO,
      seeker: INITIAL_SEEKER_AMMO,
      shield: SHIELD_MAX,
    };

    this.message = {
      active: false,
      tick: 0,
      duration: 100,
      text: '',
      tone: 'info',
      flash: 0,
    };

    this.keys = Array(9).fill(false);
    this.latchedPresses = Array(9).fill(false);

    this.newWave();
  }

  drainEvents(): GameEvent[] {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  private emit(event: GameEvent): void {
    this.events.push(event);
  }

  say(text: string, duration: number, tone: BannerMessage['tone'] = 'info'): void {
    this.message.active = true;
    this.message.tick = 0;
    this.message.duration = duration;
    this.message.text = text;
    this.message.tone = tone;
    this.message.flash = 0;
  }

  isShielded(): boolean {
    return this.keys[KEY.SHIELD] && this.weapons.shield > 0 && !this.dying && !this.teleport.active;
  }

  shotsActive(): boolean {
    return this.shots.some((s) => s.active);
  }

  playerHit(px: number, py: number): boolean {
    return (
      !this.dying &&
      px > this.x &&
      px < this.x + PLAYER_W &&
      py > PLAYER_Y &&
      py < PLAYER_Y + PLAYER_H
    );
  }

  getBlasterTier(): 1 | 2 | 3 {
    if (this.weapons.spread) return 3;
    if (this.weapons.triple) return 2;
    return 1;
  }

  getLaserLevel(): number {
    return Math.trunc(this.laser.length / LASER_UPGRADE_STEP);
  }

  getSeekerLevel(): number {
    return this.seeker.speed - (SEEKER_BASE_TURN - 1);
  }

  getBombLevel(): number {
    return Math.trunc((this.bomb.max - BOMB_BASE_MAX) / BOMB_UPGRADE_STEP) + 1;
  }

  newWave(): void {
    let vx = 0;
    let vy = 0;
    this.killed = 0;
    this.formation = this.random() > 0.2;
    if (this.formation) {
      this.waveType = ((this.waveType + 1) % 3) as AlienType;
      vx = Math.trunc(this.random() * 10) + 1;
      vy = Math.trunc(this.random() * 5) + 1;
    }

    this.ceiling = Math.trunc(this.random() * this.depth) + 100;
    const ox = Math.trunc(this.random() * 20);
    const oy = Math.trunc(this.random() * 20);

    for (let i = 0; i < this.aliens.length; i++) {
      const a = this.aliens[i];
      a.x = 300 - (30 * i - ox);
      a.y = this.ceiling - (30 * i + oy);
      a.dead = false;
      a.exploding = false;
      a.explosion = 0;
      a.anim = 0;
      if (this.formation) {
        a.dx = 1;
        a.dy = 1;
        a.vx = vx;
        a.vy = vy;
        a.type = this.waveType;
      } else {
        a.dx = this.random() > 0.5 ? -1 : 1;
        a.dy = this.random() > 0.5 ? -1 : 1;
        a.vx = Math.trunc(this.random() * 10) + 1;
        a.vy = Math.trunc(this.random() * 5) + 1;
        const r = this.random();
        a.type = (r < 0.3 ? 0 : r < 0.6 ? 1 : 2) as AlienType;
      }
    }

    this.entering = true;
    this.entryRemaining = Math.min(...this.aliens.map((a) => a.y)) + 40;
    for (const a of this.aliens) {
      a.y -= this.entryRemaining;
      a.prevX = a.x;
      a.prevY = a.y;
    }
  }

  resetShip(): void {
    this.x = PLAYER_START_X;
    this.prevX = PLAYER_START_X;
    this.moveDir = 0;
    this.dying = false;
    this.deathFrame = 0;
    this.deathTick = 0;

    this.weapons.triple = false;
    this.weapons.spread = false;
    this.weapons.bomb = INITIAL_BOMB_AMMO;
    this.weapons.laser = INITIAL_LASER_AMMO;
    this.weapons.seeker = INITIAL_SEEKER_AMMO;
    this.weapons.shield = SHIELD_MAX;

    this.seeker.speed = SEEKER_BASE_TURN;
    this.laser.length = LASER_BASE_LENGTH;
    this.bomb.max = BOMB_BASE_MAX;

    this.teleport.active = false;
    this.teleport.ready = true;
    this.invincible = INVINCIBLE_TICKS;
    this.invincibleFrame = 0;

    this.say('Temporary Invincibility', INVINCIBLE_TICKS, 'info');
  }

  start(): void {
    this.phase = 'playing';
    this.lives = INITIAL_LIVES;
    this.score = 0;
    this.level = 0;
    this.totalKills = 0;
    this.tracking = 0;
    this.depth = INITIAL_DEPTH;
    this.waitingWave = false;
    this.restartDelay = 0;

    for (const s of this.shots) s.active = false;
    this.laser.active = false;
    this.bomb.active = false;
    this.bomb.bursting = false;
    this.bomb.released = false;
    this.seeker.active = false;
    this.pickup.active = false;
    this.keys.fill(false);
    this.latchedPresses.fill(false);

    this.newWave();
    for (const a of this.aliens) {
      a.firing = false;
      a.lostTrack = false;
    }

    this.resetShip();
  }

  togglePause(): void {
    if (this.phase === 'playing') {
      this.phase = 'paused';
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
    }
  }

  keyDown(code: number): void {
    if (this.phase === 'title' || (this.phase === 'gameover' && this.restartDelay === 0)) {
      this.start();
      return;
    }
    if (this.phase === 'paused') {
      this.phase = 'playing';
      return;
    }
    if (code >= 0 && code < this.keys.length) {
      if (!this.keys[code]) {
        this.latchedPresses[code] = true;
      }
      this.keys[code] = true;
    }
  }

  keyUp(code: number): void {
    if (code >= 0 && code < this.keys.length) {
      this.keys[code] = false;
    }
    if (code === KEY.TELEPORT) {
      this.teleport.ready = true;
    }
    if (code === KEY.BOMB && this.bomb.active) {
      this.bomb.released = true;
    }
  }

  releaseAll(): void {
    for (let i = 0; i < this.keys.length; i++) {
      this.keyUp(i);
    }
    this.latchedPresses.fill(false);
  }

  private capturePreviousState(): void {
    this.prevX = this.x;
    for (const s of this.stars) s.prevY = s.y;
    for (const a of this.aliens) {
      a.prevX = a.x;
      a.prevY = a.y;
      a.prevShotX = a.shotX;
      a.prevShotY = a.shotY;
    }
    for (const b of this.shots) {
      b.prevX = b.x;
      b.prevY = b.y;
    }
    this.laser.prevY = this.laser.y;
    this.bomb.prevY = this.bomb.y;
    this.bomb.prevDiameter = this.bomb.diameter;
    this.seeker.prevX = this.seeker.x;
    this.seeker.prevY = this.seeker.y;
    this.pickup.prevY = this.pickup.y;
    for (const p of this.playerDebris) {
      p.prevX = p.x;
      p.prevY = p.y;
    }
    for (const p of this.alienDebris) {
      p.prevX = p.x;
      p.prevY = p.y;
    }
  }

  private die(): void {
    this.message.active = false;
    this.dying = true;
    this.deathFrame = 0;
    this.deathTick = 0;

    for (const p of this.playerDebris) {
      p.x = this.x + 20;
      p.y = PLAYER_Y + 20;
      p.prevX = p.x;
      p.prevY = p.y;
      p.vx = Math.trunc(this.random() * 20 + 2) - 10;
      p.vy = -Math.trunc(this.random() * 10) + 2;
    }

    this.emit({ type: 'playerExplode', x: this.x + 20, y: PLAYER_Y + 20 });
  }

  private killAlien(index: number, shotSlot = 0): void {
    const a = this.aliens[index];
    a.exploding = true;
    a.explosion = 0;

    const points = 20 + 2 * a.vx;
    this.score += points;
    this.totalKills += 1;
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }

    if (shotSlot > 0) {
      this.shots[shotSlot - 1].active = false;
    }

    // The last (5th) alien destroyed in every wave drops a power-up capsule.
    if (this.aliens.every((al) => al.exploding || al.dead)) {
      this.pickup.active = true;
      this.pickup.x = a.x + 10;
      this.pickup.y = a.y + 20;
      this.pickup.prevY = this.pickup.y;
    }

    for (const p of this.alienDebris) {
      p.x = a.x + 20;
      p.y = a.y + 20;
      p.prevX = p.x;
      p.prevY = p.y;
      p.vx = Math.trunc(this.random() * 20 + 2) - 10;
      p.vy = Math.trunc(this.random() * 20 + 2) - 10;
    }

    this.emit({
      type: 'alienExplode',
      x: a.x + 20,
      y: a.y + 20,
      alienType: a.type,
      points,
    });
  }

  private progressLevel(): void {
    this.level += 1;
    let trackingUp = false;
    let depthUp = false;

    if (this.tracking < MAX_TRACKING) {
      if ((TRACKING_MILESTONES as readonly number[]).includes(this.level)) {
        this.tracking += 1;
        trackingUp = true;
        this.say(`Enemy Tracking Upgraded: Level ${this.tracking}`, 80, 'warning');
      }
    } else if (this.depth < MAX_DEPTH) {
      this.depth += DEPTH_STEP;
      depthUp = true;
      this.say('Warning: Alien Invasion Descending Deeper', 80, 'warning');
    }

    this.emit({ type: 'waveClear', level: this.level, trackingUp, depthUp });
  }

  private updateAliens(): void {
    if (this.entering) {
      for (const a of this.aliens) {
        a.y += ALIEN_ENTRY_SPEED;
      }
      this.entryRemaining -= ALIEN_ENTRY_SPEED;
      if (this.entryRemaining < 1) {
        this.entering = false;
      }
    }

    if (this.waitingWave) return;

    for (const a of this.aliens) {
      if (a.exploding) {
        for (const p of this.alienDebris) {
          p.x += p.vx;
          p.y += p.vy;
        }
        a.explosion += 1;
        if (a.explosion > EXPLOSION_TICKS) {
          a.exploding = false;
          a.dead = true;
          this.killed += 1;
          if (this.killed === ALIEN_COUNT) {
            this.progressLevel();
            if (!this.bomb.bursting) {
              this.newWave();
            } else {
              this.waitingWave = true;
            }
          }
        }
      } else if (!a.dead) {
        if (a.dx === 1 && a.x > ALIEN_MAX_X) {
          a.dx = -1;
          a.x = ALIEN_MAX_X;
        }
        if (a.dx === -1 && a.x < ALIEN_MIN_X) {
          a.dx = 1;
          a.x = ALIEN_MIN_X;
        }
        if (a.dy === 1 && a.y > this.ceiling) {
          a.dy = -1;
          a.y = this.ceiling;
        }
        if (a.dy === -1 && a.y < ALIEN_MIN_Y) {
          a.dy = 1;
          a.y = ALIEN_MIN_Y;
        }
        a.x += a.vx * a.dx;
        a.y += a.vy * a.dy;

        for (const b of this.aliens) {
          if (!b.firing && !this.entering && !b.dead && !b.exploding) {
            b.shotX = b.x + 20;
            b.shotY = b.y + 40;
            b.prevShotX = b.shotX;
            b.prevShotY = b.shotY;
            b.firing = true;
            b.lostTrack = false;
          }
        }

        for (const b of this.aliens) {
          b.anim += 1;
          if (b.anim > 10) {
            b.anim = 0;
            b.frame = (b.frame + 1) % 4;
          }
        }
      }
    }
  }

  private updateEnemyShots(): void {
    for (const a of this.aliens) {
      if (!a.firing) continue;

      a.shotY += a.shotSpeed;
      if (!this.dying && !a.lostTrack && this.tracking > 0) {
        const targetX = this.x + 20;
        if (a.shotX > targetX) {
          if (a.shotX > targetX + this.tracking) {
            a.shotX -= this.tracking;
          }
        } else if (a.shotX < targetX - this.tracking) {
          a.shotX += this.tracking;
        }
      }

      if (this.playerHit(a.shotX, a.shotY)) {
        a.firing = false;
        if (this.isShielded()) {
          this.emit({ type: 'shieldAbsorb', x: a.shotX, y: a.shotY });
        } else if (!this.teleport.active && this.invincible < 1) {
          this.die();
        }
      }

      if (a.shotY > ALIEN_SHOT_MAX_Y) {
        a.firing = false;
      }
    }
  }

  private updateShots(): void {
    const [s, l, r, ll, rr] = this.shots;

    if (s.active) s.y -= BLASTER_SPEED;
    if (this.weapons.triple) {
      if (l.active) l.y -= BLASTER_SPEED;
      if (r.active) r.y -= BLASTER_SPEED;
    }
    if (this.weapons.spread) {
      if (l.active) {
        l.x -= 1;
        if (l.x < 0) l.active = false;
      }
      if (r.active) {
        r.x += 1;
        if (r.x > WORLD_W) r.active = false;
      }
      if (ll.active) {
        ll.y -= BLASTER_SPEED;
        ll.x -= 2;
        if (ll.x < 0) ll.active = false;
      }
      if (rr.active) {
        rr.y -= BLASTER_SPEED;
        rr.x += 2;
        if (rr.x > WORLD_W) rr.active = false;
      }
    }

    const count = this.weapons.spread ? 5 : this.weapons.triple ? 3 : 1;
    for (let i = 0; i < this.aliens.length; i++) {
      const a = this.aliens[i];
      if (a.dead || a.exploding) continue;
      for (let j = 0; j < count; j++) {
        const b = this.shots[j];
        if (
          b.active &&
          b.x > a.x &&
          b.x < a.x + ALIEN_W &&
          b.y > a.y &&
          b.y < a.y + ALIEN_H
        ) {
          this.killAlien(i, j + 1);
          break;
        }
      }
    }

    for (const b of this.shots) {
      if (b.y < 10) b.active = false;
    }
  }

  private updateLaser(): void {
    if (!this.laser.active) return;

    const l = this.laser;
    l.y -= LASER_SPEED;
    if (l.attached && l.y + l.length < PLAYER_Y) {
      l.attached = false;
    }

    for (let i = 0; i < this.aliens.length; i++) {
      const a = this.aliens[i];
      if (a.dead || a.exploding) continue;
      if (l.x > a.x && l.x < a.x + ALIEN_W) {
        const enclosed = a.y > l.y && a.y + ALIEN_H < l.y + l.length;
        const tipHit = l.y > a.y && l.y < a.y + ALIEN_H;
        const tailHit = !l.attached && l.y + l.length > a.y && l.y + l.length < a.y + ALIEN_H;
        if (enclosed || tipHit || tailHit) {
          this.killAlien(i);
        }
      }
    }

    if (l.y + l.length < 10) {
      l.active = false;
    }
  }

  private updateBomb(): void {
    const b = this.bomb;
    if (!b.bursting) {
      b.y -= BOMB_SPEED;
      if (b.y < 10) {
        b.active = false;
        b.released = false;
      }
    } else {
      const half = Math.trunc(b.diameter / 2);
      for (let i = 0; i < this.aliens.length; i++) {
        const a = this.aliens[i];
        if (a.dead || a.exploding) continue;
        if (
          a.x + ALIEN_W > b.x - half &&
          a.x < b.x + half &&
          a.y + ALIEN_H > b.y - half &&
          a.y < b.y + half
        ) {
          this.killAlien(i);
        }
      }

      b.diameter += BOMB_EXPAND_SPEED;
      if (b.diameter > b.max) {
        b.active = false;
        b.bursting = false;
        b.released = false;
        if (this.waitingWave) {
          this.waitingWave = false;
          this.newWave();
        }
      }
    }
  }

  private nearestAlien(): number {
    let target = -1;
    let distance = 1000;
    for (let i = 0; i < this.aliens.length; i++) {
      const a = this.aliens[i];
      if (!a.dead && !a.exploding) {
        const d = Math.abs(a.x - this.x);
        if (d < distance) {
          distance = d;
          target = i;
        }
      }
    }
    return target;
  }

  private updateSeeker(): void {
    const s = this.seeker;
    s.y -= SEEKER_SPEED_Y;
    if (s.y < 10) {
      s.active = false;
      return;
    }

    // Re-acquire a live target if the locked one already exploded mid-flight
    if (s.target > -1) {
      const locked = this.aliens[s.target];
      if (!locked || locked.dead || locked.exploding) {
        s.target = this.nearestAlien();
      }
    }

    if (s.target > -1) {
      const a = this.aliens[s.target];
      const delta = a.x + 20 - s.x;
      if (delta > 0) {
        s.x += Math.min(delta, s.speed);
      } else if (delta < 0) {
        s.x -= Math.min(-delta, s.speed);
      }
    }

    for (let i = 0; i < this.aliens.length; i++) {
      const a = this.aliens[i];
      if (
        !a.dead &&
        !a.exploding &&
        s.x + 24 > a.x &&
        s.x < a.x + ALIEN_W &&
        s.y + 10 > a.y &&
        s.y < a.y + ALIEN_H
      ) {
        this.killAlien(i);
        s.active = false;
        break;
      }
    }
  }

  private updateTeleport(): void {
    const t = this.teleport;
    t.frame = t.tick;
    if (t.outgoing) {
      t.tick += 1;
      if (t.tick > TELEPORT_PHASE_TICKS) {
        t.tick = TELEPORT_PHASE_TICKS;
        t.outgoing = false;
        this.x = this.x < TELEPORT_MID_X ? TELEPORT_RIGHT_X : TELEPORT_LEFT_X;
        this.prevX = this.x;
        t.destX = this.x;

        let brokeLockCount = 0;
        for (const a of this.aliens) {
          if (a.firing && !a.lostTrack) {
            a.lostTrack = true;
            brokeLockCount += 1;
          }
        }
        this.emit({ type: 'teleportIn', x: this.x + 20, y: PLAYER_Y + 20, brokeLockCount });
      }
    } else {
      t.tick -= 1;
      if (t.tick < 0) {
        t.active = false;
      }
    }
  }

  collectPickup(): void {
    const w = this.weapons;
    let label = '';
    let isUpgrade = false;

    // Exact original 9-outcome drop table & probabilities
    if (this.random() < 0.75 || (w.triple && w.spread)) {
      const r = this.random();
      if (r < 0.2) {
        w.bomb += 5;
        label = 'Picked Up Cluster Bomb Ammo (+5)';
        this.say(label, 55, 'ammo');
      } else if (r < 0.4) {
        w.seeker += 5;
        label = 'Picked Up Heat Seeker Ammo (+5)';
        this.say(label, 55, 'ammo');
      } else if (r < 0.6) {
        w.laser += 5;
        label = 'Picked Up Laser Ammo (+5)';
        this.say(label, 55, 'ammo');
      } else if (r < 0.8) {
        w.shield = SHIELD_MAX;
        label = 'Shield Now At Full Strength';
        this.say(label, 55, 'info');
      } else if (r < 0.87) {
        this.seeker.speed += 1;
        isUpgrade = true;
        label = `Heat Seeker Upgrade: Tier ${this.getSeekerLevel()}`;
        this.say(label, 65, 'upgrade');
      } else if (r < 0.94) {
        this.laser.length += LASER_UPGRADE_STEP;
        isUpgrade = true;
        label = `Laser Weapon Upgrade: Tier ${this.getLaserLevel()}`;
        this.say(label, 65, 'upgrade');
      } else {
        this.bomb.max += BOMB_UPGRADE_STEP;
        isUpgrade = true;
        label = `Cluster Bomb Upgrade: Tier ${this.getBombLevel()}`;
        this.say(label, 65, 'upgrade');
      }
    } else if (w.triple) {
      w.spread = true;
      isUpgrade = true;
      label = 'Picked Up Spreader Fire Upgrade';
      this.say(label, 70, 'upgrade');
    } else {
      w.triple = true;
      isUpgrade = true;
      label = 'Picked Up Triple Fire Upgrade';
      this.say(label, 70, 'upgrade');
    }

    this.emit({
      type: 'pickup',
      x: this.x + 20,
      y: PLAYER_Y + 10,
      label,
      isUpgrade,
    });
  }

  private updatePickup(): void {
    const p = this.pickup;
    p.y += PICKUP_SPEED_Y;
    if (
      p.x + PICKUP_SIZE > this.x &&
      p.x < this.x + PLAYER_W &&
      p.y + PICKUP_SIZE > PLAYER_Y &&
      p.y < PLAYER_Y + PLAYER_H
    ) {
      this.collectPickup();
      p.active = false;
    } else if (p.y > WORLD_H) {
      p.active = false;
    }
  }

  private fireBlaster(): void {
    const tier = this.getBlasterTier();
    Object.assign(this.shots[0], {
      active: true,
      x: this.x + 19,
      y: 289,
      prevX: this.x + 19,
      prevY: 295,
    });
    if (this.weapons.triple) {
      Object.assign(this.shots[1], {
        active: true,
        x: this.x,
        y: 300,
        prevX: this.x,
        prevY: 305,
      });
      Object.assign(this.shots[2], {
        active: true,
        x: this.x + 39,
        y: 300,
        prevX: this.x + 39,
        prevY: 305,
      });
    }
    if (this.weapons.spread) {
      Object.assign(this.shots[3], {
        active: true,
        x: this.x - 5,
        y: 305,
        prevX: this.x - 3,
        prevY: 310,
      });
      Object.assign(this.shots[4], {
        active: true,
        x: this.x + 44,
        y: 305,
        prevX: this.x + 42,
        prevY: 310,
      });
    }
    this.emit({ type: 'blaster', tier, x: this.x + 20, y: 289 });
  }

  private fireLaser(): void {
    this.laser.active = true;
    this.laser.attached = true;
    this.laser.x = this.x + 20;
    this.laser.y = PLAYER_Y;
    this.laser.prevY = PLAYER_Y;
    this.weapons.laser -= 1;
    this.emit({ type: 'laser', x: this.laser.x, y: PLAYER_Y });
  }

  private fireBomb(): void {
    if (this.weapons.bomb < 1) return;
    this.bomb.active = true;
    this.bomb.bursting = false;
    this.bomb.diameter = 5;
    this.bomb.prevDiameter = 5;
    this.bomb.x = this.x + 20;
    this.bomb.y = 290;
    this.bomb.prevY = 295;
    this.bomb.released = false;
    this.bomb.flash = 0;
    this.weapons.bomb -= 1;
    this.emit({ type: 'bombLaunch', x: this.bomb.x, y: this.bomb.y });
  }

  private fireSeeker(): void {
    this.seeker.active = true;
    this.seeker.x = this.x + 18;
    this.seeker.y = 289;
    this.seeker.prevX = this.seeker.x;
    this.seeker.prevY = 295;
    this.seeker.target = this.nearestAlien();
    this.weapons.seeker -= 1;
    this.emit({ type: 'seeker', x: this.seeker.x, y: this.seeker.y });
  }

  private triggerTeleport(): void {
    this.teleport.active = true;
    this.teleport.outgoing = true;
    this.teleport.tick = 0;
    this.teleport.frame = 0;
    this.teleport.ready = false;
    this.teleport.originX = this.x;
    this.teleport.destX = this.x < TELEPORT_MID_X ? TELEPORT_RIGHT_X : TELEPORT_LEFT_X;

    for (const a of this.aliens) {
      if (a.firing) a.lostTrack = true;
    }
    this.emit({ type: 'teleportOut', x: this.x + 20, y: PLAYER_Y + 20 });
  }

  private processControls(): void {
    const k = this.keys;
    const lp = this.latchedPresses;
    this.moveDir = 0;

    if (!this.dying) {
      if (k[KEY.LEFT] && !k[KEY.RIGHT]) {
        if (this.x > PLAYER_MIN_X) {
          this.x = Math.max(PLAYER_MIN_X, this.x - PLAYER_SPEED);
        }
        this.moveDir = -1;
      } else if (k[KEY.RIGHT] && !k[KEY.LEFT]) {
        if (this.x < PLAYER_MAX_X) {
          this.x = Math.min(PLAYER_MAX_X, this.x + PLAYER_SPEED);
        }
        this.moveDir = 1;
      }

      // Weapons are locked while shields are held up (exact original tradeoff).
      if (!k[KEY.SHIELD]) {
        if ((k[KEY.LASER] || lp[KEY.LASER]) && !this.laser.active && this.weapons.laser > 0) {
          this.fireLaser();
        }
        if ((k[KEY.FIRE] || lp[KEY.FIRE]) && !this.shotsActive()) {
          this.fireBlaster();
        }
        if (k[KEY.BOMB] || lp[KEY.BOMB]) {
          if (!this.bomb.active) {
            this.fireBomb();
          } else if (!this.bomb.bursting && this.bomb.released) {
            this.bomb.bursting = true;
            this.emit({
              type: 'bombDetonate',
              x: this.bomb.x,
              y: this.bomb.y,
              maxDiameter: this.bomb.max,
            });
          }
        }
        if ((k[KEY.SEEKER] || lp[KEY.SEEKER]) && !this.seeker.active && this.weapons.seeker > 0) {
          this.fireSeeker();
        }
      }

      if (
        !this.teleport.active &&
        (k[KEY.TELEPORT] || lp[KEY.TELEPORT]) &&
        this.teleport.ready
      ) {
        this.triggerTeleport();
      }
    }

    if (k[KEY.PAUSE] || lp[KEY.PAUSE]) {
      this.phase = 'paused';
    }

    lp.fill(false);
  }

  private updateDeath(): void {
    this.deathTick += 1;
    if (this.deathTick > 1) {
      this.deathFrame += 1;
      this.deathTick = 0;
    }
    for (const p of this.playerDebris) {
      p.x += p.vx;
      p.y += p.vy;
    }
    if (this.deathFrame > DEATH_FRAMES) {
      this.dying = false;
      this.lives -= 1;
      if (this.lives < 0) {
        this.lives = 0;
        this.phase = 'gameover';
        this.restartDelay = 30;
        this.attractTick = 0;
        this.emit({ type: 'gameOver', score: this.score, level: this.level });
      } else {
        this.resetShip();
      }
    }
  }

  private updateStars(): void {
    for (const s of this.stars) {
      s.y += s.speed;
      if (s.y > WORLD_H - 15) {
        s.y = 0;
        s.prevY = 0;
        s.x = Math.trunc(this.random() * WORLD_W);
      }
    }
  }

  /**
   * Advances the simulation by exactly one canonical 40 ms tick.
   */
  step(): void {
    this.tickCount += 1;
    this.capturePreviousState();

    if (this.phase === 'title' || this.phase === 'gameover') {
      this.updateStars();
      this.attractTick = (this.attractTick + 1) % 400;
      if (this.restartDelay > 0) this.restartDelay -= 1;
      return;
    }

    if (this.phase === 'paused') {
      return;
    }

    this.updateStars();
    this.updateAliens();
    this.updateEnemyShots();
    this.updateShots();
    this.updateLaser();
    if (this.bomb.active) this.updateBomb();
    if (this.seeker.active) this.updateSeeker();
    if (this.teleport.active) this.updateTeleport();
    if (this.pickup.active) this.updatePickup();
    this.processControls();
    if (this.dying) this.updateDeath();
    if (this.invincible > 0) this.invincible -= 1;

    // Visual-rate counters synced strictly to simulation tick
    if (!this.dying && !this.teleport.active && this.invincible > 0) {
      this.invincibleFrame = (this.invincibleFrame + 1) % 4;
    }
    if (this.message.active) {
      this.message.flash = 1 - this.message.flash;
      this.message.tick += 1;
      if (this.message.tick > this.message.duration) {
        this.message.active = false;
      }
    }
    if (this.isShielded()) {
      this.weapons.shield = Math.max(0, this.weapons.shield - SHIELD_DRAIN_PER_TICK);
    }
    if (this.bomb.active && this.bomb.bursting) {
      this.bomb.flash = 1 - this.bomb.flash;
    }
    this.shieldFlash = 1 - this.shieldFlash;
  }
}
