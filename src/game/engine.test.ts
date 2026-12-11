import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARENA_WIDTH,
  EMPTY_INPUT,
  GROUND_Y,
  createArenaState,
  stepArena,
} from './engine.ts';
import {
  FORGE_POINT_BUDGET,
  SIGNATURE_WEAPONS,
  computeWeaponMetrics,
  validateCustomWeapon,
} from './weapons.ts';

test('validateCustomWeapon enforces Forge point budget and stat bounds', () => {
  const forged = validateCustomWeapon({
    name: 'Bloodfang',
    archetype: 'katana',
    special: 'crimson_wave',
    damage: 10,
    speed: 10,
    reach: 10,
    knockback: 10,
  });

  const sum = forged.damage + forged.speed + forged.reach + forged.knockback;
  assert.ok(sum <= FORGE_POINT_BUDGET, `expected sum <= ${FORGE_POINT_BUDGET}, got ${sum}`);
  assert.equal(forged.name, 'Bloodfang');
  assert.equal(forged.isCustom, true);
});

test('computeWeaponMetrics scales damage and speed properly', () => {
  const fast = computeWeaponMetrics(SIGNATURE_WEAPONS[2]); // Twin Viper Fangs (speed 10)
  const heavy = computeWeaponMetrics(SIGNATURE_WEAPONS[5]); // Ashen Maul (damage 10)
  assert.ok(fast.windupSec < heavy.windupSec);
  assert.ok(heavy.baseDamage > fast.baseDamage);
  assert.equal(computeWeaponMetrics(SIGNATURE_WEAPONS[4]).isRanged, true);
});

test('local co-op arena survives opening seconds without input', () => {
  const state = createArenaState('local_coop', [
    { id: 'p1', name: 'P1', slotIndex: 0, weapon: SIGNATURE_WEAPONS[0] },
    { id: 'p2', name: 'P2', slotIndex: 1, weapon: SIGNATURE_WEAPONS[2] },
  ]);

  for (let i = 0; i < 120; i++) {
    stepArena(state, 1 / 60, {});
  }

  assert.equal(state.outcome, 'ongoing');
  assert.equal(state.fighters[0].alive, true);
  assert.equal(state.fighters[1].alive, true);
  assert.equal(state.fighters[0].y, GROUND_Y);
});

test('melee combat deals damage and triggers KO in local versus', () => {
  const state = createArenaState('local_versus', [
    { id: 'p1', name: 'P1', slotIndex: 0, weapon: SIGNATURE_WEAPONS[1] },
    { id: 'p2', name: 'P2', slotIndex: 1, weapon: SIGNATURE_WEAPONS[0] },
  ]);

  // Place both fighters within melee range facing each other with no invulnerability
  state.fighters[0].x = ARENA_WIDTH / 2 - 32;
  state.fighters[0].y = GROUND_Y;
  state.fighters[0].grounded = true;
  state.fighters[0].facing = 1;
  state.fighters[0].invulnTimer = 0;

  state.fighters[1].x = ARENA_WIDTH / 2 + 12;
  state.fighters[1].y = GROUND_Y;
  state.fighters[1].grounded = true;
  state.fighters[1].facing = -1;
  state.fighters[1].invulnTimer = 0;
  state.fighters[1].hp = 20;
  state.fighters[1].lives = 1;

  // Trigger attack edge for P1
  stepArena(state, 1 / 60, {
    p1: { ...EMPTY_INPUT, attack: true },
    p2: { ...EMPTY_INPUT },
  });

  // Step through windup + active frames + hitstop
  for (let i = 0; i < 30; i++) {
    stepArena(state, 1 / 60, {
      p1: { ...EMPTY_INPUT },
      p2: { ...EMPTY_INPUT },
    });
  }

  assert.equal(state.fighters[1].hp, 0);
  assert.equal(state.fighters[1].state, 'ko');
  assert.equal(state.fighters[0].kills, 1);

  // Finish KO dissolve timer -> victory!
  for (let i = 0; i < 35; i++) {
    stepArena(state, 1 / 60, {});
  }
  assert.equal(state.outcome, 'victory');
  assert.equal(state.winnerId, 'p1');
});

test('railbow weapon fires projectile that hits opponent', () => {
  const state = createArenaState('local_versus', [
    { id: 'p1', name: 'Archer', slotIndex: 0, weapon: SIGNATURE_WEAPONS[4] },
    { id: 'p2', name: 'Target', slotIndex: 1, weapon: SIGNATURE_WEAPONS[0] },
  ]);

  state.fighters[0].x = 300;
  state.fighters[0].y = GROUND_Y;
  state.fighters[0].grounded = true;
  state.fighters[0].facing = 1;
  state.fighters[1].x = 460;
  state.fighters[1].y = GROUND_Y;
  state.fighters[1].grounded = true;
  state.fighters[1].invulnTimer = 0;

  const initialHp = state.fighters[1].hp;

  stepArena(state, 1 / 60, { p1: { ...EMPTY_INPUT, attack: true } });
  for (let i = 0; i < 25; i++) {
    stepArena(state, 1 / 60, {});
  }

  assert.ok(state.fighters[1].hp < initialHp, 'Target should take ranged damage from Rail Bow');
});
