import type {
  BladeStyle,
  WeaponArchetype,
  WeaponDef,
  WeaponMetrics,
  WeaponSpecial,
} from './types.ts';

export const FORGE_POINT_BUDGET = 26;
export const MIN_STAT = 2;
export const MAX_STAT = 10;

export const SIGNATURE_WEAPONS: WeaponDef[] = [
  {
    id: 'sig_crimson_katana',
    name: 'Crimson Katana',
    archetype: 'katana',
    special: 'crimson_wave',
    damage: 6,
    speed: 8,
    reach: 7,
    knockback: 5,
    bladeColor: '#F43F5E',
    trailColor: '#E11D2E',
    glowColor: '#FB7185',
    bladeStyle: 'curved',
  },
  {
    id: 'sig_obsidian_cleaver',
    name: 'Obsidian Cleaver',
    archetype: 'greatsword',
    special: 'meteor_slam',
    damage: 9,
    speed: 4,
    reach: 8,
    knockback: 9,
    bladeColor: '#E5E7EB',
    trailColor: '#B91C1C',
    glowColor: '#EF4444',
    bladeStyle: 'colossal',
  },
  {
    id: 'sig_viper_fangs',
    name: 'Twin Viper Fangs',
    archetype: 'daggers',
    special: 'phantom_dash',
    damage: 5,
    speed: 10,
    reach: 4,
    knockback: 4,
    bladeColor: '#FCA5A5',
    trailColor: '#DC2626',
    glowColor: '#F87171',
    bladeStyle: 'twin',
  },
  {
    id: 'sig_eclipse_scythe',
    name: 'Eclipse Scythe',
    archetype: 'scythe',
    special: 'blood_whirl',
    damage: 7,
    speed: 6,
    reach: 9,
    knockback: 7,
    bladeColor: '#F5ECEE',
    trailColor: '#9F1239',
    glowColor: '#E11D48',
    bladeStyle: 'crescent',
  },
  {
    id: 'sig_bloodrail_bow',
    name: 'Bloodrail Bow',
    archetype: 'railbow',
    special: 'ember_volley',
    damage: 6,
    speed: 7,
    reach: 10,
    knockback: 5,
    bladeColor: '#F59E0B',
    trailColor: '#DC2626',
    glowColor: '#FB923C',
    bladeStyle: 'energy',
  },
  {
    id: 'sig_ashen_maul',
    name: 'Ashen Maul',
    archetype: 'hammer',
    special: 'meteor_slam',
    damage: 10,
    speed: 3,
    reach: 6,
    knockback: 10,
    bladeColor: '#D6D3D1',
    trailColor: '#991B1B',
    glowColor: '#F97316',
    bladeStyle: 'serrated',
  },
];

export const ARCHETYPE_LABELS: Record<WeaponArchetype, string> = {
  katana: 'Katana',
  greatsword: 'Greatsword',
  daggers: 'Twin Daggers',
  scythe: 'War Scythe',
  railbow: 'Rail Bow',
  hammer: 'Battle Maul',
};

export const SPECIAL_INFO: Record<
  WeaponSpecial,
  { label: string; summary: string }
> = {
  crimson_wave: {
    label: 'Crimson Wave',
    summary: 'Launches a piercing crescent slash across the arena',
  },
  phantom_dash: {
    label: 'Phantom Dash',
    summary: 'Blinks forward through enemies with a lethal cut',
  },
  meteor_slam: {
    label: 'Meteor Slam',
    summary: 'Crashes down to trigger dual crimson ground shockwaves',
  },
  ember_volley: {
    label: 'Ember Volley',
    summary: 'Fires a spread of three high-velocity piercing bolts',
  },
  blood_whirl: {
    label: 'Blood Whirl',
    summary: '360-degree spinning cleave with brief armor',
  },
};

export const BLADE_PALETTES = [
  { name: 'Scarlet', blade: '#F43F5E', trail: '#E11D2E', glow: '#FB7185' },
  { name: 'Bloodstone', blade: '#DC2626', trail: '#7F1D1D', glow: '#EF4444' },
  { name: 'Bone Steel', blade: '#F5ECEE', trail: '#B91C1C', glow: '#FCA5A5' },
  { name: 'Molten Amber', blade: '#F59E0B', trail: '#B45309', glow: '#FBBF24' },
  { name: 'Obsidian Ash', blade: '#9CA3AF', trail: '#991B1B', glow: '#F87171' },
];

export function clampStat(val: number): number {
  return Math.max(MIN_STAT, Math.min(MAX_STAT, Math.round(val)));
}

export function validateCustomWeapon(input: Partial<WeaponDef>): WeaponDef {
  const archetype: WeaponArchetype =
    input.archetype && input.archetype in ARCHETYPE_LABELS
      ? input.archetype
      : 'katana';
  const special: WeaponSpecial =
    input.special && input.special in SPECIAL_INFO
      ? input.special
      : 'crimson_wave';

  let damage = clampStat(input.damage ?? 6);
  let speed = clampStat(input.speed ?? 7);
  let reach = clampStat(input.reach ?? 7);
  let knockback = clampStat(input.knockback ?? 6);

  // Enforce Forge point budget without breaking invariants
  let total = damage + speed + reach + knockback;
  while (total > FORGE_POINT_BUDGET) {
    if (damage >= speed && damage >= reach && damage >= knockback && damage > MIN_STAT) {
      damage--;
    } else if (speed >= reach && speed >= knockback && speed > MIN_STAT) {
      speed--;
    } else if (reach >= knockback && reach > MIN_STAT) {
      reach--;
    } else if (knockback > MIN_STAT) {
      knockback--;
    } else {
      break;
    }
    total = damage + speed + reach + knockback;
  }

  const defaultStyleMap: Record<WeaponArchetype, BladeStyle> = {
    katana: 'curved',
    greatsword: 'colossal',
    daggers: 'twin',
    scythe: 'crescent',
    railbow: 'energy',
    hammer: 'serrated',
  };

  const validStyles: BladeStyle[] = [
    'curved',
    'colossal',
    'twin',
    'crescent',
    'energy',
    'serrated',
  ];
  const bladeStyle: BladeStyle =
    input.bladeStyle && validStyles.includes(input.bladeStyle)
      ? input.bladeStyle
      : defaultStyleMap[archetype];

  const cleanName = (input.name ?? 'Forged Edge')
    .trim()
    .slice(0, 24) || 'Forged Edge';

  return {
    id: input.id && input.id.trim() ? input.id.trim().slice(0, 40) : `custom_${Date.now()}`,
    name: cleanName,
    archetype,
    special,
    damage,
    speed,
    reach,
    knockback,
    bladeColor: /^#[0-9a-fA-F]{6}$/.test(input.bladeColor ?? '')
      ? (input.bladeColor as string)
      : '#F43F5E',
    trailColor: /^#[0-9a-fA-F]{6}$/.test(input.trailColor ?? '')
      ? (input.trailColor as string)
      : '#E11D2E',
    glowColor: /^#[0-9a-fA-F]{6}$/.test(input.glowColor ?? '')
      ? (input.glowColor as string)
      : '#FB7185',
    bladeStyle,
    isCustom: true,
  };
}

export function computeWeaponMetrics(weapon: WeaponDef): WeaponMetrics {
  const isRanged = weapon.archetype === 'railbow';
  const baseDamage = 9 + weapon.damage * 2.6;
  const speedNorm = (weapon.speed - 1) / 9; // 0..1

  const windupSec = 0.19 - speedNorm * 0.11; // 0.19s down to 0.08s
  const activeSec = isRanged ? 0.09 : 0.14 - speedNorm * 0.04;
  const recoverySec = 0.24 - speedNorm * 0.13;

  const rangePx = isRanged
    ? 440 + weapon.reach * 42
    : 52 + weapon.reach * 6.5;
  const knockbackForce = 180 + weapon.knockback * 44;
  const staminaCost = Math.max(8, Math.round(20 - weapon.speed * 0.9 + weapon.damage * 0.6));
  const specialCooldownSec = 3.8 + weapon.damage * 0.15;

  return {
    baseDamage,
    windupSec,
    activeSec,
    recoverySec,
    rangePx,
    knockbackForce,
    staminaCost,
    specialCooldownSec,
    isRanged,
  };
}
