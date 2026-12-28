/**
 * Canonical constants matching Ben Librojo's 1999 JavaGamePlay.com "Alien Invasion".
 * Logical playfield is 400 x 350 with a fixed 40 ms (25 Hz) simulation tick.
 */

export const WORLD_W = 400;
export const WORLD_H = 350;
export const STEP_MS = 40;

export const PLAYER_W = 40;
export const PLAYER_H = 40;
export const PLAYER_Y = 295;
export const PLAYER_START_X = 160;
export const PLAYER_MIN_X = 9;
export const PLAYER_MAX_X = 350;
export const PLAYER_SPEED = 10;

export const ALIEN_COUNT = 5;
export const ALIEN_W = 40;
export const ALIEN_H = 40;
export const ALIEN_MIN_X = 11;
export const ALIEN_MAX_X = 350;
export const ALIEN_MIN_Y = 50;
export const ALIEN_SHOT_SPEED = 5;
export const ALIEN_SHOT_MAX_Y = 344;
export const ALIEN_ENTRY_SPEED = 5;

export const INITIAL_LIVES = 3; // 3 reserve ships + 1 active = 4 total ships
export const INVINCIBLE_TICKS = 100; // 4.0 seconds
export const DEATH_FRAMES = 24;
export const EXPLOSION_TICKS = 24;

export const INITIAL_LASER_AMMO = 5;
export const INITIAL_BOMB_AMMO = 5;
export const INITIAL_SEEKER_AMMO = 5;
export const SHIELD_MAX = 1000;
export const SHIELD_DRAIN_PER_TICK = 5;

export const BLASTER_SPEED = 10;
export const LASER_SPEED = 15;
export const LASER_BASE_LENGTH = 40;
export const LASER_UPGRADE_STEP = 40;

export const BOMB_SPEED = 10;
export const BOMB_BASE_MAX = 100;
export const BOMB_UPGRADE_STEP = 50;
export const BOMB_EXPAND_SPEED = 5;

export const SEEKER_SPEED_Y = 12;
export const SEEKER_BASE_TURN = 3;

export const PICKUP_SIZE = 20;
export const PICKUP_SPEED_Y = 6;

export const TELEPORT_LEFT_X = 1;
export const TELEPORT_RIGHT_X = 359;
export const TELEPORT_MID_X = 180;
export const TELEPORT_PHASE_TICKS = 3;

export const TRACKING_MILESTONES = [5, 10, 15, 20] as const;
export const MAX_TRACKING = 4;
export const INITIAL_DEPTH = 100;
export const DEPTH_STEP = 20;
export const MAX_DEPTH = 210;

export const STAR_COUNT = 28;
export const DEBRIS_COUNT = 20;

export const KEY = {
  LEFT: 0,
  RIGHT: 1,
  FIRE: 2,
  PAUSE: 3,
  LASER: 4,
  SHIELD: 5,
  TELEPORT: 6,
  BOMB: 7,
  SEEKER: 8,
} as const;

export type KeyCode = (typeof KEY)[keyof typeof KEY];
