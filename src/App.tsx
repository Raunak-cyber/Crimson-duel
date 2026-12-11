import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Hammer, Play, Swords, Users, Wifi } from 'lucide-react';
import { ArenaHud, type HudSnapshot } from './components/ArenaHud.tsx';
import { GameStatusModal } from './components/GameStatusModal.tsx';
import { OnlineLobbyModal } from './components/OnlineLobbyModal.tsx';
import { WeaponForgeModal } from './components/WeaponForgeModal.tsx';
import { WeaponIcon } from './components/WeaponIcon.tsx';
import { combatAudio } from './game/audio.ts';
import {
  ARENA_WIDTH,
  EMPTY_INPUT,
  GROUND_Y,
  buildRunSummary,
  createArenaState,
  stepArena,
} from './game/engine.ts';
import { multiplayerClient } from './game/net.ts';
import { ArenaRenderer } from './game/renderer.ts';
import type {
  ArenaState,
  GameMode,
  GameScreenState,
  PlayerInput,
  RoomPlayerInfo,
  RoomSummary,
  RunSummary,
  WeaponDef,
} from './game/types.ts';
import { SIGNATURE_WEAPONS } from './game/weapons.ts';

const CUSTOM_WEAPONS_KEY = 'crimson_duel_custom_weapons_v1';
const BEST_SCORE_KEY = 'crimson_duel_best_score_v1';

function loadSavedWeapons(): WeaponDef[] {
  try {
    const raw = localStorage.getItem(CUSTOM_WEAPONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadBestScore(): number {
  try {
    return Number(localStorage.getItem(BEST_SCORE_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function makeShowcaseState(w1: WeaponDef, w2: WeaponDef): ArenaState {
  const s = createArenaState('local_versus', [
    { id: 'demo_1', name: 'P1', slotIndex: 0, weapon: w1, isBot: true },
    { id: 'demo_2', name: 'P2', slotIndex: 1, weapon: w2, isBot: true },
  ]);
  s.fighters[0].x = ARENA_WIDTH * 0.56;
  s.fighters[0].y = GROUND_Y;
  s.fighters[0].grounded = true;
  s.fighters[0].lives = 99;
  s.fighters[1].x = ARENA_WIDTH * 0.78;
  s.fighters[1].y = GROUND_Y;
  s.fighters[1].grounded = true;
  s.fighters[1].lives = 99;
  return s;
}

function toHudSnapshot(state: ArenaState, roomCode: string | null): HudSnapshot {
  const heroes = state.fighters.filter((f) => !f.isEnemy);
  const totalScore = heroes.reduce((acc, f) => acc + f.score, 0);
  return {
    mode: state.mode,
    wave: state.wave,
    score: totalScore,
    elapsedSec: state.elapsedSec,
    roomCode,
    fighters: heroes.map((f) => ({
      id: f.id,
      name: f.name,
      slotIndex: f.slotIndex,
      hp: f.hp,
      maxHp: f.maxHp,
      stamina: f.stamina,
      maxStamina: f.maxStamina,
      specialCooldown: f.specialCooldown,
      maxSpecialCooldown: f.maxSpecialCooldown,
      lives: f.lives,
      alive: f.alive,
      sashColor: f.sashColor,
      kills: f.kills,
      score: f.score,
      weapon: f.weapon,
    })),
  };
}

export default function App() {
  const [customWeapons, setCustomWeapons] = useState<WeaponDef[]>(loadSavedWeapons);
  const allWeapons = useMemo(
    () => [...customWeapons, ...SIGNATURE_WEAPONS],
    [customWeapons]
  );

  const [screenState, setScreenState] = useState<GameScreenState>('title');
  const [selectedMode, setSelectedMode] = useState<'local_coop' | 'local_versus'>('local_coop');
  const [p1WeaponId, setP1WeaponId] = useState<string>(SIGNATURE_WEAPONS[0].id);
  const [p2WeaponId, setP2WeaponId] = useState<string>(SIGNATURE_WEAPONS[3].id);
  const [p2IsBot, setP2IsBot] = useState<boolean>(false);

  const [forgeOpen, setForgeOpen] = useState(false);
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [hudSnapshot, setHudSnapshot] = useState<HudSnapshot | null>(null);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  // Online multiplayer state
  const [wsConnected, setWsConnected] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [playerName, setPlayerName] = useState('CrimsonOne');
  const [rooms, setRooms] = useState<RoomSummary[]>([]);
  const [currentRoom, setCurrentRoom] = useState<{
    code: string;
    mode: 'online_coop' | 'online_versus';
    players: RoomPlayerInfo[];
  } | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  const p1Weapon = useMemo(
    () => allWeapons.find((w) => w.id === p1WeaponId) ?? SIGNATURE_WEAPONS[0],
    [allWeapons, p1WeaponId]
  );
  const p2Weapon = useMemo(
    () => allWeapons.find((w) => w.id === p2WeaponId) ?? SIGNATURE_WEAPONS[3],
    [allWeapons, p2WeaponId]
  );

  // Simulation & DOM refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<ArenaRenderer | null>(null);
  if (!rendererRef.current) {
    rendererRef.current = new ArenaRenderer();
  }

  const screenRef = useRef<GameScreenState>(screenState);
  screenRef.current = screenState;

  const isOnlineMatchRef = useRef<boolean>(false);
  const currentRoomCodeRef = useRef<string | null>(null);
  currentRoomCodeRef.current = currentRoom?.code ?? null;

  const simStateRef = useRef<ArenaState>(makeShowcaseState(p1Weapon, p2Weapon));
  const keysPressedRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<PlayerInput>({ ...EMPTY_INPUT });
  const bestScoreRef = useRef<number>(loadBestScore());
  const lastNetInputJsonRef = useRef<string>('');
  const modalOpenRef = useRef<boolean>(false);
  modalOpenRef.current = forgeOpen || onlineOpen;

  // Mirror game state to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = screenState;
  }, [screenState]);

  // Keep title showcase arena weapons synced
  useEffect(() => {
    if (screenState === 'title') {
      simStateRef.current = makeShowcaseState(p1Weapon, p2Weapon);
    }
  }, [screenState, p1Weapon, p2Weapon]);

  const startLocalMatch = useCallback(
    (modeOverride?: GameMode, skipAudioUnlock = false) => {
      if (!skipAudioUnlock) {
        combatAudio.unlock();
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      keysPressedRef.current.clear();
      touchInputRef.current = { ...EMPTY_INPUT };

      const mode = modeOverride ?? selectedMode;
      isOnlineMatchRef.current = false;

      const fresh = createArenaState(mode, [
        { id: 'p1', name: 'Player 1', slotIndex: 0, weapon: p1Weapon, isBot: false },
        {
          id: 'p2',
          name: p2IsBot ? 'Ash Bot' : 'Player 2',
          slotIndex: 1,
          weapon: p2Weapon,
          isBot: p2IsBot,
        },
      ]);
      simStateRef.current = fresh;
      setRunSummary(null);
      setForgeOpen(false);
      setOnlineOpen(false);
      setHudSnapshot(toHudSnapshot(fresh, null));
      setScreenState('playing');
    },
    [selectedMode, p1Weapon, p2Weapon, p2IsBot]
  );

  // Ref for start handler inside keyboard/autostart effects
  const startLocalRef = useRef(startLocalMatch);
  startLocalRef.current = startLocalMatch;

  // Handle ?autostart=1 and ?room=CODE URL params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startLocalRef.current('local_coop', true);
    } else if (params.get('room')) {
      setOnlineOpen(true);
    }
  }, []);

  // Connect WebSocket when Online Lobby is opened (or ?room is present)
  useEffect(() => {
    if (!onlineOpen && !isOnlineMatchRef.current) return;

    multiplayerClient.setCallbacks({
      onConnected: (id, list) => {
        setWsConnected(true);
        setClientId(id);
        setRooms(list);
        setOnlineError(null);
        const roomParam = new URLSearchParams(window.location.search).get('room');
        if (roomParam && !currentRoomCodeRef.current) {
          multiplayerClient.joinRoom(roomParam, playerName, p1Weapon);
        }
      },
      onDisconnected: () => {
        setWsConnected(false);
      },
      onRoomsList: (list) => {
        setRooms(list);
      },
      onRoomJoined: (data) => {
        setCurrentRoom({ code: data.code, mode: data.mode, players: data.players });
        setOnlineError(null);
      },
      onRoomUpdated: (data) => {
        setCurrentRoom({ code: data.code, mode: data.mode, players: data.players });
      },
      onRoomLeft: () => {
        setCurrentRoom(null);
        isOnlineMatchRef.current = false;
      },
      onMatchStarted: (state) => {
        combatAudio.unlock();
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        keysPressedRef.current.clear();
        isOnlineMatchRef.current = true;
        simStateRef.current = state;
        setRunSummary(null);
        setOnlineOpen(false);
        setHudSnapshot(toHudSnapshot(state, currentRoomCodeRef.current));
        setScreenState('playing');
      },
      onStateSync: (state, events) => {
        if (!isOnlineMatchRef.current) return;
        simStateRef.current = state;
        if (events.length > 0) {
          rendererRef.current?.ingestEvents(events);
          combatAudio.handleEvents(events);
        }
        if (state.outcome !== 'ongoing' && screenRef.current === 'playing') {
          const summary = buildRunSummary(state, bestScoreRef.current);
          bestScoreRef.current = summary.bestScore;
          try {
            localStorage.setItem(BEST_SCORE_KEY, String(summary.bestScore));
          } catch {
            // ignore
          }
          setRunSummary(summary);
          setScreenState('gameover');
        }
      },
      onError: (msg) => {
        setOnlineError(msg);
      },
    });
    multiplayerClient.connect();
  }, [onlineOpen, playerName, p1Weapon]);

  // Sync weapon changes to online room if waiting in lobby
  useEffect(() => {
    if (currentRoom && screenState === 'title') {
      multiplayerClient.updateWeapon(p1Weapon);
    }
  }, [p1Weapon, currentRoom, screenState]);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      combatAudio.setMuted(next);
      return next;
    });
  }, []);

  const handleRestart = useCallback(() => {
    if (isOnlineMatchRef.current) {
      multiplayerClient.rematch();
    } else {
      startLocalRef.current();
    }
  }, []);

  const handleBackToTitle = useCallback(() => {
    keysPressedRef.current.clear();
    if (isOnlineMatchRef.current) {
      multiplayerClient.leaveRoom();
      isOnlineMatchRef.current = false;
      setCurrentRoom(null);
    }
    setRunSummary(null);
    setScreenState('title');
  }, []);

  // Unified Keyboard Input Listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT');
      if (isTyping) return;

      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(
          e.code
        )
      ) {
        e.preventDefault();
      }

      if (screenRef.current === 'title' && !modalOpenRef.current) {
        if (e.code === 'Enter' || e.code === 'Space') {
          startLocalRef.current();
          return;
        }
      }

      if (e.code === 'KeyM' && !e.repeat) {
        toggleMute();
        return;
      }

      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
        if (screenRef.current === 'playing') {
          keysPressedRef.current.clear();
          setScreenState('paused');
        } else if (screenRef.current === 'paused') {
          keysPressedRef.current.clear();
          setScreenState('playing');
        }
        return;
      }

      if (e.code === 'KeyR' && !e.repeat && screenRef.current === 'playing') {
        handleRestart();
        return;
      }

      keysPressedRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.code);
    };

    const clearKeys = () => {
      keysPressedRef.current.clear();
      touchInputRef.current = { ...EMPTY_INPUT };
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', clearKeys);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', clearKeys);
    };
  }, [toggleMute, handleRestart]);

  // Single 60Hz Canvas Simulation & Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = navigator.webdriver ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      const maxW = navigator.webdriver ? 1280 : 1920;
      const rawW = Math.floor(rect.width * dpr);
      const rawH = Math.floor(rect.height * dpr);
      const scaleDown = rawW > maxW ? maxW / rawW : 1;
      const w = Math.max(320, Math.floor(rawW * scaleDown));
      const h = Math.max(240, Math.floor(rawH * scaleDown));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();
    let hudFrameCounter = 0;
    let gameOverDelay = 0;

    const readP1Input = (): PlayerInput => {
      const keys = keysPressedRef.current;
      const touch = touchInputRef.current;
      const onlineSolo = isOnlineMatchRef.current;
      return {
        left: keys.has('KeyA') || touch.left || (onlineSolo && keys.has('ArrowLeft')),
        right: keys.has('KeyD') || touch.right || (onlineSolo && keys.has('ArrowRight')),
        jump: keys.has('KeyW') || touch.jump || (onlineSolo && keys.has('ArrowUp')),
        down: keys.has('KeyS') || touch.down || (onlineSolo && keys.has('ArrowDown')),
        attack:
          keys.has('KeyF') ||
          keys.has('KeyJ') ||
          touch.attack ||
          (onlineSolo && keys.has('KeyK')),
        special:
          keys.has('KeyG') ||
          keys.has('KeyU') ||
          touch.special ||
          (onlineSolo && keys.has('KeyL')),
        dash:
          keys.has('KeyE') ||
          keys.has('ShiftLeft') ||
          touch.dash ||
          (onlineSolo && keys.has('Period')),
      };
    };

    const readP2Input = (): PlayerInput => {
      const keys = keysPressedRef.current;
      return {
        left: keys.has('ArrowLeft'),
        right: keys.has('ArrowRight'),
        jump: keys.has('ArrowUp'),
        down: keys.has('ArrowDown'),
        attack: keys.has('KeyK') || keys.has('Slash') || keys.has('Numpad1'),
        special: keys.has('KeyL') || keys.has('Numpad2'),
        dash: keys.has('Period') || keys.has('ShiftRight') || keys.has('Numpad3'),
      };
    };

    let lastFrameWasFrozen = false;

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);
      const timeSec = now / 1000;

      const curScreen = screenRef.current;
      const renderer = rendererRef.current!;
      const isFrozen = curScreen === 'paused' || modalOpenRef.current;

      if (isFrozen) {
        if (!lastFrameWasFrozen) {
          renderer.render(ctx, canvas.width, canvas.height, simStateRef.current, timeSec, {
            isTitleBackdrop: curScreen === 'title',
            showOverheadLabels: curScreen !== 'title',
          });
          lastFrameWasFrozen = true;
        }
        rafId = requestAnimationFrame(frame);
        return;
      }
      lastFrameWasFrozen = false;

      if (curScreen === 'title') {
        // Gentle live showcase sparring on the title screen
        const events = stepArena(simStateRef.current, dt, {});
        for (const f of simStateRef.current.fighters) {
          if (f.hp < 35) f.hp = f.maxHp;
        }
        renderer.ingestEvents(events);
        renderer.updateVfx(dt);
      } else if (curScreen === 'playing') {
        if (isOnlineMatchRef.current) {
          // Send local player's input over WebSocket when changed or periodically
          const p1Input = readP1Input();
          const serialized = JSON.stringify(p1Input);
          if (serialized !== lastNetInputJsonRef.current || hudFrameCounter % 6 === 0) {
            lastNetInputJsonRef.current = serialized;
            multiplayerClient.sendInput(p1Input);
          }
          renderer.updateVfx(dt);
        } else {
          // Local Co-op or Local Versus authoritative simulation
          const events = stepArena(simStateRef.current, dt, {
            p1: readP1Input(),
            p2: readP2Input(),
          });
          renderer.ingestEvents(events);
          renderer.updateVfx(dt);
          combatAudio.handleEvents(events);

          if (simStateRef.current.outcome !== 'ongoing') {
            gameOverDelay += dt;
            if (gameOverDelay >= 0.48) {
              gameOverDelay = 0;
              const summary = buildRunSummary(
                simStateRef.current,
                bestScoreRef.current
              );
              bestScoreRef.current = summary.bestScore;
              try {
                localStorage.setItem(BEST_SCORE_KEY, String(summary.bestScore));
              } catch {
                // ignore
              }
              setRunSummary(summary);
              setScreenState('gameover');
            }
          } else {
            gameOverDelay = 0;
          }
        }

        hudFrameCounter++;
        if (hudFrameCounter % 4 === 0) {
          setHudSnapshot(
            toHudSnapshot(simStateRef.current, currentRoomCodeRef.current)
          );
        }
      } else {
        renderer.updateVfx(dt * 0.25);
      }

      renderer.render(ctx, canvas.width, canvas.height, simStateRef.current, timeSec, {
        isTitleBackdrop: curScreen === 'title',
        showOverheadLabels: curScreen !== 'title',
      });

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handleSaveCustomWeapon = (weapon: WeaponDef, slot: 0 | 1) => {
    setCustomWeapons((prev) => {
      const filtered = prev.filter((w) => w.id !== weapon.id);
      const next = [weapon, ...filtered];
      try {
        localStorage.setItem(CUSTOM_WEAPONS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (slot === 0) {
      setP1WeaponId(weapon.id);
    } else {
      setP2WeaponId(weapon.id);
    }
    setForgeOpen(false);
  };

  const handleDeleteCustomWeapon = (id: string) => {
    setCustomWeapons((prev) => {
      const next = prev.filter((w) => w.id !== id);
      try {
        localStorage.setItem(CUSTOM_WEAPONS_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    if (p1WeaponId === id) setP1WeaponId(SIGNATURE_WEAPONS[0].id);
    if (p2WeaponId === id) setP2WeaponId(SIGNATURE_WEAPONS[3].id);
  };

  const handleTouchInput = useCallback((patch: Partial<PlayerInput>) => {
    touchInputRef.current = { ...touchInputRef.current, ...patch };
  }, []);

  const meOnline = currentRoom?.players.find((p) => p.clientId === clientId);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#050102] select-none">
      {/* Isolated Full-Viewport Arena Canvas */}
      <canvas
        ref={canvasRef}
        data-testid="arena-canvas"
        className="block w-full h-full"
      />

      {/* Title Screen Overlay */}
      {screenState === 'title' && (
        <div className="fixed inset-0 z-10 flex flex-col justify-between p-6 sm:p-8 pointer-events-none">
          <div className="max-w-[440px] w-full flex flex-col gap-5 pointer-events-auto my-auto">
            {/* Bespoke Inline SVG Title Lockup */}
            <div>
              <svg
                viewBox="0 0 420 96"
                className="w-full max-w-[380px] h-auto"
                role="img"
                aria-label="Crimson Duel"
              >
                <defs>
                  <linearGradient id="bladeTitleGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F5ECEE" />
                    <stop offset="55%" stopColor="#F43F5E" />
                    <stop offset="100%" stopColor="#9E0B1A" />
                  </linearGradient>
                </defs>
                {/* Crossed katanas crest */}
                <path
                  d="M14 78L58 14L63 18L20 82Z"
                  fill="url(#bladeTitleGrad)"
                  stroke="#070203"
                  strokeWidth="2"
                />
                <path
                  d="M64 78L20 14L15 18L58 82Z"
                  fill="url(#bladeTitleGrad)"
                  stroke="#070203"
                  strokeWidth="2"
                />
                <circle cx="39" cy="48" r="7" fill="#E11D2E" stroke="#070203" strokeWidth="2.5" />
                <text
                  x="82"
                  y="54"
                  fill="#F5ECEE"
                  fontFamily="Oswald, sans-serif"
                  fontWeight="700"
                  fontSize="48"
                  letterSpacing="3"
                >
                  CRIMSON
                </text>
                <text
                  x="84"
                  y="86"
                  fill="#E11D2E"
                  fontFamily="Oswald, sans-serif"
                  fontWeight="700"
                  fontSize="32"
                  letterSpacing="8"
                >
                  DUEL
                </text>
              </svg>
              <p className="text-sm text-[#C9B3B8] max-w-md mt-2">
                Multi-player stickman arena combat. Forge custom blades, fight waves in local co-op, or clash in real-time online rooms.
              </p>
            </div>

            {/* Mode Selection */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedMode('local_coop')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  selectedMode === 'local_coop'
                    ? 'bg-[#9E0B1A] border-[#E11D2E] text-white'
                    : 'bg-[#0C0204]/90 border-red-950/80 text-[#C9B3B8] hover:border-red-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" aria-hidden="true" />
                Local Co-op
              </button>
              <button
                type="button"
                onClick={() => setSelectedMode('local_versus')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  selectedMode === 'local_versus'
                    ? 'bg-[#9E0B1A] border-[#E11D2E] text-white'
                    : 'bg-[#0C0204]/90 border-red-950/80 text-[#C9B3B8] hover:border-red-800'
                }`}
              >
                <Swords className="w-3.5 h-3.5" aria-hidden="true" />
                Local Versus
              </button>
              <button
                type="button"
                onClick={() => setOnlineOpen(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold border bg-[#0C0204]/90 border-red-900/70 text-[#F5ECEE] hover:bg-[#3B070B] transition-colors whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5 text-[#E11D2E]" aria-hidden="true" />
                Online Arena
              </button>
            </div>

            {/* P1 & P2 Weapon Loadouts */}
            <div className="rounded-xl crimson-gradient-surface crimson-panel-border p-4 flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="p1-weapon-select"
                    className="flex items-center gap-2 text-xs font-semibold text-[#F5ECEE] mb-1.5"
                  >
                    <WeaponIcon weapon={p1Weapon} size={18} />
                    Player 1 Weapon
                  </label>
                  <select
                    id="p1-weapon-select"
                    value={p1Weapon.id}
                    onChange={(e) => setP1WeaponId(e.target.value)}
                    className="w-full rounded-lg bg-[#070203] border border-red-900/50 px-2.5 py-2 text-xs text-[#F5ECEE] focus:outline-none focus:border-[#E11D2E]"
                  >
                    {allWeapons.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.isCustom ? `★ ${w.name}` : w.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="p2-weapon-select"
                      className="flex items-center gap-2 text-xs font-semibold text-[#F5ECEE]"
                    >
                      <WeaponIcon weapon={p2Weapon} size={18} />
                      Player 2 Weapon
                    </label>
                    <button
                      type="button"
                      onClick={() => setP2IsBot((v) => !v)}
                      className="text-[11px] font-semibold text-[#F59E0B] hover:underline"
                    >
                      {p2IsBot ? 'AI Bot' : '2P Keyboard'}
                    </button>
                  </div>
                  <select
                    id="p2-weapon-select"
                    value={p2Weapon.id}
                    onChange={(e) => setP2WeaponId(e.target.value)}
                    className="w-full rounded-lg bg-[#070203] border border-red-900/50 px-2.5 py-2 text-xs text-[#F5ECEE] focus:outline-none focus:border-[#E11D2E]"
                  >
                    {allWeapons.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.isCustom ? `★ ${w.name}` : w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  data-start="true"
                  onClick={() => startLocalMatch()}
                  className="flex-1 min-w-[160px] flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#E11D2E] hover:bg-[#BE123C] text-sm font-bold tracking-wide text-white transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  Enter Arena
                </button>
                <button
                  type="button"
                  onClick={() => setForgeOpen(true)}
                  className="flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-[#24060A] hover:bg-[#3B070B] border border-red-800/60 text-sm font-semibold text-[#F5ECEE] transition-colors whitespace-nowrap"
                >
                  <Hammer className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                  Weapon Forge
                </button>
              </div>
            </div>
          </div>

          {/* Flat Single-Line Control Hint */}
          <div className="text-xs text-[#C9B3B8]/85 truncate pointer-events-none">
            P1: WASD Move · F Attack · G Special · E Dash — P2: Arrows Move · K Attack · L Special · . Dash — Esc Pause
          </div>
        </div>
      )}

      {/* Playing HUD */}
      {(screenState === 'playing' || screenState === 'paused') && hudSnapshot && (
        <ArenaHud
          hud={hudSnapshot}
          muted={muted}
          onToggleMute={toggleMute}
          onPause={() =>
            setScreenState((s) => (s === 'playing' ? 'paused' : 'playing'))
          }
          onRestart={handleRestart}
          onTouchInput={handleTouchInput}
        />
      )}

      {/* Pause & Victory/Defeat Modal */}
      <GameStatusModal
        screenState={screenState}
        summary={runSummary}
        isOnline={isOnlineMatchRef.current}
        isOnlineHost={Boolean(meOnline?.isHost)}
        onResume={() => setScreenState('playing')}
        onRestart={handleRestart}
        onBackToTitle={handleBackToTitle}
      />

      {/* Custom Weapon Forge Modal */}
      <WeaponForgeModal
        isOpen={forgeOpen}
        customWeapons={customWeapons}
        onClose={() => setForgeOpen(false)}
        onSaveAndEquip={handleSaveCustomWeapon}
        onDeleteCustomWeapon={handleDeleteCustomWeapon}
      />

      {/* Online Multiplayer Lobby Modal */}
      <OnlineLobbyModal
        isOpen={onlineOpen}
        connected={wsConnected}
        clientId={clientId}
        playerName={playerName}
        equippedWeapon={p1Weapon}
        rooms={rooms}
        currentRoom={currentRoom}
        errorMsg={onlineError}
        onChangeName={setPlayerName}
        onClose={() => setOnlineOpen(false)}
        onRefreshRooms={() => multiplayerClient.listRooms()}
        onCreateRoom={(mode) => multiplayerClient.createRoom(playerName, mode, p1Weapon)}
        onJoinRoom={(code) => multiplayerClient.joinRoom(code, playerName, p1Weapon)}
        onLeaveRoom={() => multiplayerClient.leaveRoom()}
        onToggleReady={(ready) => multiplayerClient.setReady(ready)}
        onStartMatch={(includeBot) => multiplayerClient.startMatch(includeBot)}
      />
    </main>
  );
}
