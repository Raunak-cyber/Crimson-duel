import { Play, RotateCcw, Trophy } from 'lucide-react';
import type { GameScreenState, RunSummary } from '../game/types.ts';

interface GameStatusModalProps {
  screenState: GameScreenState;
  summary: RunSummary | null;
  isOnline: boolean;
  isOnlineHost: boolean;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export function GameStatusModal({
  screenState,
  summary,
  isOnline,
  isOnlineHost,
  onResume,
  onRestart,
  onBackToTitle,
}: GameStatusModalProps) {
  if (screenState !== 'paused' && screenState !== 'gameover') return null;

  const isVictory = summary?.outcome === 'victory';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div className="w-full max-w-md rounded-xl crimson-gradient-surface crimson-panel-border p-6 text-center">
        {screenState === 'paused' ? (
          <>
            <div className="text-xs font-semibold tracking-[0.2em] uppercase text-[#C9B3B8]">
              Arena Suspended
            </div>
            <h2
              id="status-modal-title"
              className="font-display text-4xl font-bold text-[#F5ECEE] mt-1"
            >
              Match Paused
            </h2>
            <p className="text-xs text-[#9CA3AF] mt-2">
              {isOnline
                ? 'Online match continues in real time on the server.'
                : 'Simulation paused. Press Esc or P to resume.'}
            </p>
            <div className="flex flex-col gap-2.5 mt-6">
              <button
                type="button"
                onClick={onResume}
                className="w-full py-2.5 px-4 rounded-lg bg-[#E11D2E] hover:bg-[#BE123C] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4" aria-hidden="true" />
                Resume Fight
              </button>
              {(!isOnline || isOnlineHost) && (
                <button
                  type="button"
                  onClick={onRestart}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#25070B] hover:bg-[#3B070B] border border-red-800/60 text-sm font-semibold text-[#F5ECEE] flex items-center justify-center gap-2 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  Restart Match
                </button>
              )}
              <button
                type="button"
                onClick={onBackToTitle}
                className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-red-950/40 border border-red-950 text-sm font-medium text-[#C9B3B8] transition-colors"
              >
                Return to Title
              </button>
            </div>
          </>
        ) : (
          summary && (
            <>
              <div className="flex items-center justify-center gap-2 text-xs font-semibold tracking-[0.2em] uppercase text-[#F59E0B]">
                {isVictory && <Trophy className="w-4 h-4" aria-hidden="true" />}
                <span>
                  {isVictory
                    ? summary.winnerName
                      ? `${summary.winnerName} Prevails`
                      : 'Arena Cleared'
                    : 'Fallen in the Crimson Arena'}
                </span>
              </div>
              <h2
                id="status-modal-title"
                className="font-display text-4xl font-bold text-[#F5ECEE] mt-1"
              >
                {isVictory ? 'Victory' : 'Defeat'}
              </h2>

              <div className="grid grid-cols-3 gap-2.5 mt-5">
                <div className="rounded-lg bg-[#090203] border border-red-950/70 p-3">
                  <div className="text-[11px] text-[#9CA3AF]">
                    {summary.mode.includes('coop') ? 'Wave' : 'Time'}
                  </div>
                  <div className="font-display text-2xl font-bold tabular-nums text-[#F5ECEE] mt-0.5">
                    {summary.mode.includes('coop')
                      ? summary.waveReached
                      : `${summary.durationSec}s`}
                  </div>
                </div>
                <div className="rounded-lg bg-[#090203] border border-red-950/70 p-3">
                  <div className="text-[11px] text-[#9CA3AF]">Total KOs</div>
                  <div className="font-display text-2xl font-bold tabular-nums text-[#F5ECEE] mt-0.5">
                    {summary.totalKOs}
                  </div>
                </div>
                <div className="rounded-lg bg-[#090203] border border-red-950/70 p-3">
                  <div className="text-[11px] text-[#9CA3AF]">Best Score</div>
                  <div className="font-display text-2xl font-bold tabular-nums text-[#F59E0B] mt-0.5">
                    {Math.round(summary.bestScore)}
                  </div>
                </div>
              </div>

              {/* Per-fighter breakdown */}
              <div className="mt-4 flex flex-col gap-1.5 text-left">
                {summary.fighters.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between rounded-lg bg-[#090203]/90 border border-red-950/60 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-[#F5ECEE]">{f.name}</span>
                      <span className="text-[#9CA3AF]"> · {f.weaponName}</span>
                    </div>
                    <div className="font-mono tabular-nums text-[#C9B3B8] shrink-0">
                      {f.kills} KO · {Math.round(f.damageDealt)} DMG
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-2.5 mt-6">
                {(!isOnline || isOnlineHost) && (
                  <button
                    type="button"
                    data-start="true"
                    onClick={onRestart}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#E11D2E] hover:bg-[#BE123C] text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    Play Again
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBackToTitle}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#25070B] hover:bg-[#3B070B] border border-red-800/60 text-sm font-semibold text-[#F5ECEE] transition-colors"
                >
                  Return to Title
                </button>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
