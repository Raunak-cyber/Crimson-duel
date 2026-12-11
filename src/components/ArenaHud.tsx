import { Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GameMode, PlayerInput, StickmanFighter } from '../game/types.ts';
import { WeaponIcon } from './WeaponIcon.tsx';

export interface HudFighterSnapshot {
  id: string;
  name: string;
  slotIndex: number;
  hp: number;
  maxHp: number;
  stamina: number;
  maxStamina: number;
  specialCooldown: number;
  maxSpecialCooldown: number;
  lives: number;
  alive: boolean;
  sashColor: string;
  kills: number;
  score: number;
  weapon: StickmanFighter['weapon'];
}

export interface HudSnapshot {
  mode: GameMode;
  wave: number;
  score: number;
  elapsedSec: number;
  fighters: HudFighterSnapshot[];
  roomCode: string | null;
}

interface FighterCornerCardProps {
  fighter: HudFighterSnapshot;
  align: 'left' | 'right';
}

function FighterCornerCard({ fighter, align }: FighterCornerCardProps) {
  const hpPct = Math.max(0, Math.min(100, (fighter.hp / fighter.maxHp) * 100));
  const [ghostPct, setGhostPct] = useState(hpPct);
  const prevHpRef = useRef(hpPct);

  useEffect(() => {
    if (hpPct < prevHpRef.current) {
      const id = setTimeout(() => setGhostPct(hpPct), 240);
      prevHpRef.current = hpPct;
      return () => clearTimeout(id);
    } else {
      setGhostPct(hpPct);
      prevHpRef.current = hpPct;
    }
  }, [hpPct]);

  const staminaPct = Math.max(0, Math.min(100, (fighter.stamina / fighter.maxStamina) * 100));
  const specialReady = fighter.specialCooldown <= 0.05;

  return (
    <div
      className={`w-60 sm:w-64 rounded-lg px-3 py-2.5 bg-[#0A0204]/85 border border-red-900/45 shadow-lg ${
        align === 'right' ? 'text-right' : 'text-left'
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 ${
          align === 'right' ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <div
          className={`flex items-center gap-2 min-w-0 ${
            align === 'right' ? 'flex-row-reverse' : 'flex-row'
          }`}
        >
          <div className="w-7 h-7 rounded-md bg-[#1D0509] border border-red-800/50 flex items-center justify-center shrink-0">
            <WeaponIcon weapon={fighter.weapon} size={20} />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold tracking-wide text-[#F5ECEE] truncate">
              {fighter.name}
            </div>
            <div className="text-[11px] text-[#C9B3B8] truncate">
              {fighter.weapon.name}
            </div>
          </div>
        </div>

        <div className="font-display text-2xl font-bold leading-none tabular-nums text-[#F5ECEE] hud-stroke shrink-0">
          {Math.round(fighter.hp)}
        </div>
      </div>

      {/* Health Bar with delayed trailing ghost bar */}
      <div className="relative h-2.5 w-full rounded-sm bg-[#160407] border border-red-950/80 overflow-hidden mt-2">
        <div
          className="absolute inset-y-0 left-0 bg-[#F59E0B]/70 transition-[width] duration-300 ease-out"
          style={{ width: `${ghostPct}%` }}
        />
        <div
          className="absolute inset-y-0 left-0 transition-[width] duration-75"
          style={{
            width: `${hpPct}%`,
            backgroundColor: fighter.sashColor,
          }}
        />
      </div>

      {/* Stamina Bar + Lives Sockets + Special Readiness */}
      <div
        className={`flex items-center justify-between gap-2 mt-1.5 ${
          align === 'right' ? 'flex-row-reverse' : 'flex-row'
        }`}
      >
        <div className="flex-1 h-1 rounded-sm bg-[#1A0508] overflow-hidden">
          <div
            className="h-full bg-[#E5E7EB]/85 transition-[width] duration-75"
            style={{ width: `${staminaPct}%` }}
          />
        </div>

        <div className="flex items-center gap-1" aria-label={`${fighter.lives} lives remaining`}>
          {[0, 1, 2].map((idx) => (
            <span
              key={idx}
              className={`w-2 h-2 rounded-full border ${
                idx < fighter.lives
                  ? 'bg-[#E11D2E] border-[#FB7185]'
                  : 'bg-transparent border-red-900/70'
              }`}
            />
          ))}
        </div>

        <span
          className={`font-mono text-[10px] font-bold tabular-nums ${
            specialReady ? 'text-[#F59E0B]' : 'text-[#9CA3AF]'
          }`}
        >
          {specialReady ? 'SPEC READY' : `${fighter.specialCooldown.toFixed(1)}s`}
        </span>
      </div>
    </div>
  );
}

interface ArenaHudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTouchInput: (patch: Partial<PlayerInput>) => void;
}

export function ArenaHud({
  hud,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onTouchInput,
}: ArenaHudProps) {
  const isCoop = hud.mode === 'local_coop' || hud.mode === 'online_coop';
  const leftFighters = hud.fighters.filter((_, idx) => idx % 2 === 0);
  const rightFighters = hud.fighters.filter((_, idx) => idx % 2 === 1);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4 select-none">
      {/* Top Perimeter Clusters */}
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: P1 (and P3 if 3+ online) */}
        <div className="flex flex-col gap-2">
          {leftFighters.map((f) => (
            <FighterCornerCard key={f.id} fighter={f} align="left" />
          ))}
        </div>

        {/* Top-Center: Compact World-Matched Wave / Score */}
        <div className="flex flex-col items-center pt-0.5">
          <div className="text-[11px] font-semibold tracking-[0.18em] uppercase text-[#C9B3B8]">
            {isCoop ? `Wave ${hud.wave}` : 'Versus Duel'}
            {hud.roomCode ? ` · #${hud.roomCode}` : ''}
          </div>
          <div className="font-display text-3xl sm:text-4xl font-bold leading-none tabular-nums text-[#F5ECEE] hud-stroke mt-0.5">
            {isCoop ? Math.round(hud.score) : `${Math.floor(hud.elapsedSec)}s`}
          </div>
        </div>

        {/* Top-Right: P2 + Utility Controls */}
        <div className="flex items-start gap-2.5">
          <div className="hidden sm:flex flex-col gap-2">
            {rightFighters.map((f) => (
              <FighterCornerCard key={f.id} fighter={f} align="right" />
            ))}
          </div>

          <div className="flex items-center gap-1.5 pointer-events-auto">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute Audio [M]' : 'Mute Audio [M]'}
              title="Mute [M]"
              className="w-9 h-9 rounded-lg bg-[#0A0204]/85 hover:bg-[#3B070B] border border-red-900/50 flex items-center justify-center text-[#F5ECEE] transition-colors"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Pause Game [P]"
              title="Pause [P / Esc]"
              className="w-9 h-9 rounded-lg bg-[#0A0204]/85 hover:bg-[#3B070B] border border-red-900/50 flex items-center justify-center text-[#F5ECEE] transition-colors"
            >
              <Pause className="w-4 h-4" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              aria-label="Restart Match [R]"
              title="Restart [R]"
              className="w-9 h-9 rounded-lg bg-[#0A0204]/85 hover:bg-[#3B070B] border border-red-900/50 flex items-center justify-center text-[#F5ECEE] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Touch Controls (only on small screens) */}
      <div className="flex sm:hidden items-end justify-between gap-4 pb-1 pointer-events-auto">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onTouchInput({ left: true })}
            onPointerUp={() => onTouchInput({ left: false })}
            onPointerLeave={() => onTouchInput({ left: false })}
            className="w-12 h-12 rounded-lg bg-[#160407]/90 border border-red-800/60 font-display text-lg font-bold text-[#F5ECEE]"
          >
            ←
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchInput({ right: true })}
            onPointerUp={() => onTouchInput({ right: false })}
            onPointerLeave={() => onTouchInput({ right: false })}
            className="w-12 h-12 rounded-lg bg-[#160407]/90 border border-red-800/60 font-display text-lg font-bold text-[#F5ECEE]"
          >
            →
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onTouchInput({ jump: true })}
            onPointerUp={() => onTouchInput({ jump: false })}
            className="px-3.5 h-12 rounded-lg bg-[#160407]/90 border border-red-800/60 text-xs font-bold text-[#F5ECEE]"
          >
            Jump
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchInput({ attack: true })}
            onPointerUp={() => onTouchInput({ attack: false })}
            className="px-4 h-12 rounded-lg bg-[#E11D2E] text-xs font-bold text-white"
          >
            Strike
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchInput({ special: true })}
            onPointerUp={() => onTouchInput({ special: false })}
            className="px-3.5 h-12 rounded-lg bg-[#9E0B1A] text-xs font-bold text-white"
          >
            Spec
          </button>
        </div>
      </div>
    </div>
  );
}
