import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  EMPTY_INPUT,
  createArenaState,
  stepArena,
} from './src/game/engine.ts';
import { SIGNATURE_WEAPONS, validateCustomWeapon } from './src/game/weapons.ts';
import type {
  ArenaState,
  ClientToServerMessage,
  CombatEvent,
  PlayerInput,
  RoomPlayerInfo,
  RoomSummary,
  ServerToClientMessage,
  WeaponDef,
} from './src/game/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ConnectedClient {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface RoomPlayer extends RoomPlayerInfo {
  input: PlayerInput;
}

interface GameRoom {
  code: string;
  mode: 'online_coop' | 'online_versus';
  players: RoomPlayer[];
  inMatch: boolean;
  includeBot: boolean;
  state: ArenaState | null;
  pendingEvents: CombatEvent[];
  tickCounter: number;
}

const clients = new Map<string, ConnectedClient>();
const rooms = new Map<string, GameRoom>();
let clientSeq = 1;

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function sendMsg(ws: WebSocket, msg: ServerToClientMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function getRoomSummaries(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const room of rooms.values()) {
    const host = room.players.find((p) => p.isHost) ?? room.players[0];
    list.push({
      code: room.code,
      hostName: host?.name ?? 'Host',
      mode: room.mode,
      playerCount: room.players.length,
      maxPlayers: 4,
      inMatch: room.inMatch,
    });
  }
  return list;
}

function broadcastRoomsList(): void {
  const summary = getRoomSummaries();
  for (const client of clients.values()) {
    if (!client.roomCode) {
      sendMsg(client.ws, { type: 'rooms_list', rooms: summary });
    }
  }
}

function broadcastToRoom(room: GameRoom, msg: ServerToClientMessage): void {
  for (const player of room.players) {
    const client = clients.get(player.clientId);
    if (client) {
      sendMsg(client.ws, msg);
    }
  }
}

function toPublicPlayers(room: GameRoom): RoomPlayerInfo[] {
  return room.players.map((p) => ({
    clientId: p.clientId,
    name: p.name,
    slotIndex: p.slotIndex,
    ready: p.ready,
    weapon: p.weapon,
    isHost: p.isHost,
  }));
}

function removeClientFromRoom(client: ConnectedClient): void {
  if (!client.roomCode) return;
  const room = rooms.get(client.roomCode);
  client.roomCode = null;
  if (!room) return;

  room.players = room.players.filter((p) => p.clientId !== client.id);
  if (room.players.length === 0) {
    rooms.delete(room.code);
  } else {
    if (!room.players.some((p) => p.isHost)) {
      room.players[0].isHost = true;
    }
    room.players.forEach((p, idx) => {
      p.slotIndex = idx;
    });
    if (room.state && room.inMatch) {
      // Convert departed player's fighter to bot or mark dead
      const f = room.state.fighters.find((x) => x.id === client.id);
      if (f) {
        f.isBot = true;
      }
    }
    broadcastToRoom(room, {
      type: 'room_updated',
      code: room.code,
      mode: room.mode,
      players: toPublicPlayers(room),
      inMatch: room.inMatch,
    });
  }
  broadcastRoomsList();
}

function startRoomMatch(room: GameRoom, includeBot: boolean): void {
  room.includeBot = includeBot;
  const setups = room.players.map((p, i) => ({
    id: p.clientId,
    name: p.name,
    slotIndex: i,
    weapon: p.weapon,
    isBot: false,
  }));

  if (includeBot || (room.mode === 'online_versus' && setups.length < 2)) {
    setups.push({
      id: `bot_${room.code}`,
      name: room.mode === 'online_versus' ? 'Crimson Bot' : 'Ash Ally',
      slotIndex: setups.length,
      weapon: SIGNATURE_WEAPONS[(setups.length + 1) % SIGNATURE_WEAPONS.length],
      isBot: true,
    });
  }

  room.state = createArenaState(room.mode, setups);
  room.pendingEvents = [];
  room.tickCounter = 0;
  room.inMatch = true;

  broadcastToRoom(room, {
    type: 'match_started',
    state: room.state,
  });
  broadcastRoomsList();
}

function sanitizeWeapon(raw: WeaponDef | undefined): WeaponDef {
  if (!raw || typeof raw !== 'object') return SIGNATURE_WEAPONS[0];
  if (!raw.isCustom) {
    const sig = SIGNATURE_WEAPONS.find((w) => w.id === raw.id);
    if (sig) return sig;
  }
  return validateCustomWeapon(raw);
}

async function bootstrapServer(): Promise<void> {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, clients: clients.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `p_${clientSeq++}`;
    const client: ConnectedClient = { id: clientId, ws, roomCode: null };
    clients.set(clientId, client);

    sendMsg(ws, {
      type: 'welcome',
      clientId,
      rooms: getRoomSummaries(),
    });

    ws.on('message', (data) => {
      let msg: ClientToServerMessage;
      try {
        msg = JSON.parse(data.toString()) as ClientToServerMessage;
      } catch {
        sendMsg(ws, { type: 'error', message: 'Invalid message payload.' });
        return;
      }

      if (msg.type === 'list_rooms') {
        sendMsg(ws, { type: 'rooms_list', rooms: getRoomSummaries() });
        return;
      }

      if (msg.type === 'create_room') {
        removeClientFromRoom(client);
        const code = generateRoomCode();
        const mode =
          msg.mode === 'online_versus' ? 'online_versus' : 'online_coop';
        const cleanName = (msg.name || 'Duelist').trim().slice(0, 16) || 'Duelist';
        const weapon = sanitizeWeapon(msg.weapon);

        const room: GameRoom = {
          code,
          mode,
          players: [
            {
              clientId,
              name: cleanName,
              slotIndex: 0,
              ready: true,
              weapon,
              isHost: true,
              input: { ...EMPTY_INPUT },
            },
          ],
          inMatch: false,
          includeBot: false,
          state: null,
          pendingEvents: [],
          tickCounter: 0,
        };
        rooms.set(code, room);
        client.roomCode = code;

        sendMsg(ws, {
          type: 'room_joined',
          code,
          mode: room.mode,
          players: toPublicPlayers(room),
          inMatch: false,
        });
        broadcastRoomsList();
        return;
      }

      if (msg.type === 'join_room') {
        const code = (msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'error', message: `Room ${code || '?'} not found.` });
          return;
        }
        if (room.players.length >= 4) {
          sendMsg(ws, { type: 'error', message: 'Room is full (max 4 players).' });
          return;
        }
        if (room.inMatch) {
          sendMsg(ws, { type: 'error', message: 'Match is already in progress.' });
          return;
        }

        removeClientFromRoom(client);
        const cleanName = (msg.name || 'Challenger').trim().slice(0, 16) || 'Challenger';
        const weapon = sanitizeWeapon(msg.weapon);
        room.players.push({
          clientId,
          name: cleanName,
          slotIndex: room.players.length,
          ready: false,
          weapon,
          isHost: false,
          input: { ...EMPTY_INPUT },
        });
        client.roomCode = code;

        sendMsg(ws, {
          type: 'room_joined',
          code,
          mode: room.mode,
          players: toPublicPlayers(room),
          inMatch: room.inMatch,
        });
        broadcastToRoom(room, {
          type: 'room_updated',
          code,
          mode: room.mode,
          players: toPublicPlayers(room),
          inMatch: room.inMatch,
        });
        broadcastRoomsList();
        return;
      }

      if (msg.type === 'leave_room') {
        removeClientFromRoom(client);
        sendMsg(ws, { type: 'room_left' });
        return;
      }

      if (!client.roomCode) return;
      const room = rooms.get(client.roomCode);
      if (!room) return;
      const player = room.players.find((p) => p.clientId === clientId);
      if (!player) return;

      if (msg.type === 'set_ready') {
        player.ready = Boolean(msg.ready);
        broadcastToRoom(room, {
          type: 'room_updated',
          code: room.code,
          mode: room.mode,
          players: toPublicPlayers(room),
          inMatch: room.inMatch,
        });
      } else if (msg.type === 'update_weapon') {
        player.weapon = sanitizeWeapon(msg.weapon);
        broadcastToRoom(room, {
          type: 'room_updated',
          code: room.code,
          mode: room.mode,
          players: toPublicPlayers(room),
          inMatch: room.inMatch,
        });
      } else if (msg.type === 'start_match') {
        if (!player.isHost) return;
        startRoomMatch(room, Boolean(msg.includeBot));
      } else if (msg.type === 'rematch') {
        if (!player.isHost) return;
        startRoomMatch(room, room.includeBot);
      } else if (msg.type === 'input') {
        player.input = {
          left: Boolean(msg.input?.left),
          right: Boolean(msg.input?.right),
          jump: Boolean(msg.input?.jump),
          down: Boolean(msg.input?.down),
          attack: Boolean(msg.input?.attack),
          special: Boolean(msg.input?.special),
          dash: Boolean(msg.input?.dash),
        };
      }
    });

    ws.on('close', () => {
      removeClientFromRoom(client);
      clients.delete(clientId);
    });
  });

  // Authoritative 60Hz physics tick, 30Hz state broadcast
  setInterval(() => {
    for (const room of rooms.values()) {
      if (!room.inMatch || !room.state) continue;
      if (room.state.outcome !== 'ongoing') continue;

      const inputMap: Record<string, PlayerInput> = {};
      for (const p of room.players) {
        inputMap[p.clientId] = p.input;
      }

      const events = stepArena(room.state, 1 / 60, inputMap);
      if (events.length > 0) {
        room.pendingEvents.push(...events);
      }
      room.tickCounter += 1;

      if (room.tickCounter % 2 === 0 || room.state.outcome !== 'ongoing') {
        broadcastToRoom(room, {
          type: 'state_sync',
          state: room.state,
          events: room.pendingEvents,
        });
        room.pendingEvents = [];
      }
    }
  }, 1000 / 60);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Crimson Duel server listening on http://0.0.0.0:${PORT}`);
  });
}

bootstrapServer();
