import { useState } from 'react';
import { Flame, Hammer, Plus, ShieldAlert, Trash2, X } from 'lucide-react';
import {
  ARCHETYPE_LABELS,
  BLADE_PALETTES,
  FORGE_POINT_BUDGET,
  MAX_STAT,
  MIN_STAT,
  SPECIAL_INFO,
  computeWeaponMetrics,
  validateCustomWeapon,
} from '../game/weapons.ts';
import type {
  BladeStyle,
  WeaponArchetype,
  WeaponDef,
  WeaponSpecial,
} from '../game/types.ts';
import { WeaponIcon } from './WeaponIcon.tsx';

interface WeaponForgeModalProps {
  isOpen: boolean;
  customWeapons: WeaponDef[];
  onClose: () => void;
  onSaveAndEquip: (weapon: WeaponDef, slot: 0 | 1) => void;
  onDeleteCustomWeapon: (id: string) => void;
}

const ARCHETYPE_TO_STYLE: Record<WeaponArchetype, BladeStyle> = {
  katana: 'curved',
  greatsword: 'colossal',
  daggers: 'twin',
  scythe: 'crescent',
  railbow: 'energy',
  hammer: 'serrated',
};

export function WeaponForgeModal({
  isOpen,
  customWeapons,
  onClose,
  onSaveAndEquip,
  onDeleteCustomWeapon,
}: WeaponForgeModalProps) {
  const [name, setName] = useState('Crimson Reaper');
  const [archetype, setArchetype] = useState<WeaponArchetype>('katana');
  const [special, setSpecial] = useState<WeaponSpecial>('crimson_wave');
  const [damage, setDamage] = useState(7);
  const [speed, setSpeed] = useState(7);
  const [reach, setReach] = useState(7);
  const [knockback, setKnockback] = useState(5);
  const [paletteIdx, setPaletteIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const palette = BLADE_PALETTES[paletteIdx] ?? BLADE_PALETTES[0];
  const pointsUsed = damage + speed + reach + knockback;
  const pointsLeft = FORGE_POINT_BUDGET - pointsUsed;

  const previewWeapon: WeaponDef = {
    id: 'preview_forge',
    name: name.trim() || 'Forged Edge',
    archetype,
    special,
    damage,
    speed,
    reach,
    knockback,
    bladeColor: palette.blade,
    trailColor: palette.trail,
    glowColor: palette.glow,
    bladeStyle: ARCHETYPE_TO_STYLE[archetype],
    isCustom: true,
  };

  const metrics = computeWeaponMetrics(previewWeapon);

  const adjustStat = (
    setter: (v: number) => void,
    current: number,
    nextRaw: number
  ) => {
    const next = Math.max(MIN_STAT, Math.min(MAX_STAT, nextRaw));
    const delta = next - current;
    if (pointsUsed + delta <= FORGE_POINT_BUDGET) {
      setter(next);
      setErrorMsg('');
    }
  };

  const handleForge = (slot: 0 | 1) => {
    if (!name.trim()) {
      setErrorMsg('Enter a weapon name before forging.');
      return;
    }
    const weapon = validateCustomWeapon({
      ...previewWeapon,
      id: `custom_${Date.now()}`,
      name: name.trim(),
    });
    onSaveAndEquip(weapon, slot);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="forge-title"
    >
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-xl crimson-gradient-surface crimson-panel-border p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-red-900/40">
          <div className="flex items-center gap-3">
            <Hammer className="w-6 h-6 text-[#E11D2E]" aria-hidden="true" />
            <h2
              id="forge-title"
              className="font-display text-2xl font-bold tracking-wide text-[#F5ECEE]"
            >
              Custom Weapon Forge
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Weapon Forge"
            className="p-2 rounded-lg text-[#C9B3B8] hover:text-white hover:bg-red-950/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
          {/* Left column: Visual Preview & Saved Custom Weapons */}
          <div className="lg:col-span-5 flex flex-col gap-5">
            <div className="rounded-xl p-5 bg-[#090203] border border-red-950/70 flex flex-col items-center gap-4">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-[#3B070B] to-[#080203] border border-red-700/40 flex items-center justify-center">
                <WeaponIcon weapon={previewWeapon} size={56} />
              </div>
              <div className="text-center">
                <div className="font-display text-xl font-bold text-[#F5ECEE]">
                  {previewWeapon.name}
                </div>
                <div className="text-xs text-[#C9B3B8] mt-1">
                  {ARCHETYPE_LABELS[archetype]} · {SPECIAL_INFO[special].label}
                </div>
              </div>
              <div className="w-full grid grid-cols-3 gap-2 pt-2 border-t border-red-950/60 text-center text-xs tabular-nums">
                <div>
                  <div className="text-[#9CA3AF]">Damage</div>
                  <div className="font-mono font-bold text-[#F5ECEE] mt-0.5">
                    {Math.round(metrics.baseDamage)}
                  </div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Reach</div>
                  <div className="font-mono font-bold text-[#F5ECEE] mt-0.5">
                    {Math.round(metrics.rangePx)}px
                  </div>
                </div>
                <div>
                  <div className="text-[#9CA3AF]">Windup</div>
                  <div className="font-mono font-bold text-[#F5ECEE] mt-0.5">
                    {(metrics.windupSec * 1000).toFixed(0)}ms
                  </div>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-medium text-[#C9B3B8] mb-2">
                <span>Saved Forged Weapons</span>
                <span className="tabular-nums">{customWeapons.length}</span>
              </div>
              {customWeapons.length === 0 ? (
                <div className="rounded-lg border border-red-950/50 bg-[#0B0305] p-4 text-xs text-[#9CA3AF]">
                  No custom weapons saved yet. Tune your blade and save it to equip either player.
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-44 overflow-y-auto pr-1">
                  {customWeapons.map((cw) => (
                    <div
                      key={cw.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-red-950/60 bg-[#0B0305] px-3 py-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <WeaponIcon weapon={cw} size={22} />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#F5ECEE] truncate">
                            {cw.name}
                          </div>
                          <div className="text-xs text-[#9CA3AF] truncate">
                            {ARCHETYPE_LABELS[cw.archetype]}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onSaveAndEquip(cw, 0)}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-[#9E0B1A] hover:bg-[#E11D2E] text-white transition-colors"
                        >
                          Equip P1
                        </button>
                        <button
                          type="button"
                          onClick={() => onSaveAndEquip(cw, 1)}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-[#24070B] hover:bg-[#4E1018] text-[#F5ECEE] border border-red-900/50 transition-colors"
                        >
                          P2
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCustomWeapon(cw.id)}
                          aria-label={`Delete ${cw.name}`}
                          className="p-1.5 text-[#9CA3AF] hover:text-[#FB7185] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right column: Forge Sliders & Controls */}
          <div className="lg:col-span-7 flex flex-col gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="forge-weapon-name"
                  className="block text-xs font-medium text-[#C9B3B8] mb-1.5"
                >
                  Weapon Name
                </label>
                <input
                  id="forge-weapon-name"
                  type="text"
                  maxLength={24}
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="Enter blade name"
                  className="w-full rounded-lg bg-[#080203] border border-red-900/50 px-3 py-2 text-sm text-[#F5ECEE] focus:outline-none focus:border-[#E11D2E]"
                />
              </div>

              <div>
                <label
                  htmlFor="forge-archetype"
                  className="block text-xs font-medium text-[#C9B3B8] mb-1.5"
                >
                  Weapon Class
                </label>
                <select
                  id="forge-archetype"
                  value={archetype}
                  onChange={(e) => setArchetype(e.target.value as WeaponArchetype)}
                  className="w-full rounded-lg bg-[#080203] border border-red-900/50 px-3 py-2 text-sm text-[#F5ECEE] focus:outline-none focus:border-[#E11D2E]"
                >
                  {Object.entries(ARCHETYPE_LABELS).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#C9B3B8] mb-1.5">
                Blade Edge & Trail Finish
              </span>
              <div className="flex flex-wrap gap-2">
                {BLADE_PALETTES.map((p, idx) => (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() => setPaletteIdx(idx)}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                      paletteIdx === idx
                        ? 'bg-[#3B070B] border-[#E11D2E] text-white'
                        : 'bg-[#0B0305] border-red-950/60 text-[#C9B3B8] hover:border-red-800'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-black/50"
                      style={{ backgroundColor: p.blade }}
                      aria-hidden="true"
                    />
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#C9B3B8] mb-1.5">
                Signature Special Technique
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(SPECIAL_INFO) as WeaponSpecial[]).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => setSpecial(sp)}
                    className={`text-left px-3 py-2 rounded-lg border transition-colors ${
                      special === sp
                        ? 'bg-[#3B070B] border-[#E11D2E] text-[#F5ECEE]'
                        : 'bg-[#0B0305] border-red-950/60 text-[#C9B3B8] hover:border-red-800'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Flame className="w-3.5 h-3.5 text-[#E11D2E]" aria-hidden="true" />
                      {SPECIAL_INFO[sp].label}
                    </div>
                    <div className="text-[11px] text-[#9CA3AF] mt-0.5 leading-snug">
                      {SPECIAL_INFO[sp].summary}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Forge Stat Sliders */}
            <div className="rounded-xl bg-[#090203] border border-red-950/60 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#F5ECEE]">Attribute Balance</span>
                <span className="font-mono tabular-nums text-[#F59E0B]">
                  {pointsLeft} pts remaining ({pointsUsed}/{FORGE_POINT_BUDGET})
                </span>
              </div>

              {[
                { id: 'stat-damage', label: 'Impact Damage', value: damage, setter: setDamage },
                { id: 'stat-speed', label: 'Swing Speed', value: speed, setter: setSpeed },
                { id: 'stat-reach', label: 'Blade Reach', value: reach, setter: setReach },
                { id: 'stat-knockback', label: 'Knockback Force', value: knockback, setter: setKnockback },
              ].map((stat) => (
                <div key={stat.id} className="flex items-center gap-3">
                  <label
                    htmlFor={stat.id}
                    className="w-28 text-xs text-[#C9B3B8] shrink-0"
                  >
                    {stat.label}
                  </label>
                  <input
                    id={stat.id}
                    type="range"
                    min={MIN_STAT}
                    max={MAX_STAT}
                    value={stat.value}
                    onChange={(e) =>
                      adjustStat(stat.setter, stat.value, Number(e.target.value))
                    }
                    className="flex-1 accent-[#E11D2E] cursor-pointer"
                  />
                  <span className="w-6 text-right font-mono text-xs font-bold tabular-nums text-[#F5ECEE]">
                    {stat.value}
                  </span>
                </div>
              ))}
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 text-xs text-[#FB7185]">
                <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleForge(1)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#25070B] hover:bg-[#3B070B] border border-red-800/60 text-sm font-semibold text-[#F5ECEE] transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Save & Equip P2
              </button>
              <button
                type="button"
                onClick={() => handleForge(0)}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E11D2E] hover:bg-[#BE123C] text-sm font-semibold text-white transition-colors whitespace-nowrap"
              >
                <Hammer className="w-4 h-4" aria-hidden="true" />
                Save & Equip P1
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
