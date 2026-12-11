export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'local_coop' | 'local_versus' | 'online_coop' | 'online_versus';

export type WeaponArchetype =
  | 'katana'
  | 'greatsword'
  | 'daggers'
  | 'scythe'
  | 'railbow'
  | 'hammer';

export type WeaponSpecial =
  | 'crimson_wave'
  | 'phantom_dash'
  | 'meteor_slam'
  | 'ember_volley'
  | 'blood_whirl';

export type BladeStyle =
  | 'curved'
  | 'colossal'
  | 'twin'
  | 'crescent'
  | 'energy'
  | 'serrated';

export interface WeaponDef {
  id: string;
  name: string;
  archetype: WeaponArchetype;
  special: WeaponSpecial;
  damage: number; // 1..10
  speed: number; // 1..10
  reach: number; // 1..10
  knockback: number; // 1..10
  bladeColor: string;
  trailColor: string;
  glowColor: string;
  bladeStyle: BladeStyle;
  isCustom?: boolean;
}

export interface WeaponMetrics {
  baseDamage: number;
  windupSec: number;
  activeSec: number;
  recoverySec: number;
  rangePx: number;
  knockbackForce: number;
  staminaCost: number;
  specialCooldownSec: number;
  isRanged: boolean;
}

export interface PlayerInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  down: boolean;
  attack: boolean;
  special: boolean;
  dash: boolean;
}

export type FighterState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'dash'
  | 'windup'
  | 'active'
  | 'recovery'
  | 'special'
  | 'hurt'
  | 'ko';

export type EnemyKind = 'swarmer' | 'marksman' | 'charger' | 'warden' | 'boss';

export interface StickmanFighter {
  id: string;
  name: string;
  slotIndex: number; // 0..3 for color/HUD
  team: 'heroes' | 'enemies' | 'p1' | 'p2' | 'p3' | 'p4';
  isBot: boolean;
  isEnemy: boolean;
  enemyKind?: EnemyKind;

  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  dropThroughTimer: number;
  coyoteTimer: number;
  jumpBuffer: number;
  attackBuffer: number;
  specialBuffer: number;
  dashBuffer: number;

  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  specialCooldown: number;
  maxSpecialCooldown: number;
  lives: number;
  respawnTimer: number;
  alive: boolean;

  state: FighterState;
  stateTimer: number;
  attackPhaseDuration: number;
  comboStep: 0 | 1 | 2;
  comboResetTimer: number;
  attackHasHitIds: string[];
  prevAttackHeld: boolean;
  prevJumpHeld: boolean;
  prevSpecialHeld: boolean;
  prevDashHeld: boolean;

  hitFlashTimer: number;
  invulnTimer: number;
  stunTimer: number;
  koTimer: number;

  squashX: number;
  squashY: number;
  gaitPhase: number;
  trailPositions: Array<{ x: number; y: number; alpha: number }>;

  weapon: WeaponDef;
  sashColor: string;
  kills: number;
  damageDealt: number;
  score: number;

  // AI fields
  aiState: 'seek' | 'kite' | 'telegraph' | 'charge' | 'guard' | 'retreat';
  aiTimer: number;
  telegraphTimer: number;
  aiTargetId: string | null;
}

export interface Projectile {
  id: string;
  ownerId: string;
  team: StickmanFighter['team'];
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  color: string;
  life: number;
  maxLife: number;
  kind: 'wave' | 'bolt' | 'ember' | 'shockwave';
  piercing?: boolean;
  hitIds: string[];
}

export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  passThrough: boolean;
}

export type CombatEventType =
  | 'hit'
  | 'kill'
  | 'dash'
  | 'parry'
  | 'special'
  | 'jump'
  | 'land'
  | 'shoot'
  | 'swing'
  | 'wave_clear';

export interface CombatEvent {
  type: CombatEventType;
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  damage?: number;
  color?: string;
  heavy?: boolean;
  targetId?: string;
  attackerId?: string;
}

export interface ArenaState {
  mode: GameMode;
  tick: number;
  elapsedSec: number;
  wave: number;
  waveState: 'fighting' | 'intermission';
  waveTimer: number;
  enemiesRemainingToSpawn: number;
  spawnTimer: number;
  hitstopTimer: number;
  outcome: 'ongoing' | 'victory' | 'defeat';
  winnerId: string | null;
  winnerName: string | null;
  platforms: Platform[];
  fighters: StickmanFighter[];
  projectiles: Projectile[];
  events: CombatEvent[];
  nextIdCounter: number;
}

export interface RunSummary {
  outcome: 'victory' | 'defeat';
  mode: GameMode;
  waveReached: number;
  totalKOs: number;
  totalDamage: number;
  score: number;
  bestScore: number;
  durationSec: number;
  winnerName: string | null;
  fighters: Array<{
    id: string;
    name: string;
    kills: number;
    damageDealt: number;
    score: number;
    lives: number;
    weaponName: string;
  }>;
}

// Multiplayer protocol types
export interface RoomPlayerInfo {
  clientId: string;
  name: string;
  slotIndex: number;
  ready: boolean;
  weapon: WeaponDef;
  isHost: boolean;
}

export interface RoomSummary {
  code: string;
  hostName: string;
  mode: 'online_coop' | 'online_versus';
  playerCount: number;
  maxPlayers: number;
  inMatch: boolean;
}

export type ClientToServerMessage =
  | { type: 'list_rooms' }
  | {
      type: 'create_room';
      name: string;
      mode: 'online_coop' | 'online_versus';
      weapon: WeaponDef;
    }
  | { type: 'join_room'; code: string; name: string; weapon: WeaponDef }
  | { type: 'leave_room' }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'update_weapon'; weapon: WeaponDef }
  | { type: 'start_match'; includeBot?: boolean }
  | { type: 'rematch' }
  | { type: 'input'; input: PlayerInput };

export type ServerToClientMessage =
  | { type: 'welcome'; clientId: string; rooms: RoomSummary[] }
  | { type: 'rooms_list'; rooms: RoomSummary[] }
  | {
      type: 'room_joined';
      code: string;
      mode: 'online_coop' | 'online_versus';
      players: RoomPlayerInfo[];
      inMatch: boolean;
    }
  | {
      type: 'room_updated';
      code: string;
      mode: 'online_coop' | 'online_versus';
      players: RoomPlayerInfo[];
      inMatch: boolean;
    }
  | { type: 'match_started'; state: ArenaState }
  | { type: 'state_sync'; state: ArenaState; events: CombatEvent[] }
  | { type: 'room_left' }
  | { type: 'error'; message: string };
