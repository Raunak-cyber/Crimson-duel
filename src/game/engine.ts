import { computeWeaponMetrics, SIGNATURE_WEAPONS } from './weapons.ts';
import type {
  ArenaState,
  CombatEvent,
  EnemyKind,
  FighterState,
  GameMode,
  Platform,
  PlayerInput,
  Projectile,
  RunSummary,
  StickmanFighter,
  WeaponDef,
} from './types.ts';

export const ARENA_WIDTH = 1280;
export const ARENA_HEIGHT = 720;
export const GROUND_Y = 630;
export const GRAVITY = 1950;
export const MAX_FALL_SPEED = 1050;
export const MOVE_ACCEL = 3200;
export const AIR_ACCEL = 2100;
export const MAX_RUN_SPEED = 410;
export const JUMP_VELOCITY = -760;
export const DASH_SPEED = 940;
export const DASH_DURATION = 0.16;

export const SASH_COLORS = ['#E11D2E', '#F5ECEE', '#F59E0B', '#FB7185'];

export const EMPTY_INPUT: PlayerInput = {
  left: false,
  right: false,
  jump: false,
  down: false,
  attack: false,
  special: false,
  dash: false,
};

export function createArenaPlatforms(): Platform[] {
  return [
    { id: 'main_floor', x: 70, y: GROUND_Y, w: ARENA_WIDTH - 140, h: 48, passThrough: false },
    { id: 'left_ledge', x: 145, y: 470, w: 250, h: 16, passThrough: true },
    { id: 'right_ledge', x: ARENA_WIDTH - 395, y: 470, w: 250, h: 16, passThrough: true },
    { id: 'center_altar', x: ARENA_WIDTH / 2 - 170, y: 340, w: 340, h: 16, passThrough: true },
  ];
}

export interface PlayerSetup {
  id: string;
  name: string;
  slotIndex: number;
  weapon: WeaponDef;
  isBot?: boolean;
  team?: StickmanFighter['team'];
}

export function createFighter(params: {
  id: string;
  name: string;
  slotIndex: number;
  team: StickmanFighter['team'];
  x: number;
  y: number;
  facing: 1 | -1;
  weapon: WeaponDef;
  isBot?: boolean;
  isEnemy?: boolean;
  enemyKind?: EnemyKind;
  maxHp?: number;
  lives?: number;
}): StickmanFighter {
  const maxHp = params.maxHp ?? 100;
  const metrics = computeWeaponMetrics(params.weapon);
  return {
    id: params.id,
    name: params.name,
    slotIndex: params.slotIndex,
    team: params.team,
    isBot: Boolean(params.isBot),
    isEnemy: Boolean(params.isEnemy),
    enemyKind: params.enemyKind,
    x: params.x,
    y: params.y,
    vx: 0,
    vy: 0,
    facing: params.facing,
    grounded: false,
    dropThroughTimer: 0,
    coyoteTimer: 0,
    jumpBuffer: 0,
    attackBuffer: 0,
    specialBuffer: 0,
    dashBuffer: 0,
    hp: maxHp,
    maxHp,
    stamina: 100,
    maxStamina: 100,
    specialCooldown: 0,
    maxSpecialCooldown: metrics.specialCooldownSec,
    lives: params.lives ?? (params.isEnemy ? 1 : 3),
    respawnTimer: 0,
    alive: true,
    state: 'idle',
    stateTimer: 0,
    attackPhaseDuration: 0,
    comboStep: 0,
    comboResetTimer: 0,
    attackHasHitIds: [],
    prevAttackHeld: false,
    prevJumpHeld: false,
    prevSpecialHeld: false,
    prevDashHeld: false,
    hitFlashTimer: 0,
    invulnTimer: params.isEnemy ? 0.25 : 1.0,
    stunTimer: 0,
    koTimer: 0,
    squashX: 1,
    squashY: 1,
    gaitPhase: 0,
    trailPositions: [],
    weapon: params.weapon,
    sashColor: params.isEnemy
      ? '#991B1B'
      : SASH_COLORS[params.slotIndex % SASH_COLORS.length],
    kills: 0,
    damageDealt: 0,
    score: 0,
    aiState: 'seek',
    aiTimer: 0.35,
    telegraphTimer: 0,
    aiTargetId: null,
  };
}

export function createArenaState(mode: GameMode, players: PlayerSetup[]): ArenaState {
  const platforms = createArenaPlatforms();
  const isVersus = mode === 'local_versus' || mode === 'online_versus';
  const spawnXs = [260, ARENA_WIDTH - 260, 440, ARENA_WIDTH - 440];

  const fighters: StickmanFighter[] = players.map((p, i) => {
    const x = spawnXs[i % spawnXs.length];
    const facing: 1 | -1 = x < ARENA_WIDTH / 2 ? 1 : -1;
    const team: StickmanFighter['team'] =
      p.team ??
      (isVersus
        ? (`p${(i % 4) + 1}` as StickmanFighter['team'])
        : 'heroes');

    return createFighter({
      id: p.id,
      name: p.name,
      slotIndex: p.slotIndex,
      team,
      x,
      y: GROUND_Y - 1,
      facing,
      weapon: p.weapon,
      isBot: p.isBot,
      isEnemy: false,
      maxHp: isVersus ? 130 : 160,
      lives: isVersus ? 3 : 3,
    });
  });

  const isCoop = mode === 'local_coop' || mode === 'online_coop';
  return {
    mode,
    tick: 0,
    elapsedSec: 0,
    wave: 1,
    waveState: isCoop ? 'fighting' : 'fighting',
    waveTimer: 0,
    enemiesRemainingToSpawn: isCoop ? computeWaveEnemyCount(1, fighters.length) : 0,
    spawnTimer: isCoop ? 1.8 : 0, // Friendly 1.8s opening grace before wave 1 enemy drops in
    hitstopTimer: 0,
    outcome: 'ongoing',
    winnerId: null,
    winnerName: null,
    platforms,
    fighters,
    projectiles: [],
    events: [],
    nextIdCounter: 1,
  };
}

export function computeWaveEnemyCount(wave: number, heroCount: number): number {
  const base = 2 + Math.floor(wave * 1.4);
  const partyBonus = Math.max(0, heroCount - 1) * Math.max(1, Math.floor(wave * 0.8));
  return Math.min(18, base + partyBonus);
}

function getEnemyWeapon(kind: EnemyKind): WeaponDef {
  switch (kind) {
    case 'swarmer':
      return {
        ...SIGNATURE_WEAPONS[2],
        id: 'enemy_claws',
        name: 'Ash Claws',
        damage: 3,
        speed: 8,
        reach: 4,
        knockback: 3,
        bladeColor: '#DC2626',
        trailColor: '#991B1B',
        glowColor: '#EF4444',
      };
    case 'marksman':
      return {
        ...SIGNATURE_WEAPONS[4],
        id: 'enemy_bow',
        name: 'Ember Bow',
        damage: 4,
        speed: 5,
        reach: 9,
        knockback: 4,
        bladeColor: '#F59E0B',
        trailColor: '#B91C1C',
        glowColor: '#FB923C',
      };
    case 'charger':
      return {
        ...SIGNATURE_WEAPONS[5],
        id: 'enemy_horns',
        name: 'Iron Greataxe',
        damage: 6,
        speed: 4,
        reach: 6,
        knockback: 8,
        bladeColor: '#A8A29E',
        trailColor: '#7F1D1D',
        glowColor: '#EF4444',
      };
    case 'warden':
      return {
        ...SIGNATURE_WEAPONS[1],
        id: 'enemy_halberd',
        name: 'Warden Blade',
        damage: 5,
        speed: 5,
        reach: 7,
        knockback: 6,
        bladeColor: '#D6D3D1',
        trailColor: '#991B1B',
        glowColor: '#F87171',
      };
    case 'boss':
      return {
        ...SIGNATURE_WEAPONS[3],
        id: 'enemy_overlord_scythe',
        name: 'Overlord Reaver',
        damage: 8,
        speed: 6,
        reach: 9,
        knockback: 8,
        bladeColor: '#F43F5E',
        trailColor: '#9F1239',
        glowColor: '#FB7185',
      };
  }
}

function pickEnemyKindForWave(wave: number, roll: number): EnemyKind {
  if (wave === 1) {
    return roll < 0.72 ? 'swarmer' : 'marksman';
  }
  if (wave === 2) {
    if (roll < 0.45) return 'swarmer';
    if (roll < 0.75) return 'marksman';
    return 'charger';
  }
  if (roll < 0.34) return 'swarmer';
  if (roll < 0.58) return 'marksman';
  if (roll < 0.80) return 'charger';
  return 'warden';
}

function spawnWaveEnemy(state: ArenaState, forceBoss = false): void {
  const idNum = state.nextIdCounter++;
  // Deterministic pseudo-random based on tick + idNum so tests & replays stay clean
  const seed = ((state.tick * 73 + idNum * 137) % 1000) / 1000;
  const kind: EnemyKind = forceBoss ? 'boss' : pickEnemyKindForWave(state.wave, seed);
  const fromLeft = idNum % 2 === 0;
  const x = fromLeft ? 130 + (idNum % 3) * 45 : ARENA_WIDTH - 130 - (idNum % 3) * 45;
  const y = kind === 'marksman' ? 320 : 220;

  const hpScale = 1 + (state.wave - 1) * 0.14;
  const baseHpMap: Record<EnemyKind, number> = {
    swarmer: 44,
    marksman: 48,
    charger: 78,
    warden: 90,
    boss: 260,
  };
  const labelMap: Record<EnemyKind, string> = {
    swarmer: 'Ash Stalker',
    marksman: 'Crimson Marksman',
    charger: 'Obsidian Brute',
    warden: 'Iron Warden',
    boss: 'Crimson Overlord',
  };

  const enemy = createFighter({
    id: `enemy_${idNum}`,
    name: labelMap[kind],
    slotIndex: 99,
    team: 'enemies',
    x,
    y,
    facing: fromLeft ? 1 : -1,
    weapon: getEnemyWeapon(kind),
    isBot: true,
    isEnemy: true,
    enemyKind: kind,
    maxHp: Math.round(baseHpMap[kind] * hpScale),
    lives: 1,
  });
  enemy.aiTimer = 0.25 + seed * 0.3;
  state.fighters.push(enemy);
}

function areHostile(a: StickmanFighter, b: StickmanFighter): boolean {
  if (a.id === b.id) return false;
  return a.team !== b.team;
}

function computeBotInput(
  bot: StickmanFighter,
  state: ArenaState,
  dt: number,
  allowAttackToken: boolean
): PlayerInput {
  const input: PlayerInput = { ...EMPTY_INPUT };
  if (!bot.alive || bot.state === 'ko' || bot.stunTimer > 0) return input;

  // Pick nearest hostile target
  let nearest: StickmanFighter | null = null;
  let nearestDist = Infinity;
  for (const other of state.fighters) {
    if (!other.alive || other.state === 'ko') continue;
    if (!areHostile(bot, other)) continue;
    const d = Math.hypot(other.x - bot.x, other.y - bot.y);
    if (d < nearestDist) {
      nearestDist = d;
      nearest = other;
    }
  }
  if (!nearest) return input;

  const dx = nearest.x - bot.x;
  const dy = nearest.y - bot.y;
  const absDx = Math.abs(dx);
  const kind = bot.enemyKind;

  // Handle active telegraph windup
  if (bot.telegraphTimer > 0) {
    bot.telegraphTimer -= dt;
    bot.facing = dx >= 0 ? 1 : -1;
    if (bot.telegraphTimer <= 0) {
      if (kind === 'charger') {
        bot.aiState = 'charge';
        bot.aiTimer = 0.45;
        bot.vx = bot.facing * 720;
        bot.state = 'active';
        bot.stateTimer = 0.42;
        bot.attackPhaseDuration = 0.42;
        bot.attackHasHitIds = [];
      } else if (kind === 'marksman') {
        input.attack = true;
      } else if (kind === 'boss') {
        input.special = bot.specialCooldown <= 0;
        if (!input.special) input.attack = true;
      }
    }
    return input;
  }

  bot.aiTimer -= dt;

  if (bot.aiState === 'charge' && bot.aiTimer > 0) {
    bot.vx = bot.facing * 680;
    return input;
  } else if (bot.aiState === 'charge') {
    bot.aiState = 'seek';
  }

  // Distinct movement/behavior policies by archetype
  if (kind === 'marksman') {
    // Kiter / Ranged policy: stay 240-440px away, climb platforms for high ground
    if (absDx < 200) {
      if (dx > 0) input.left = true;
      else input.right = true;
      if (bot.grounded && bot.aiTimer <= 0) {
        input.jump = true;
        bot.aiTimer = 0.8;
      }
    } else if (absDx > 480) {
      if (dx > 0) input.right = true;
      else input.left = true;
    } else {
      bot.facing = dx >= 0 ? 1 : -1;
      if (allowAttackToken && bot.aiTimer <= 0 && Math.abs(dy) < 120) {
        bot.telegraphTimer = 0.55;
        bot.aiTimer = 1.6;
      }
    }
    if (dy < -90 && bot.grounded && Math.abs(dx) < 260) {
      input.jump = true;
    }
    return input;
  }

  if (kind === 'charger') {
    // Line-of-sight charger policy: line up horizontally, telegraph crouch, then bull rush
    if (Math.abs(dy) > 70) {
      if (dx > 0) input.right = true;
      else input.left = true;
      if (dy < -60 && bot.grounded) input.jump = true;
      if (dy > 75 && bot.grounded) input.down = true;
    } else if (absDx > 290) {
      if (dx > 0) input.right = true;
      else input.left = true;
    } else if (allowAttackToken && bot.aiTimer <= 0 && bot.state === 'idle') {
      bot.telegraphTimer = 0.62;
      bot.aiTimer = 2.1;
      bot.facing = dx >= 0 ? 1 : -1;
    } else if (absDx < 85 && allowAttackToken && bot.aiTimer <= 0) {
      input.attack = true;
      bot.aiTimer = 1.0;
    }
    return input;
  }

  if (kind === 'warden') {
    // Shielded front policy: steady march, blocks frontal light attacks while idle/run, counter-swings
    if (absDx > 78) {
      if (dx > 0) input.right = true;
      else input.left = true;
    }
    if (dy < -75 && bot.grounded) input.jump = true;
    if (dy > 85 && bot.grounded) input.down = true;
    if (absDx <= 92 && Math.abs(dy) < 75 && allowAttackToken && bot.aiTimer <= 0) {
      input.attack = true;
      bot.aiTimer = 1.25;
    }
    return input;
  }

  if (kind === 'boss') {
    // Multi-phase boss policy: closes gap, jumps platforms, alternates combo & special wave
    if (absDx > 110) {
      if (dx > 0) input.right = true;
      else input.left = true;
    }
    if (dy < -85 && bot.grounded) input.jump = true;
    if (dy > 90 && bot.grounded) input.down = true;
    if (bot.aiTimer <= 0 && bot.state !== 'windup' && bot.state !== 'active') {
      if (absDx > 220 && bot.specialCooldown <= 0) {
        bot.telegraphTimer = 0.52;
        bot.aiTimer = 2.4;
      } else if (absDx <= 125 && Math.abs(dy) < 90) {
        input.attack = true;
        bot.aiTimer = 0.65;
      }
    }
    return input;
  }

  // Swarmer or AI sparring ally/opponent
  const metrics = computeWeaponMetrics(bot.weapon);
  const desiredRange = metrics.isRanged ? 340 : metrics.rangePx * 0.85;
  if (absDx > desiredRange) {
    if (dx > 0) input.right = true;
    else input.left = true;
  } else if (metrics.isRanged && absDx < 150) {
    if (dx > 0) input.left = true;
    else input.right = true;
  }

  if (dy < -70 && bot.grounded) {
    input.jump = true;
  } else if (dy > 85 && bot.grounded) {
    input.down = true;
  }

  if (!bot.isEnemy && absDx > 240 && bot.stamina > 45 && bot.aiTimer <= 0) {
    input.dash = true;
    bot.aiTimer = 1.2;
  }

  if (
    absDx <= desiredRange + 25 &&
    Math.abs(dy) < 85 &&
    allowAttackToken &&
    bot.aiTimer <= 0
  ) {
    if (!bot.isEnemy && bot.specialCooldown <= 0 && absDx > 110) {
      input.special = true;
      bot.aiTimer = 0.9;
    } else {
      input.attack = true;
      bot.aiTimer = bot.isEnemy ? 0.72 : 0.34;
    }
  }

  return input;
}

function spawnProjectile(
  state: ArenaState,
  owner: StickmanFighter,
  opts: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    radius: number;
    damage: number;
    knockback: number;
    color: string;
    life: number;
    kind: Projectile['kind'];
    piercing?: boolean;
  }
): void {
  const proj: Projectile = {
    id: `proj_${state.nextIdCounter++}`,
    ownerId: owner.id,
    team: owner.team,
    x: opts.x,
    y: opts.y,
    vx: opts.vx,
    vy: opts.vy,
    radius: opts.radius,
    damage: opts.damage,
    knockback: opts.knockback,
    color: opts.color,
    life: opts.life,
    maxLife: opts.life,
    kind: opts.kind,
    piercing: opts.piercing,
    hitIds: [],
  };
  state.projectiles.push(proj);
}

function startAttack(state: ArenaState, f: StickmanFighter): void {
  const metrics = computeWeaponMetrics(f.weapon);
  if (f.stamina < metrics.staminaCost * 0.45 && !f.isEnemy) return;

  f.stamina = Math.max(0, f.stamina - metrics.staminaCost * 0.55);
  if (f.comboResetTimer > 0) {
    f.comboStep = ((f.comboStep + 1) % 3) as 0 | 1 | 2;
  } else {
    f.comboStep = 0;
  }
  f.comboResetTimer = 0.65;
  f.state = 'windup';
  const comboSpeedMul = f.comboStep === 2 ? 1.15 : 0.92;
  f.stateTimer = metrics.windupSec * comboSpeedMul;
  f.attackPhaseDuration = f.stateTimer;
  f.attackHasHitIds = [];
  f.attackBuffer = 0;
}

function triggerSpecial(state: ArenaState, f: StickmanFighter): void {
  if (f.specialCooldown > 0) return;
  const metrics = computeWeaponMetrics(f.weapon);
  f.specialCooldown = metrics.specialCooldownSec;
  f.specialBuffer = 0;
  f.state = 'special';
  f.stateTimer = 0.28;
  f.attackPhaseDuration = 0.28;
  f.attackHasHitIds = [];

  const color = f.weapon.glowColor;
  state.events.push({
    type: 'special',
    x: f.x,
    y: f.y - 34,
    color,
    heavy: true,
    attackerId: f.id,
  });

  switch (f.weapon.special) {
    case 'crimson_wave': {
      spawnProjectile(state, f, {
        x: f.x + f.facing * 30,
        y: f.y - 36,
        vx: f.facing * 760,
        vy: 0,
        radius: 24,
        damage: Math.round(metrics.baseDamage * 1.45),
        knockback: metrics.knockbackForce * 1.15,
        color,
        life: 1.15,
        kind: 'wave',
        piercing: true,
      });
      break;
    }
    case 'phantom_dash': {
      f.vx = f.facing * 1080;
      f.vy = -60;
      f.invulnTimer = Math.max(f.invulnTimer, 0.26);
      f.state = 'active';
      f.stateTimer = 0.22;
      f.attackPhaseDuration = 0.22;
      break;
    }
    case 'meteor_slam': {
      f.vy = 780;
      f.vx = f.facing * 180;
      spawnProjectile(state, f, {
        x: f.x - 24,
        y: f.y - 12,
        vx: -520,
        vy: 0,
        radius: 20,
        damage: Math.round(metrics.baseDamage * 1.25),
        knockback: metrics.knockbackForce * 1.2,
        color,
        life: 0.65,
        kind: 'shockwave',
        piercing: true,
      });
      spawnProjectile(state, f, {
        x: f.x + 24,
        y: f.y - 12,
        vx: 520,
        vy: 0,
        radius: 20,
        damage: Math.round(metrics.baseDamage * 1.25),
        knockback: metrics.knockbackForce * 1.2,
        color,
        life: 0.65,
        kind: 'shockwave',
        piercing: true,
      });
      break;
    }
    case 'ember_volley': {
      const angles = [-0.18, 0, 0.18];
      for (const ang of angles) {
        spawnProjectile(state, f, {
          x: f.x + f.facing * 26,
          y: f.y - 40,
          vx: Math.cos(ang) * f.facing * 820,
          vy: Math.sin(ang) * 820,
          radius: 10,
          damage: Math.round(metrics.baseDamage * 0.85),
          knockback: metrics.knockbackForce * 0.75,
          color,
          life: 0.95,
          kind: 'ember',
        });
      }
      break;
    }
    case 'blood_whirl': {
      f.invulnTimer = Math.max(f.invulnTimer, 0.24);
      f.state = 'active';
      f.stateTimer = 0.24;
      f.attackPhaseDuration = 0.24;
      break;
    }
  }
}

function applyDamage(
  state: ArenaState,
  attacker: StickmanFighter | null,
  target: StickmanFighter,
  rawDamage: number,
  knockbackX: number,
  knockbackY: number,
  heavy: boolean
): void {
  if (!target.alive || target.state === 'ko' || target.invulnTimer > 0) return;

  // Warden frontal block against non-heavy hits
  if (
    target.enemyKind === 'warden' &&
    !heavy &&
    (target.state === 'idle' || target.state === 'run') &&
    Math.sign(knockbackX) !== target.facing
  ) {
    // Blocked!
    target.vx = knockbackX * 0.25;
    state.events.push({
      type: 'parry',
      x: target.x + target.facing * 18,
      y: target.y - 38,
      color: '#F59E0B',
      heavy: false,
      targetId: target.id,
      attackerId: attacker?.id,
    });
    return;
  }

  const dmg = Math.max(1, Math.round(rawDamage));
  target.hp = Math.max(0, target.hp - dmg);
  target.hitFlashTimer = 0.09;
  target.vx = knockbackX;
  target.vy = knockbackY;
  target.telegraphTimer = 0;

  if (attacker) {
    attacker.damageDealt += dmg;
    attacker.score += dmg * 2;
  }

  if (heavy) {
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
  } else {
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.025);
  }

  state.events.push({
    type: 'hit',
    x: target.x,
    y: target.y - 40,
    vx: knockbackX * 0.25,
    vy: knockbackY * 0.25,
    damage: dmg,
    color: attacker?.weapon.trailColor ?? '#E11D2E',
    heavy,
    targetId: target.id,
    attackerId: attacker?.id,
  });

  if (target.hp <= 0) {
    target.state = 'ko';
    target.koTimer = 0.42;
    target.vx = knockbackX * 1.25;
    target.vy = Math.min(-340, knockbackY * 1.15);
    target.lives = Math.max(0, target.lives - 1);
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.075);

    if (attacker) {
      attacker.kills += 1;
      attacker.score += target.enemyKind === 'boss' ? 800 : 150;
    }

    state.events.push({
      type: 'kill',
      x: target.x,
      y: target.y - 36,
      color: target.sashColor,
      heavy: true,
      targetId: target.id,
      attackerId: attacker?.id,
    });
  } else {
    target.state = 'hurt';
    target.stunTimer = heavy ? 0.22 : 0.13;
    target.stateTimer = target.stunTimer;
    target.squashX = 0.82;
    target.squashY = 1.2;
  }
}

export function stepArena(
  state: ArenaState,
  rawDt: number,
  inputsByFighterId: Record<string, PlayerInput>
): CombatEvent[] {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  state.events = [];

  if (state.outcome !== 'ongoing') {
    return state.events;
  }

  // Hitstop freezes simulation physics while visual shake/flash ticks in renderer
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return state.events;
  }

  state.tick += 1;
  state.elapsedSec += dt;

  // Count active enemy attack tokens so crowds remain readable
  let activeEnemyAttackers = 0;
  for (const f of state.fighters) {
    if (
      f.isEnemy &&
      f.alive &&
      (f.state === 'windup' || f.state === 'active' || f.telegraphTimer > 0)
    ) {
      activeEnemyAttackers++;
    }
  }
  const maxAttackTokens = Math.min(5, 2 + Math.floor(state.wave * 0.5));

  // Step each fighter
  for (const f of state.fighters) {
    // Handle KO dissolve/respawn timer
    if (f.state === 'ko') {
      f.koTimer -= dt;
      f.vy += GRAVITY * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vx *= 0.94;
      if (f.y > GROUND_Y) {
        f.y = GROUND_Y;
        f.vy = 0;
      }
      if (f.koTimer <= 0) {
        if (!f.isEnemy && f.lives > 0) {
          f.hp = f.maxHp;
          f.stamina = f.maxStamina;
          f.x = f.slotIndex % 2 === 0 ? 310 : ARENA_WIDTH - 310;
          f.y = 260;
          f.vx = 0;
          f.vy = 0;
          f.state = 'fall';
          f.invulnTimer = 1.6;
          f.alive = true;
        } else {
          f.alive = false;
        }
      }
      continue;
    }

    if (!f.alive) continue;

    // Decay timers & squash
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    f.invulnTimer = Math.max(0, f.invulnTimer - dt);
    f.specialCooldown = Math.max(0, f.specialCooldown - dt);
    f.comboResetTimer = Math.max(0, f.comboResetTimer - dt);
    f.dropThroughTimer = Math.max(0, f.dropThroughTimer - dt);
    f.stunTimer = Math.max(0, f.stunTimer - dt);
    f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);
    f.jumpBuffer = Math.max(0, f.jumpBuffer - dt);
    f.attackBuffer = Math.max(0, f.attackBuffer - dt);
    f.specialBuffer = Math.max(0, f.specialBuffer - dt);
    f.dashBuffer = Math.max(0, f.dashBuffer - dt);
    f.squashX += (1 - f.squashX) * Math.min(1, dt * 16);
    f.squashY += (1 - f.squashY) * Math.min(1, dt * 16);

    // Regenerate stamina when not attacking/dashing
    if (f.state !== 'dash' && f.state !== 'active' && f.state !== 'windup') {
      f.stamina = Math.min(f.maxStamina, f.stamina + 34 * dt);
    }

    // Fade dash afterimages
    for (let i = f.trailPositions.length - 1; i >= 0; i--) {
      f.trailPositions[i].alpha -= dt * 4.5;
      if (f.trailPositions[i].alpha <= 0) {
        f.trailPositions.splice(i, 1);
      }
    }

    // Resolve input (human or bot)
    let input: PlayerInput;
    if (f.isBot) {
      const canGetToken = !f.isEnemy || activeEnemyAttackers < maxAttackTokens;
      input = computeBotInput(f, state, dt, canGetToken);
      if (
        f.isEnemy &&
        (input.attack || input.special || f.telegraphTimer > 0)
      ) {
        activeEnemyAttackers++;
      }
    } else {
      input = inputsByFighterId[f.id] ?? EMPTY_INPUT;
    }

    // Edge-triggered one-shot buffers
    const jumpJustPressed = input.jump && !f.prevJumpHeld;
    const attackJustPressed = input.attack && !f.prevAttackHeld;
    const specialJustPressed = input.special && !f.prevSpecialHeld;
    const dashJustPressed = input.dash && !f.prevDashHeld;

    if (jumpJustPressed) f.jumpBuffer = 0.12;
    if (attackJustPressed) f.attackBuffer = 0.13;
    if (specialJustPressed) f.specialBuffer = 0.13;
    if (dashJustPressed) f.dashBuffer = 0.12;

    // Variable jump height cut on early release
    if (!input.jump && f.prevJumpHeld && f.vy < -180 && f.state !== 'dash') {
      f.vy *= 0.45;
    }

    f.prevJumpHeld = input.jump;
    f.prevAttackHeld = input.attack;
    f.prevSpecialHeld = input.special;
    f.prevDashHeld = input.dash;

    // Drop through pass-through platform
    if (input.down && f.grounded) {
      f.dropThroughTimer = 0.18;
    }

    // State transitions
    const canAct =
      f.stunTimer <= 0 &&
      f.state !== 'windup' &&
      f.state !== 'active' &&
      f.state !== 'recovery' &&
      f.state !== 'dash' &&
      f.state !== 'special' &&
      f.state !== 'hurt';

    if (canAct) {
      // Dash
      if (f.dashBuffer > 0 && f.stamina >= 22) {
        f.dashBuffer = 0;
        f.stamina -= 22;
        if (input.left) f.facing = -1;
        else if (input.right) f.facing = 1;
        f.state = 'dash';
        f.stateTimer = DASH_DURATION;
        f.invulnTimer = Math.max(f.invulnTimer, DASH_DURATION);
        f.vx = f.facing * DASH_SPEED;
        f.vy = Math.min(f.vy, 0) * 0.2;
        f.squashX = 1.24;
        f.squashY = 0.78;
        state.events.push({
          type: 'dash',
          x: f.x,
          y: f.y - 30,
          color: f.sashColor,
          attackerId: f.id,
        });
      } else if (f.specialBuffer > 0 && f.specialCooldown <= 0) {
        triggerSpecial(state, f);
      } else if (f.attackBuffer > 0) {
        startAttack(state, f);
      }
    }

    // Handle active combat phases
    if (f.state === 'dash') {
      f.stateTimer -= dt;
      if (state.tick % 2 === 0) {
        f.trailPositions.push({ x: f.x, y: f.y, alpha: 0.75 });
      }
      if (f.stateTimer <= 0) {
        f.state = f.grounded ? 'idle' : 'fall';
        f.vx *= 0.48;
      }
    } else if (f.state === 'windup') {
      f.stateTimer -= dt;
      // Allow slight aim turn during windup
      if (input.left && !input.right) f.facing = -1;
      else if (input.right && !input.left) f.facing = 1;
      f.vx *= 0.85;
      if (f.stateTimer <= 0) {
        const metrics = computeWeaponMetrics(f.weapon);
        f.state = 'active';
        f.stateTimer = metrics.activeSec;
        f.attackPhaseDuration = metrics.activeSec;
        if (metrics.isRanged) {
          // Fire railbow bolt!
          spawnProjectile(state, f, {
            x: f.x + f.facing * 26,
            y: f.y - 40,
            vx: f.facing * 900,
            vy: 0,
            radius: 9,
            damage: Math.round(metrics.baseDamage),
            knockback: metrics.knockbackForce,
            color: f.weapon.glowColor,
            life: metrics.rangePx / 900,
            kind: 'bolt',
          });
          state.events.push({
            type: 'shoot',
            x: f.x + f.facing * 24,
            y: f.y - 40,
            color: f.weapon.glowColor,
            attackerId: f.id,
          });
        } else {
          // Melee lunge
          const lunge = f.comboStep === 2 ? 260 : 140;
          f.vx = f.facing * lunge;
          state.events.push({
            type: 'swing',
            x: f.x + f.facing * 28,
            y: f.y - 36,
            color: f.weapon.trailColor,
            attackerId: f.id,
          });
        }
      }
    } else if (f.state === 'active') {
      f.stateTimer -= dt;
      f.vx *= 0.92;
      if (f.stateTimer <= 0) {
        const metrics = computeWeaponMetrics(f.weapon);
        f.state = 'recovery';
        f.stateTimer = metrics.recoverySec;
        f.attackPhaseDuration = metrics.recoverySec;
      }
    } else if (f.state === 'recovery' || f.state === 'special' || f.state === 'hurt') {
      f.stateTimer -= dt;
      f.vx *= 0.86;
      if (f.stateTimer <= 0) {
        f.state = f.grounded ? 'idle' : 'fall';
      }
    } else {
      // Standard movement (idle, run, jump, fall)
      const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      const speedMul = f.enemyKind === 'swarmer' ? 1.05 : f.enemyKind === 'warden' ? 0.72 : f.enemyKind === 'boss' ? 0.84 : 1.0;
      const targetMax = MAX_RUN_SPEED * speedMul;
      const accel = f.grounded ? MOVE_ACCEL : AIR_ACCEL;

      if (moveDir !== 0 && f.telegraphTimer <= 0) {
        f.facing = moveDir as 1 | -1;
        f.vx += moveDir * accel * dt;
        if (Math.abs(f.vx) > targetMax) {
          f.vx = Math.sign(f.vx) * targetMax;
        }
      } else {
        const friction = f.grounded ? 0.78 : 0.94;
        f.vx *= Math.pow(friction, dt * 60);
        if (Math.abs(f.vx) < 8) f.vx = 0;
      }

      // Jump (with coyote time + jump buffer)
      if (f.jumpBuffer > 0 && (f.grounded || f.coyoteTimer > 0)) {
        f.jumpBuffer = 0;
        f.coyoteTimer = 0;
        f.grounded = false;
        f.vy = JUMP_VELOCITY;
        f.squashX = 0.84;
        f.squashY = 1.18;
        f.state = 'jump';
        state.events.push({
          type: 'jump',
          x: f.x,
          y: f.y,
          color: '#F5ECEE',
          attackerId: f.id,
        });
      }

      if (f.grounded) {
        f.state = Math.abs(f.vx) > 25 ? 'run' : 'idle';
      } else {
        f.state = f.vy < 0 ? 'jump' : 'fall';
      }
    }

    // Gravity & position integration
    if (f.state !== 'dash') {
      f.vy = Math.min(MAX_FALL_SPEED, f.vy + GRAVITY * dt);
    }

    const prevY = f.y;
    const prevX = f.x;
    f.x += f.vx * dt;
    f.y += f.vy * dt;

    // Distance-synced gait phase (never skates!)
    if (f.grounded) {
      f.gaitPhase += Math.abs(f.x - prevX) * 0.085;
    }

    // Arena horizontal boundaries
    const margin = 48;
    if (f.x < margin) {
      f.x = margin;
      if (f.vx < 0) f.vx = 0;
    } else if (f.x > ARENA_WIDTH - margin) {
      f.x = ARENA_WIDTH - margin;
      if (f.vx > 0) f.vx = 0;
    }

    // Platform collisions (one-way & solid main floor)
    const wasGrounded = f.grounded;
    f.grounded = false;

    if (f.vy >= 0) {
      for (const plat of state.platforms) {
        if (plat.passThrough && f.dropThroughTimer > 0) continue;
        const withinX = f.x >= plat.x - 12 && f.x <= plat.x + plat.w + 12;
        if (withinX && prevY <= plat.y + 6 && f.y >= plat.y) {
          f.y = plat.y;
          if (!wasGrounded && f.vy > 240) {
            f.squashX = 1.22;
            f.squashY = 0.78;
            state.events.push({
              type: 'land',
              x: f.x,
              y: f.y,
              color: '#9CA3AF',
            });
          }
          f.vy = 0;
          f.grounded = true;
          f.coyoteTimer = 0.1;
          break;
        }
      }
    }

    // Safety floor clamp
    if (f.y > GROUND_Y) {
      f.y = GROUND_Y;
      f.vy = 0;
      f.grounded = true;
      f.coyoteTimer = 0.1;
    }
  }

  // Melee active hitboxes & Clash / Parry detection
  const activeMeleeFighters = state.fighters.filter(
    (f) =>
      f.alive &&
      f.state === 'active' &&
      (!computeWeaponMetrics(f.weapon).isRanged || f.weapon.special === 'phantom_dash')
  );

  for (let i = 0; i < activeMeleeFighters.length; i++) {
    const a = activeMeleeFighters[i];
    const metricsA = computeWeaponMetrics(a.weapon);
    const isWhirl = a.weapon.special === 'blood_whirl' && a.specialCooldown > metricsA.specialCooldownSec - 0.35;
    const hitCenterX = isWhirl ? a.x : a.x + a.facing * (metricsA.rangePx * 0.55);
    const hitCenterY = a.y - 36;
    const hitRadiusX = isWhirl ? metricsA.rangePx * 0.95 : metricsA.rangePx * 0.62;
    const hitRadiusY = 48;

    for (const target of state.fighters) {
      if (!target.alive || target.state === 'ko') continue;
      if (!areHostile(a, target)) continue;
      if (a.attackHasHitIds.includes(target.id)) continue;

      const dx = Math.abs(target.x - hitCenterX);
      const dy = Math.abs(target.y - 36 - hitCenterY);
      if (dx <= hitRadiusX && dy <= hitRadiusY) {
        // Check sword clash / parry if target is also in active melee frames facing attacker
        if (
          target.state === 'active' &&
          !computeWeaponMetrics(target.weapon).isRanged &&
          target.facing !== a.facing
        ) {
          a.attackHasHitIds.push(target.id);
          target.attackHasHitIds.push(a.id);
          a.vx = -a.facing * 320;
          target.vx = -target.facing * 320;
          a.stamina = Math.min(a.maxStamina, a.stamina + 25);
          target.stamina = Math.min(target.maxStamina, target.stamina + 25);
          state.hitstopTimer = Math.max(state.hitstopTimer, 0.075);
          state.events.push({
            type: 'parry',
            x: (a.x + target.x) / 2,
            y: a.y - 40,
            color: '#F59E0B',
            heavy: true,
            attackerId: a.id,
            targetId: target.id,
          });
          continue;
        }

        a.attackHasHitIds.push(target.id);
        const comboMul = a.comboStep === 2 ? 1.38 : a.comboStep === 1 ? 1.12 : 1.0;
        const waveDmgMul = a.isEnemy ? Math.min(1.15, 0.72 + (state.wave - 1) * 0.14) : 1.0;
        const heavy = a.comboStep === 2 || a.weapon.damage >= 8 || a.enemyKind === 'charger';
        const kbDir = target.x >= a.x ? 1 : -1;
        applyDamage(
          state,
          a,
          target,
          metricsA.baseDamage * comboMul * waveDmgMul,
          kbDir * metricsA.knockbackForce * (heavy ? 1.25 : 0.85),
          heavy ? -300 : -160,
          heavy
        );
      }
    }
  }

  // Step projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.life <= 0 || p.x < 0 || p.x > ARENA_WIDTH) {
      state.projectiles.splice(i, 1);
      continue;
    }

    let consumed = false;
    for (const target of state.fighters) {
      if (!target.alive || target.state === 'ko') continue;
      if (target.team === p.team) continue;
      if (p.hitIds.includes(target.id)) continue;

      const dx = Math.abs(target.x - p.x);
      const dy = Math.abs(target.y - 36 - p.y);
      if (dx <= p.radius + 18 && dy <= p.radius + 34) {
        p.hitIds.push(target.id);
        const owner = state.fighters.find((f) => f.id === p.ownerId) ?? null;
        const dir = p.vx >= 0 ? 1 : -1;
        applyDamage(
          state,
          owner,
          target,
          p.damage,
          dir * p.knockback,
          -180,
          p.kind === 'wave' || p.kind === 'shockwave'
        );
        if (!p.piercing) {
          consumed = true;
          break;
        }
      }
    }

    if (consumed) {
      state.projectiles.splice(i, 1);
    }
  }

  // Co-op wave spawning & cleanup
  if (state.mode === 'local_coop' || state.mode === 'online_coop') {
    // Prune fully dead enemy corpses once ko finished
    state.fighters = state.fighters.filter((f) => !(f.isEnemy && !f.alive));

    const aliveEnemies = state.fighters.filter((f) => f.isEnemy && f.alive).length;
    if (state.enemiesRemainingToSpawn > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0 && aliveEnemies < 6) {
        const isBossSpawn = state.wave % 3 === 0 && state.enemiesRemainingToSpawn === 1;
        spawnWaveEnemy(state, isBossSpawn);
        state.enemiesRemainingToSpawn -= 1;
        state.spawnTimer = Math.max(0.65, 1.8 - state.wave * 0.1);
      }
    } else if (aliveEnemies === 0) {
      if (state.waveState === 'fighting') {
        state.waveState = 'intermission';
        state.waveTimer = 2.0;
        state.events.push({
          type: 'wave_clear',
          x: ARENA_WIDTH / 2,
          y: 220,
          color: '#E11D2E',
          heavy: true,
        });
      } else {
        state.waveTimer -= dt;
        if (state.waveTimer <= 0) {
          state.wave += 1;
          state.waveState = 'fighting';
          const heroes = state.fighters.filter((f) => !f.isEnemy);
          for (const h of heroes) {
            if (h.alive) {
              h.hp = Math.min(h.maxHp, h.hp + 30);
              h.score += 100 * state.wave;
            }
          }
          state.enemiesRemainingToSpawn = computeWaveEnemyCount(state.wave, heroes.length);
          state.spawnTimer = 0.6;
        }
      }
    }

    // Check Co-op defeat (all heroes dead with 0 lives)
    const anyHeroAlive = state.fighters.some((f) => !f.isEnemy && (f.alive || f.lives > 0));
    if (!anyHeroAlive) {
      state.outcome = 'defeat';
    }
  } else {
    // Versus mode win condition: last team standing
    const activeTeams = new Set(
      state.fighters
        .filter((f) => f.alive || f.lives > 0)
        .map((f) => f.team)
    );
    if (activeTeams.size <= 1) {
      state.outcome = 'victory';
      const survivor = state.fighters.find((f) => f.alive || f.lives > 0) ?? state.fighters[0];
      state.winnerId = survivor?.id ?? null;
      state.winnerName = survivor?.name ?? null;
    }
  }

  return state.events;
}

export function buildRunSummary(state: ArenaState, prevBestScore: number): RunSummary {
  const heroes = state.fighters.filter((f) => !f.isEnemy);
  const totalKOs = heroes.reduce((acc, f) => acc + f.kills, 0);
  const totalDamage = heroes.reduce((acc, f) => acc + f.damageDealt, 0);
  const score = heroes.reduce((acc, f) => acc + f.score, 0);
  const bestScore = Math.max(prevBestScore, score);
  return {
    outcome: state.outcome === 'victory' ? 'victory' : 'defeat',
    mode: state.mode,
    waveReached: state.wave,
    totalKOs,
    totalDamage,
    score,
    bestScore,
    durationSec: Math.round(state.elapsedSec),
    winnerName: state.winnerName,
    fighters: heroes.map((f) => ({
      id: f.id,
      name: f.name,
      kills: f.kills,
      damageDealt: f.damageDealt,
      score: f.score,
      lives: f.lives,
      weaponName: f.weapon.name,
    })),
  };
}
