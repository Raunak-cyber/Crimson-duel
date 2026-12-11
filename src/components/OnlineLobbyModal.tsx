import { useState } from 'react';
import { Check, Copy, Play, RefreshCw, Users, Wifi, X } from 'lucide-react';
import type { RoomPlayerInfo, RoomSummary, WeaponDef } from '../game/types.ts';
import { WeaponIcon } from './WeaponIcon.tsx';

interface OnlineLobbyModalProps {
  isOpen: boolean;
  connected: boolean;
  clientId: string | null;
  playerName: string;
  equippedWeapon: WeaponDef;
  rooms: RoomSummary[];
  currentRoom: {
    code: string;
    mode: 'online_coop' | 'online_versus';
    players: RoomPlayerInfo[];
  } | null;
  errorMsg: string | null;
  onChangeName: (name: string) => void;
  onClose: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (mode: 'online_coop' | 'online_versus') => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onToggleReady: (ready: boolean) => void;
  onStartMatch: (includeBot: boolean) => void;
}

export function OnlineLobbyModal({
  isOpen,
  connected,
  clientId,
  playerName,
  equippedWeapon,
  rooms,
  currentRoom,
  errorMsg,
  onChangeName,
  onClose,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onToggleReady,
  onStartMatch,
}: OnlineLobbyModalProps) {
  const [roomMode, setRoomMode] = useState<'online_coop' | 'online_versus'>('online_coop');
  const [joinCode, setJoinCode] = useState('');
  const [includeBot, setIncludeBot] = useState(true);
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const me = currentRoom?.players.find((p) => p.clientId === clientId);
  const isHost = Boolean(me?.isHost);

  const handleCopyInvite = () => {
    if (!currentRoom) return;
    const url = `${window.location.origin}/?room=${currentRoom.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80"
      role="dialog"
      aria-modal="true"
      aria-labelledby="online-lobby-title"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl crimson-gradient-surface crimson-panel-border p-6">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-red-900/40">
          <div className="flex items-center gap-3">
            <Wifi
              className={`w-5 h-5 ${connected ? 'text-[#E11D2E]' : 'text-[#9CA3AF]'}`}
              aria-hidden="true"
            />
            <h2
              id="online-lobby-title"
              className="font-display text-2xl font-bold tracking-wide text-[#F5ECEE]"
            >
              Online Multiplayer Arena
            </h2>
            <span className="text-xs text-[#C9B3B8]">
              {connected ? 'Connected' : 'Connecting...'}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Online Lobby"
            className="p-2 rounded-lg text-[#C9B3B8] hover:text-white hover:bg-red-950/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-lg border border-red-600/60 bg-red-950/60 px-3 py-2 text-xs text-[#FCA5A5]">
            {errorMsg}
          </div>
        )}

        {!currentRoom ? (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-5">
            {/* Create / Join Controls */}
            <div className="md:col-span-6 flex flex-col gap-4">
              <div>
                <label
                  htmlFor="online-callsign"
                  className="block text-xs font-medium text-[#C9B3B8] mb-1.5"
                >
                  Fighter Callsign
                </label>
                <input
                  id="online-callsign"
                  type="text"
                  maxLength={16}
                  value={playerName}
                  onChange={(e) => onChangeName(e.target.value)}
                  className="w-full rounded-lg bg-[#080203] border border-red-900/50 px-3 py-2 text-sm text-[#F5ECEE] focus:outline-none focus:border-[#E11D2E]"
                />
              </div>

              <div className="rounded-lg bg-[#090203] border border-red-950/60 p-3 flex items-center gap-3">
                <WeaponIcon weapon={equippedWeapon} size={24} />
                <div className="text-xs">
                  <div className="text-[#9CA3AF]">Equipped Weapon</div>
                  <div className="font-semibold text-[#F5ECEE]">{equippedWeapon.name}</div>
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[#C9B3B8] mb-1.5">
                  Room Match Type
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRoomMode('online_coop')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      roomMode === 'online_coop'
                        ? 'bg-[#9E0B1A] border-[#E11D2E] text-white'
                        : 'bg-[#0B0305] border-red-950/60 text-[#C9B3B8] hover:border-red-800'
                    }`}
                  >
                    Co-op Waves
                  </button>
                  <button
                    type="button"
                    onClick={() => setRoomMode('online_versus')}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                      roomMode === 'online_versus'
                        ? 'bg-[#9E0B1A] border-[#E11D2E] text-white'
                        : 'bg-[#0B0305] border-red-950/60 text-[#C9B3B8] hover:border-red-800'
                    }`}
                  >
                    PvP Arena
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={!connected}
                onClick={() => onCreateRoom(roomMode)}
                className="w-full py-2.5 px-4 rounded-lg bg-[#E11D2E] hover:bg-[#BE123C] disabled:opacity-50 text-sm font-semibold text-white transition-colors"
              >
                Create Room
              </button>

              <div className="pt-2 border-t border-red-950/60">
                <label
                  htmlFor="join-room-code"
                  className="block text-xs font-medium text-[#C9B3B8] mb-1.5"
                >
                  Join by Room Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="join-room-code"
                    type="text"
                    maxLength={6}
                    placeholder="e.g. A7K92"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    className="flex-1 rounded-lg bg-[#080203] border border-red-900/50 px-3 py-2 font-mono text-sm uppercase text-[#F5ECEE] focus:outline-none focus:border-[#E11D2E]"
                  />
                  <button
                    type="button"
                    disabled={!connected || !joinCode.trim()}
                    onClick={() => onJoinRoom(joinCode.trim())}
                    className="px-4 py-2 rounded-lg bg-[#25070B] hover:bg-[#3B070B] border border-red-800/60 disabled:opacity-50 text-sm font-semibold text-[#F5ECEE] transition-colors whitespace-nowrap"
                  >
                    Join
                  </button>
                </div>
              </div>
            </div>

            {/* Active Rooms List */}
            <div className="md:col-span-6 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#C9B3B8]">
                  Active Public Rooms ({rooms.length})
                </span>
                <button
                  type="button"
                  onClick={onRefreshRooms}
                  aria-label="Refresh Rooms"
                  className="flex items-center gap-1 text-xs text-[#C9B3B8] hover:text-white transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Refresh
                </button>
              </div>

              {rooms.length === 0 ? (
                <div className="flex-1 min-h-48 rounded-xl border border-red-950/50 bg-[#090203] p-5 flex flex-col items-center justify-center text-center">
                  <Users className="w-7 h-7 text-[#7F1D1D] mb-2" aria-hidden="true" />
                  <div className="text-sm font-medium text-[#F5ECEE]">No active rooms yet</div>
                  <div className="text-xs text-[#9CA3AF] mt-1 max-w-xs">
                    Create a room to get a shareable invite link or wait for another fighter to host.
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-72 overflow-y-auto pr-1">
                  {rooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between gap-3 rounded-lg border border-red-950/60 bg-[#090203] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#F43F5E]">
                            {r.code}
                          </span>
                          <span className="text-xs text-[#C9B3B8] truncate">
                            Host: {r.hostName}
                          </span>
                        </div>
                        <div className="text-xs text-[#9CA3AF] mt-0.5 tabular-nums">
                          {r.mode === 'online_coop' ? 'Co-op Waves' : 'PvP Arena'} ·{' '}
                          {r.playerCount}/{r.maxPlayers} players
                          {r.inMatch ? ' · In Match' : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={r.inMatch || r.playerCount >= r.maxPlayers}
                        onClick={() => onJoinRoom(r.code)}
                        className="px-3 py-1.5 rounded-lg bg-[#9E0B1A] hover:bg-[#E11D2E] disabled:opacity-40 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                      >
                        {r.inMatch ? 'Playing' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Inside Room Waiting Roster */
          <div className="pt-5 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#090203] border border-red-950/70 p-4">
              <div>
                <div className="text-xs text-[#9CA3AF]">
                  Room Code · {currentRoom.mode === 'online_coop' ? 'Online Co-op Waves' : 'Online PvP Arena'}
                </div>
                <div className="font-mono text-3xl font-bold tracking-widest text-[#F43F5E] mt-0.5">
                  {currentRoom.code}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#25070B] hover:bg-[#3B070B] border border-red-800/60 text-xs font-semibold text-[#F5ECEE] transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Link Copied' : 'Copy Invite Link'}
                </button>
                <button
                  type="button"
                  onClick={onLeaveRoom}
                  className="px-3 py-2 rounded-lg bg-black/50 hover:bg-red-950/60 border border-red-950 text-xs font-semibold text-[#C9B3B8] transition-colors whitespace-nowrap"
                >
                  Leave Room
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="text-xs font-medium text-[#C9B3B8]">
                Connected Fighters ({currentRoom.players.length}/4)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentRoom.players.map((p) => (
                  <div
                    key={p.clientId}
                    className="flex items-center justify-between gap-3 rounded-xl bg-[#090203] border border-red-950/70 px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <WeaponIcon weapon={p.weapon} size={26} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#F5ECEE] truncate">
                          {p.name}
                          {p.clientId === clientId ? ' (You)' : ''}
                        </div>
                        <div className="text-xs text-[#9CA3AF] truncate">
                          {p.isHost ? 'Host' : `Player ${p.slotIndex + 1}`} · {p.weapon.name}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        p.ready ? 'text-[#F59E0B]' : 'text-[#9CA3AF]'
                      }`}
                    >
                      {p.ready ? 'Ready' : 'Waiting'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {isHost && (
              <label className="flex items-center gap-2.5 text-xs text-[#C9B3B8] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeBot}
                  onChange={(e) => setIncludeBot(e.target.checked)}
                  className="accent-[#E11D2E] w-4 h-4"
                />
                Include AI Ally / Sparring Opponent (lets you test or fill empty slots)
              </label>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-red-900/40">
              {!isHost && (
                <button
                  type="button"
                  onClick={() => onToggleReady(!me?.ready)}
                  className="px-4 py-2.5 rounded-lg bg-[#25070B] hover:bg-[#3B070B] border border-red-800/60 text-sm font-semibold text-[#F5ECEE] transition-colors"
                >
                  {me?.ready ? 'Unready' : 'Ready Up'}
                </button>
              )}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onStartMatch(includeBot)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#E11D2E] hover:bg-[#BE123C] text-sm font-semibold text-white transition-colors"
                >
                  <Play className="w-4 h-4" aria-hidden="true" />
                  Start Online Match
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
