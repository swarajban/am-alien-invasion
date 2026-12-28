import { describe, expect, it } from 'vitest';
import {
  ALIEN_COUNT,
  BOMB_BASE_MAX,
  BOMB_UPGRADE_STEP,
  INITIAL_DEPTH,
  INITIAL_LIVES,
  INVINCIBLE_TICKS,
  KEY,
  LASER_BASE_LENGTH,
  LASER_UPGRADE_STEP,
  MAX_TRACKING,
  PLAYER_MAX_X,
  PLAYER_MIN_X,
  PLAYER_SPEED,
  PLAYER_START_X,
  PLAYER_Y,
  SEEKER_BASE_TURN,
  SHIELD_DRAIN_PER_TICK,
  SHIELD_MAX,
  TELEPORT_LEFT_X,
  TELEPORT_RIGHT_X,
} from './constants';
import { AlienInvasionEngine } from './engine';

function seededRng(values: number[]): () => number {
  let idx = 0;
  return () => {
    const v = values[idx % values.length];
    idx += 1;
    return v;
  };
}

describe('AlienInvasionEngine — 1999 JavaGamePlay.com fidelity', () => {
  it('initializes a new run with 4 ships, 5/5/5 special ammo, full shield, and invincibility', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();

    expect(engine.phase).toBe('playing');
    expect(engine.lives).toBe(INITIAL_LIVES);
    expect(engine.x).toBe(PLAYER_START_X);
    expect(engine.invincible).toBe(INVINCIBLE_TICKS);
    expect(engine.weapons.laser).toBe(5);
    expect(engine.weapons.seeker).toBe(5);
    expect(engine.weapons.bomb).toBe(5);
    expect(engine.weapons.shield).toBe(SHIELD_MAX);
    expect(engine.weapons.triple).toBe(false);
    expect(engine.weapons.spread).toBe(false);
    expect(engine.aliens).toHaveLength(ALIEN_COUNT);
    expect(engine.level).toBe(0);
    expect(engine.tracking).toBe(0);
    expect(engine.depth).toBe(INITIAL_DEPTH);
  });

  it('moves horizontally at 10 px/tick and clamps to playfield bounds', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();

    engine.keyDown(KEY.LEFT);
    engine.step();
    expect(engine.x).toBe(PLAYER_START_X - PLAYER_SPEED);

    for (let i = 0; i < 30; i++) engine.step();
    expect(engine.x).toBe(PLAYER_MIN_X);
    engine.keyUp(KEY.LEFT);

    engine.keyDown(KEY.RIGHT);
    for (let i = 0; i < 50; i++) engine.step();
    expect(engine.x).toBe(PLAYER_MAX_X);
  });

  it('locks weapons while shield is active, drains 5 energy/tick, and absorbs enemy shots', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();
    engine.invincible = 0;

    engine.keyDown(KEY.SHIELD);
    engine.keyDown(KEY.FIRE);
    engine.keyDown(KEY.LASER);

    engine.aliens[0].firing = true;
    engine.aliens[0].shotX = engine.x + 20;
    engine.aliens[0].shotY = PLAYER_Y + 5;

    engine.step();

    expect(engine.dying).toBe(false);
    expect(engine.aliens[0].firing).toBe(false);
    expect(engine.shotsActive()).toBe(false);
    expect(engine.laser.active).toBe(false);
    expect(engine.weapons.shield).toBe(SHIELD_MAX - SHIELD_DRAIN_PER_TICK);

    const events = engine.drainEvents();
    expect(events.some((e) => e.type === 'shieldAbsorb')).toBe(true);
  });

  it('teleports across screen edges and breaks enemy projectile tracking lock', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();
    engine.x = 120;
    engine.aliens[0].firing = true;
    engine.aliens[0].lostTrack = false;

    engine.keyDown(KEY.TELEPORT);
    for (let i = 0; i < 6; i++) engine.step();

    expect(engine.x).toBe(TELEPORT_RIGHT_X);
    expect(engine.aliens[0].lostTrack).toBe(true);

    for (let i = 0; i < 6; i++) engine.step();
    expect(engine.x).toBe(TELEPORT_RIGHT_X);

    engine.keyUp(KEY.TELEPORT);
    engine.keyDown(KEY.TELEPORT);
    for (let i = 0; i < 6; i++) engine.step();
    expect(engine.x).toBe(TELEPORT_LEFT_X);
  });

  it('fires single, triple, and 5-shot spreader volleys one volley at a time', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();
    engine.entering = false;
    for (const a of engine.aliens) a.dead = true;

    engine.keyDown(KEY.FIRE);
    engine.step();
    expect(engine.shots.filter((s) => s.active)).toHaveLength(1);

    for (const s of engine.shots) s.active = false;
    engine.weapons.triple = true;
    engine.step();
    expect(engine.shots.filter((s) => s.active)).toHaveLength(3);

    for (const s of engine.shots) s.active = false;
    engine.weapons.spread = true;
    engine.step();
    expect(engine.shots.filter((s) => s.active)).toHaveLength(5);
  });

  it('pierces multiple aligned aliens with a single Laser beam', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();
    engine.entering = false;
    engine.ceiling = 240;
    engine.x = 160; // laser x = 180

    engine.aliens[0].x = 160;
    engine.aliens[0].y = 180;
    engine.aliens[0].vx = 0;
    engine.aliens[0].vy = 0;
    engine.aliens[1].x = 160;
    engine.aliens[1].y = 110;
    engine.aliens[1].vx = 0;
    engine.aliens[1].vy = 0;
    for (let i = 2; i < ALIEN_COUNT; i++) engine.aliens[i].dead = true;

    engine.keyDown(KEY.LASER);
    engine.step();
    engine.keyUp(KEY.LASER);
    expect(engine.weapons.laser).toBe(4);
    expect(engine.laser.active).toBe(true);

    for (let i = 0; i < 20; i++) engine.step();
    expect(engine.aliens[0].exploding || engine.aliens[0].dead).toBe(true);
    expect(engine.aliens[1].exploding || engine.aliens[1].dead).toBe(true);
  });

  it('launches Cluster Bomb on D, requires release + D to detonate, and drops pickup on 5th alien', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();
    engine.entering = false;
    engine.ceiling = 250;
    engine.x = 160; // bomb x = 180

    for (const a of engine.aliens) {
      a.x = 160;
      a.y = 210;
      a.vx = 0;
      a.vy = 0;
    }

    engine.keyDown(KEY.BOMB);
    engine.step();
    expect(engine.bomb.active).toBe(true);
    expect(engine.bomb.bursting).toBe(false);
    expect(engine.weapons.bomb).toBe(4);

    // Holding D must not detonate until released
    engine.step();
    expect(engine.bomb.bursting).toBe(false);

    // Release and press D again to detonate near aliens
    engine.keyUp(KEY.BOMB);
    for (let i = 0; i < 5; i++) engine.step();
    engine.keyDown(KEY.BOMB);
    engine.step();
    expect(engine.bomb.bursting).toBe(true);

    for (let i = 0; i < 6; i++) engine.step();
    expect(engine.aliens.every((a) => a.exploding || a.dead)).toBe(true);
    expect(engine.pickup.active).toBe(true);
  });

  it('locks Heat Seeker onto nearest living alien and destroys it', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();
    engine.entering = false;
    engine.ceiling = 200;
    engine.x = 160;

    for (let i = 0; i < ALIEN_COUNT; i++) {
      engine.aliens[i].x = 40 + i * 70;
      engine.aliens[i].y = 140;
      engine.aliens[i].vx = 0;
      engine.aliens[i].vy = 0;
    }
    engine.keyDown(KEY.SEEKER);
    engine.step();
    engine.keyUp(KEY.SEEKER);
    expect(engine.seeker.target).toBe(2);
    expect(engine.weapons.seeker).toBe(4);

    for (let i = 0; i < 18; i++) engine.step();
    expect(engine.aliens[2].exploding || engine.aliens[2].dead).toBe(true);
  });

  it('implements all 9 pickup outcomes and upgrades accurately', () => {
    // Triple upgrade (roll >= 0.75)
    const e1 = new AlienInvasionEngine(seededRng([0.8]));
    e1.collectPickup();
    expect(e1.weapons.triple).toBe(true);
    // Spreader upgrade on second >= 0.75
    e1.collectPickup();
    expect(e1.weapons.spread).toBe(true);

    // Ammo, shield, and weapon upgrades using a queued RNG after construction
    const testSecondRoll = (r2: number) => {
      const queue: number[] = [];
      const eng = new AlienInvasionEngine(() => (queue.length > 0 ? queue.shift()! : 0.5));
      eng.weapons.shield = 200;
      queue.push(0.1, r2);
      eng.collectPickup();
      return eng;
    };

    expect(testSecondRoll(0.1).weapons.bomb).toBe(10);
    expect(testSecondRoll(0.3).weapons.seeker).toBe(10);
    expect(testSecondRoll(0.5).weapons.laser).toBe(10);
    expect(testSecondRoll(0.7).weapons.shield).toBe(SHIELD_MAX);
    expect(testSecondRoll(0.84).seeker.speed).toBe(SEEKER_BASE_TURN + 1);
    expect(testSecondRoll(0.9).laser.length).toBe(LASER_BASE_LENGTH + LASER_UPGRADE_STEP);
    expect(testSecondRoll(0.98).bomb.max).toBe(BOMB_BASE_MAX + BOMB_UPGRADE_STEP);
  });

  it('escalates tracking at waves 5, 10, 15, 20 and depth to 220 after wave 20', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();

    const clearOneWave = () => {
      engine.entering = false;
      for (const a of engine.aliens) {
        a.exploding = true;
        a.explosion = 24;
      }
      engine.step();
    };

    for (let w = 1; w <= 4; w++) clearOneWave();
    expect(engine.level).toBe(4);
    expect(engine.tracking).toBe(0);

    clearOneWave(); // wave 5
    expect(engine.tracking).toBe(1);

    for (let w = 6; w <= 10; w++) clearOneWave();
    expect(engine.tracking).toBe(2);

    for (let w = 11; w <= 15; w++) clearOneWave();
    expect(engine.tracking).toBe(3);

    for (let w = 16; w <= 20; w++) clearOneWave();
    expect(engine.tracking).toBe(MAX_TRACKING);
    expect(engine.depth).toBe(INITIAL_DEPTH);

    clearOneWave(); // wave 21 -> depth increases (+20)
    expect(engine.depth).toBe(INITIAL_DEPTH + 20);

    // 100 -> 120 -> 140 -> 160 -> 180 -> 200 -> 220 (canonical < 210 check stops at 220)
    for (let w = 22; w <= 30; w++) clearOneWave();
    expect(engine.depth).toBe(220);
  });

  it('resets upgrades on death and transitions to gameover when all 4 ships are lost', () => {
    const engine = new AlienInvasionEngine(seededRng([0.5]));
    engine.start();
    engine.weapons.triple = true;
    engine.weapons.spread = true;

    for (let ship = 0; ship < 4; ship++) {
      engine.invincible = 0;
      engine.aliens[0].firing = true;
      engine.aliens[0].shotX = engine.x + 20;
      engine.aliens[0].shotY = PLAYER_Y + 10;
      engine.step();
      expect(engine.dying).toBe(true);

      for (let i = 0; i < 60; i++) engine.step();

      if (ship < 3) {
        expect(engine.phase).toBe('playing');
        expect(engine.weapons.triple).toBe(false);
        expect(engine.weapons.spread).toBe(false);
        expect(engine.invincible).toBeGreaterThan(0);
      }
    }

    expect(engine.phase).toBe('gameover');
    expect(engine.lives).toBe(0);
  });
});
